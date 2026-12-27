#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <ESP8266HTTPClient.h>
#include <EEPROM.h>
#include <LittleFS.h>
#include <bearssl/bearssl_hash.h>
#include "v060_pending_sequence.h"
#include "InterconSecureWire.h"
extern "C" {
#include <user_interface.h>
}
#include "CoinPulseCapture.h"
#include "CoinPulseQuarantine.h"
#ifdef writeLogical
#error "GPIO writer macro override: writeLogical must remain a function"
#endif
#ifdef digitalWrite
#error "GPIO writer macro override: digitalWrite must remain a function"
#endif
#ifdef pinMode
#error "GPIO writer macro override: pinMode must remain a function"
#endif

struct ConfigV1 {
  uint32_t magic;
  char ssid[33];
  char pass[65];
  char server[64];
  char key[65];
  char id[33];
  uint8_t coinPin;
  uint8_t insertLedPin;
  uint8_t relayPin;
  uint8_t coinActiveLow;
};

struct Config {
  uint32_t magic;
  char ssid[33];
  char pass[65];
  char server[64];
  char key[65];
  char id[33];
  char apPass[17];
  uint8_t coinPin;
  uint8_t insertLedPin;
  uint8_t relayPin;
  uint8_t coinActiveLow;
};

Config cfg;
ESP8266WebServer web(80);
const uint32_t MAGIC_V1=0x42505731;
const uint32_t MAGIC=0x42505732;

bool insertMode=false;
bool controllerEnabled=true, coinEnabled=true, relayEnabled=true, ledEnabled=true, setupApOn=false;
bool benchOnly=true;
bool pairedLink=false;
bool verifiedAck=false;
String lastTestNonce,lastTestTarget;
uint8_t lastTestCount=0;
bool admissionFault=false;
uint32_t windowOpened=0;
bool runCoinActiveLow=true, runRelayActiveHigh=true, runLedActiveHigh=true;
uint32_t lastPoll=0, lastEdge=0, lastSend=0, configuredApSince=0;
uint8_t pendingPulses=0;
bool pendingReady=false, fsReady=false;
int runCoinPin=4, runLedPin=14, runRelayPin=5, maxWifiRetries=6, wifiFailures=0, remoteRevision=0;
uint16_t runDebounceMs=40, runPulseGroupMs=400;
String activeTarget, pendingTarget, pendingNonce, setupApName;
CoinPulseCapture coinPulseCapture;
bool coinCapturePersistenceFault=false;

struct LegacyPendingRecord {
  uint32_t magic;
  uint8_t pulses;
  char nonce[17];
  char target[33];
  uint32_t checksum;
};
const uint32_t LEGACY_PENDING_MAGIC=0x42504331;
BpPendingSequence pendingSequenceState;

bool runtimePinConfigValid=true;

bool parseGpioNumber(const char *text,int maximum,int &value){
  if(!text || !*text || maximum<0) return false;
  int parsed=0;
  for(const char *cursor=text;*cursor;++cursor){
    if(*cursor<'0'||*cursor>'9') return false;
    int digit=*cursor-'0';
    if(parsed>maximum/10 || (parsed==maximum/10 && digit>maximum%10)) return false;
    parsed=parsed*10+digit;
  }
  value=parsed;
  return true;
}

// Two-wire acceptor signalling. The legacy LED byte stays in EEPROM layout.
bool validRuntimePins(int coinPin,int relayPin){
  bool input=coinPin==4 || coinPin==5 || (coinPin>=12 && coinPin<=14);
  bool output=relayPin==4 || relayPin==5 || (relayPin>=12 && relayPin<=14) || relayPin==16;
  return input && output && coinPin!=relayPin;
}
BLAZE_COIN_CAPTURE_ISR_ATTR void coinPulseIsr() {
  coinPulseCapture.recordFromIsr(millis(), runDebounceMs);
}

String hexDigest(const String &s){
  br_sha256_context c; uint8_t out[32]; char buf[65];
  br_sha256_init(&c); br_sha256_update(&c,s.c_str(),s.length()); br_sha256_out(&c,out);
  for(int i=0;i<32;i++) sprintf(buf+i*2,"%02x",out[i]); buf[64]=0; return String(buf);
}

String freshNonce(){
  char b[17]; uint32_t a=os_random(),c=os_random();
  sprintf(b,"%08lx%08lx",(unsigned long)a,(unsigned long)c); return String(b);
}

uint32_t legacyPendingChecksum(const LegacyPendingRecord &r){
  const uint8_t *p=(const uint8_t*)&r; uint32_t h=2166136261UL;
  for(size_t i=0;i<offsetof(LegacyPendingRecord,checksum);i++){h^=p[i];h*=16777619UL;}
  return h;
}

bool readPendingFile(const char *path, BpPendingSequence &state, bool &legacy){
  if(!fsReady || !LittleFS.exists(path)) return false;
  File f=LittleFS.open(path,"r"); if(!f) return false;
  size_t size=f.size();
  if(size==sizeof(state)){
    size_t n=f.readBytes((char*)&state,sizeof(state)); f.close(); legacy=false;
    return n==sizeof(state) && bp_pending_sequence_valid(&state);
  }
  if(size==sizeof(LegacyPendingRecord)){
    LegacyPendingRecord old; memset(&old,0,sizeof(old));
    size_t n=f.readBytes((char*)&old,sizeof(old)); f.close();
    if(n!=sizeof(old) || old.magic!=LEGACY_PENDING_MAGIC || old.pulses==0 ||
       old.pulses>20 || old.checksum!=legacyPendingChecksum(old) ||
       !bp_pending_sequence_hex_token(old.nonce,8,16) ||
       !bp_pending_sequence_hex_token(old.target,8,32)) return false;
    bp_pending_sequence_init(&state);
    legacy=true;
    return bp_pending_sequence_reserve(&state,old.pulses,old.nonce,old.target);
  }
  f.close(); return false;
}

bool persistPendingSequence(const BpPendingSequence &state){
  if(!fsReady || !bp_pending_sequence_valid(&state)) return false;
  File f=LittleFS.open("/pending.new","w"); if(!f) return false;
  size_t n=f.write((const uint8_t*)&state,sizeof(state)); f.flush(); f.close();
  if(n!=sizeof(state)){LittleFS.remove("/pending.new");return false;}
  LittleFS.remove("/pending.bak");
  if(LittleFS.exists("/pending.dat")) LittleFS.rename("/pending.dat","/pending.bak");
  if(!LittleFS.rename("/pending.new","/pending.dat")){
    if(LittleFS.exists("/pending.bak")) LittleFS.rename("/pending.bak","/pending.dat");
    return false;
  }
  LittleFS.remove("/pending.bak");
  pendingSequenceState=state;
  return true;
}

bool savePending(){
  if(!fsReady || pendingPulses==0 || !pendingNonce.length() || !pendingTarget.length()) return false;
  BpPendingSequence next=pendingSequenceState;
  if(!bp_pending_sequence_reserve(&next,pendingPulses,pendingNonce.c_str(),pendingTarget.c_str())) return false;
  return persistPendingSequence(next);
}

bool loadPending(){
  if(!fsReady) return false;
  BpPendingSequence r; bool legacy=false;
  const char *chosen=nullptr;
  bool any=LittleFS.exists("/pending.dat") || LittleFS.exists("/pending.new") || LittleFS.exists("/pending.bak");
  if(readPendingFile("/pending.dat",r,legacy)) chosen="/pending.dat";
  else if(readPendingFile("/pending.new",r,legacy)) chosen="/pending.new";
  else if(readPendingFile("/pending.bak",r,legacy)) chosen="/pending.bak";
  if(!chosen){
    if(any) return false;
    bp_pending_sequence_init(&pendingSequenceState);
    return persistPendingSequence(pendingSequenceState);
  }
  pendingSequenceState=r;
  pendingPulses=r.pulses; pendingNonce=String(r.nonce); pendingTarget=String(r.target);
  pendingReady=r.sequence!=0; lastSend=0;
  if(strcmp(chosen,"/pending.dat")!=0){
    LittleFS.remove("/pending.dat"); LittleFS.rename(chosen,"/pending.dat");
  }
  if(legacy && !persistPendingSequence(r)) return false;
  Serial.println("Recovered unacknowledged coin event from flash.");
  return true;
}

void initPendingStore(){
  LittleFSConfig policy; policy.setAutoFormat(false); LittleFS.setConfig(policy);
  fsReady=LittleFS.begin();
  if(!fsReady){
    Serial.println("LittleFS mount failed; preserving Vendo journal and disabling coin relay.");
  }
  if(fsReady && !loadPending()){
    fsReady=false;
    Serial.println("CRITICAL: Vendo sequence journal is corrupt; coin relay will stay disabled.");
  } else if(!fsReady) Serial.println("CRITICAL: coin journal unavailable; coin relay will stay disabled.");
}

String esc(const String &s){
  String o;
  for(unsigned i=0;i<s.length();i++){
    char c=s[i];
    if(isalnum(c)||c=='-'||c=='_'||c=='.') o+=c;
    else {char b[4];sprintf(b,"%%%02X",(unsigned char)c);o+=b;}
  }
  return o;
}

void makeSetupPassword(){
  uint32_t a=os_random(), b=os_random();
  snprintf(cfg.apPass,sizeof(cfg.apPass),"%08lX%08lX",(unsigned long)a,(unsigned long)b);
}

void defaults(){
  memset(&cfg,0,sizeof(cfg)); cfg.magic=MAGIC;
  cfg.server[0]=0; strcpy(cfg.id,"vendo-01");
  cfg.coinPin=4; cfg.insertLedPin=14; cfg.relayPin=5; cfg.coinActiveLow=1;
  makeSetupPassword();
}

void saveCfg(){ EEPROM.put(0,cfg); EEPROM.commit(); }

void loadCfg(){
  EEPROM.begin(sizeof(Config));
  EEPROM.get(0,cfg);
  if(cfg.magic==MAGIC && strlen(cfg.apPass)>=8) return;

  ConfigV1 oldCfg;
  EEPROM.get(0,oldCfg);
  if(oldCfg.magic==MAGIC_V1){
    defaults();
    strlcpy(cfg.ssid,oldCfg.ssid,sizeof(cfg.ssid));
    strlcpy(cfg.pass,oldCfg.pass,sizeof(cfg.pass));
    strlcpy(cfg.server,oldCfg.server,sizeof(cfg.server));
    strlcpy(cfg.key,oldCfg.key,sizeof(cfg.key));
    strlcpy(cfg.id,oldCfg.id,sizeof(cfg.id));
    if(!validRuntimePins(oldCfg.coinPin,oldCfg.relayPin)){
      runtimePinConfigValid=false;
      Serial.println("CRITICAL: legacy EEPROM GPIO tuple is invalid; preserving the EEPROM image and using safe defaults in RAM.");
      return;
    }
    cfg.coinPin=oldCfg.coinPin;
    cfg.insertLedPin=oldCfg.insertLedPin;
    cfg.relayPin=oldCfg.relayPin;
    cfg.coinActiveLow=oldCfg.coinActiveLow;
    saveCfg();
    Serial.println("Migrated BlazePwifi Vendo v1 configuration.");
    return;
  }

  defaults();
  saveCfg();
}

String jsonString(const String&r,const String&k){
  String needle="\""+k+"\":\""; int p=r.indexOf(needle); if(p<0)return "";
  p+=needle.length(); int e=r.indexOf('\"',p); if(e<0)return ""; return r.substring(p,e);
}

bool jsonTrue(const String&r,const String&k){
  return r.indexOf("\""+k+"\":1")>=0 || r.indexOf("\""+k+"\":true")>=0;
}
int jsonInt(const String&r,const String&k,int def){
  String needle="\""+k+"\":"; int p=r.indexOf(needle); if(p<0)return def; p+=needle.length();
  while(p<(int)r.length() && r[p]==' ')p++;
  int e=p; if(e<(int)r.length() && r[e]=='-')e++;
  while(e<(int)r.length() && isDigit(r[e]))e++;
  if(e==p || (e==p+1 && r[p]=='-'))return def;
  return r.substring(p,e).toInt();
}

void writeLogical(int pin,bool on,bool activeHigh){ digitalWrite(pin,(on==activeHigh)?HIGH:LOW); }

#include "BoardPeripherals.h"

void configureRuntimePins(int coinPin,int relayPin){
  if(!validRuntimePins(coinPin,relayPin)){
    runtimePinConfigValid=false;
    Serial.println("CRITICAL: refusing invalid runtime GPIO tuple before pinMode; outputs remain denied.");
    return;
  }

  runCoinPin=coinPin; runRelayPin=relayPin;
  // Preload logical OFF before enabling either output driver.
  writeLogical(runRelayPin,false,runRelayActiveHigh);
  pinMode(runCoinPin,runCoinActiveLow?INPUT_PULLUP:INPUT); pinMode(runRelayPin,OUTPUT);
  writeLogical(runRelayPin,false,runRelayActiveHigh);
}

// Authenticate the exact request and the response, including the original
// challenge, window and pulse count. Retries reuse the durable event nonce.
String exchange(const String& action,const String& nonce,const String& target,uint8_t pulses){
  if(WiFi.status()!=WL_CONNECTED || strlen(cfg.key)!=64) return "";
  uint8_t key[32];
  for(unsigned i=0;i<32;i++){
    char pair[]={cfg.key[i*2],cfg.key[i*2+1],0};
    if(!isxdigit(pair[0]) || !isxdigit(pair[1]))return "";
    key[i]=strtoul(pair,nullptr,16);
  }
  String fields=action+" "+cfg.id+" "+nonce+" "+target+" "+String(pulses);
  String request="BP1 "+fields;
  char tag[65];
  if(!blaze_peer::macHex(key,request.c_str(),request.length(),tag))return "";
  WiFiClient client;
  HTTPClient http;
  if(!http.begin(client,"http://"+String(cfg.server)+":4455/cgi-bin/event"))return "";
  http.setTimeout(1800);
  http.addHeader("Content-Type","text/plain");
  int code=http.POST(fields+" "+tag);
  String response=code==200 ? http.getString() : "";
  http.end();
  response.trim();
  int split=response.indexOf(' ');
  if(split<1 || split>32 || response.length()!=unsigned(split+65))return "";
  String result=response.substring(0,split);
  String receipt="BP1R "+fields+" "+result;
  if(!blaze_peer::macHex(key,receipt.c_str(),receipt.length(),tag) ||
     !blaze_peer::equalTag(response.c_str()+split+1,tag))return "";
  return result;
}

void applyOutputs(){
  bool accepting=controllerEnabled && coinEnabled && insertMode && fsReady && !pendingReady;
  if(benchOnly || !runtimePinConfigValid || !cfg.key[0])return;
  if(relayEnabled) writeLogical(runRelayPin,accepting,runRelayActiveHigh); else writeLogical(runRelayPin,false,runRelayActiveHigh);
}

// PHX-HW-177: deny coin and relay actuation until an authenticated CORE contract is approved.
// Pending journal fields are deliberately untouched for later reconciliation.
void denyRemoteControl(){
  controllerEnabled=false;
  coinEnabled=false;
  relayEnabled=false;
  ledEnabled=false;
  insertMode=false;
  activeTarget="";
  applyOutputs();
}

uint64_t coinQuarantineDeviceId() {
#if defined(ESP32)
  return static_cast<uint64_t>(ESP.getEfuseMac());
#else
  return static_cast<uint64_t>(ESP.getChipId());
#endif
}

bool persistCapturedCoinQuarantine(const CoinPulseEvent *events, uint8_t captured,
                                   bool overflow, uint32_t overflowEpoch,
                                   const char *reason) {
  if (!fsReady) return false;
  if (!blaze_coin_quarantine::append(LittleFS, events, captured, overflow,
                                     coinQuarantineDeviceId(), reason)) return false;
  return coinPulseCapture.acknowledge(captured, overflowEpoch);
}

void failClosedCoinCapture(const char *reason) {
  admissionFault=true;
  pendingReady=true;
  denyRemoteControl();
  Serial.println(reason);
}

void failClosedCoinCaptureStorage(const char *reason) {
  fsReady=false;
  coinCapturePersistenceFault=true;
  failClosedCoinCapture(reason);
}

void startSetupAp(){
  if(!setupApName.length()) setupApName="BlazePwifi-Vendo-"+String(ESP.getChipId(),HEX);
  WiFi.mode(WIFI_AP_STA); WiFi.softAP(setupApName.c_str(),cfg.apPass); setupApOn=true; configuredApSince=millis();
  Serial.println(); Serial.println("BlazePwifi setup AP: "+setupApName); /* The setup password is available only by physical USB request. */
}

bool verifyWifi(const String&ssid,const String&pass){
  if(!ssid.length())return false;
  WiFi.disconnect(); delay(150); WiFi.begin(ssid.c_str(),pass.c_str());
  uint32_t t=millis(); while(WiFi.status()!=WL_CONNECTED && millis()-t<12000){delay(250);yield();}
  return WiFi.status()==WL_CONNECTED;
}

void setupPortal(){
  startSetupAp();

  web.on("/binding-status",[](){
    if(!setupApOn || web.client().localIP()!=WiFi.softAPIP() || !web.authenticate("admin",cfg.apPass)){web.requestAuthentication();return;}
    web.send(200,"text/plain",String("Wi-Fi connected: ")+(WiFi.status()==WL_CONNECTED?"yes":"no")+"\nServer authenticated: "+(pairedLink?"yes":"no")+"\nController ID: "+cfg.id+"\nStation address: "+WiFi.localIP().toString());
  });
  web.on("/bind",HTTP_POST,[](){
    if(!setupApOn || web.client().localIP()!=WiFi.softAPIP() || web.hostHeader()!=WiFi.softAPIP().toString() || !web.authenticate("admin",cfg.apPass)){web.requestAuthentication();return;}
    if(pendingPulses || insertMode || admissionFault){web.send(409,"text/plain","Finish the active coin session or resolve pending credit first.");return;}
    IPAddress address;
    String ssid=web.arg("s"),pass=web.arg("p"),id=web.arg("id"),key=web.arg("k");
    if(!ssid.length()||ssid.length()>32||pass.length()>64||!address.fromString(web.arg("server"))||id.length()<1||id.length()>32||key.length()!=64){web.send(400,"text/plain","Check Wi-Fi name, server IPv4, controller ID and 64-digit pairing key.");return;}
    for(char ch:key)if(!isxdigit(ch)){web.send(400);return;}
    for(char ch:id)if(!isalnum(ch)&&ch!='_'&&ch!='-'){web.send(400);return;}
    Config previous=cfg;
    if(!verifyWifi(ssid,pass)){if(strlen(previous.ssid))WiFi.begin(previous.ssid,previous.pass);web.send(400,"text/plain","Wi-Fi connection failed. Check the 2.4 GHz network and password.");return;}
    strlcpy(cfg.server,address.toString().c_str(),sizeof(cfg.server));
    strlcpy(cfg.key,key.c_str(),sizeof(cfg.key));strlcpy(cfg.id,id.c_str(),sizeof(cfg.id));
    if(exchange("POLL",freshNonce(),"-",0).length()==0){
      cfg=previous;if(strlen(cfg.ssid))WiFi.begin(cfg.ssid,cfg.pass);
      web.send(400,"text/plain","Wi-Fi connected, but the router did not authenticate this ID and key. Check the server address and pair the slot in admin.");return;
    }
    strlcpy(cfg.ssid,ssid.c_str(),sizeof(cfg.ssid));strlcpy(cfg.pass,pass.c_str(),sizeof(cfg.pass));
    saveCfg();pairedLink=true;web.send(200,"text/plain","Wi-Fi connected and server binding verified. Board wiring can be configured separately.");
  });
  web.on("/",[](){
    if(!setupApOn || web.client().localIP()!=WiFi.softAPIP() || web.hostHeader()!=WiFi.softAPIP().toString()){web.send(403);return;}
    if(!web.authenticate("admin",cfg.apPass)){web.requestAuthentication();return;}
    String h="<style>body{font:16px system-ui;background:#f3f7f6;color:#193d36;max-width:660px;margin:24px auto;padding:20px}input,select,button{font:inherit;padding:9px;margin:5px;max-width:90%}fieldset{border:1px solid #bacfc7;border-radius:10px;margin-bottom:20px}button{background:#18634f;color:white;border:0;border-radius:5px}</style><meta name=viewport content='width=device-width'><h2>BlazePwifi Vendo</h2>"
      "<p>Setup AP is WPA2 protected. Save changes to reboot.</p>"
      "<fieldset><legend>1. Connect and bind sub-vendo</legend><p>Use the routerâ€™s 2.4 GHz network. Create the matching slot in Blaze admin first.</p>"
      "<form method=POST action=/bind>Wi-Fi name <input name=s required maxlength=32><br>Wi-Fi password <input name=p type=password maxlength=64><br>"
      "Server IPv4 <input name=server required><br>Controller ID <input name=id required maxlength=32><br>Pairing key <input name=k type=password required minlength=64 maxlength=64><br><button>Connect and verify binding</button></form>"
      "<a href=/binding-status>Check connection and binding</a></fieldset><details><summary>2. Board wiring and optional peripherals</summary>"
      "<form method=POST action=/save>SSID <input name=s autocomplete=off><br>"
      "Password <input name=p type=password><br>Server <input name=server value='"+String(cfg.server)+"'><br>"
      "Vendo key <input name=k type=password><br>ID <input name=id value='"+String(cfg.id)+"'><br>"
      "Coin In GPIO <input name=coin inputmode=numeric required><br>"
      "Enable / cutoff GPIO <input name=relay inputmode=numeric required><br>Coin In edge <select name=edge required><option value=''>Select measured edge</option><option>falling</option><option>rising</option></select><br>Debounce ms <input name=deb value=40><br>Group ms <input name=group value=400><br><br>Measured acceptor enabled level <select name=drive required><option value=''>Choose measured level</option><option value='1'>High enables</option><option value='0'>Low enables</option></select>"
      "<details><summary>Universal Wireless Board v03 peripherals</summary><p>Recorded mapping: D6=GPIO12 coin, D7=GPIO13 enable. Confirm on your board. Enter GPIO numbers. Leave unused peripherals blank.</p>"
      "LCD <select name=lcd><option value='off'>Disabled</option><option>16x2</option><option>20x4</option></select> PCF8574 address (decimal) <input name=addr value=39> SDA GPIO <input name=sda> SCL GPIO <input name=scl>"
      "<br>Display page button GPIO (active low to ground) <input name=button> Night lamp control GPIO <input name=lamp> Lamp active level <select name=lampHigh><option value=''>Select</option><option>0</option><option>1</option></select>"
      "<br>Insert indicator GPIO <input name=indicator> Indicator active level <select name=indicatorHigh><option value=''>Select</option><option>0</option><option>1</option></select></details>"
      "<label><input type=checkbox name=confirmed required> I verified logic levels, separate load power, pin routing and disabled state at reset.</label><label><input type=checkbox name=init>Initialize a blank controller filesystem</label><br><button>Save & reboot</button></form>"
      "</details><p>STA: "+WiFi.localIP().toString()+"</p>";
    if(peripheralsOn && board.lamp>=0)h+="<form method=POST action=/lamp><button name=on value=1>Lamp on</button><button name=on value=0>Lamp off</button></form>";
    web.send(200,"text/html",h);
  });

  web.on("/lamp",HTTP_POST,[](){
    if(!setupApOn||web.client().localIP()!=WiFi.softAPIP()||web.hostHeader()!=WiFi.softAPIP().toString()||!web.authenticate("admin",cfg.apPass)){web.requestAuthentication();return;}
    if(!peripheralsOn||board.lamp<0){web.send(409);return;}
    nightOn=web.arg("on")=="1";web.send(200,"text/plain",nightOn?"Lamp on":"Lamp off");
  });
  web.on("/save",HTTP_POST,[](){
    if(!setupApOn || web.client().localIP()!=WiFi.softAPIP() || web.hostHeader()!=WiFi.softAPIP().toString() ||
       !web.authenticate("admin",cfg.apPass)){web.requestAuthentication();return;}
    if(pendingPulses || (fsReady && LittleFS.exists("/pending.new")) || admissionFault){web.send(409,"text/plain","Resolve pending evidence first");return;}
    IPAddress address;
    if(!address.fromString(web.arg("server")) || web.arg("id").length()<1 || web.arg("id").length()>32 ||
       web.arg("k").length()!=64){web.send(400,"text/plain","Enter the router IPv4, slot ID and 64-digit pairing key");return;}
    for(char ch: web.arg("k"))if(!isxdigit(ch)){web.send(400);return;}
    for(char ch: web.arg("id"))if(!isalnum(ch)&&ch!='_'&&ch!='-'){web.send(400);return;}
    int debounce=0, group=0;
    if(!parseGpioNumber(web.arg("deb").c_str(),250,debounce) || debounce<1 ||
       !parseGpioNumber(web.arg("group").c_str(),2000,group) || group<=debounce){web.send(400);return;}

    String newSsid=web.arg("s"),newPass=web.arg("p").length()?web.arg("p"):String(cfg.pass);
    int coinPin=0,relayPin=0;
    if(!parseGpioNumber(web.arg("coin").c_str(),16,coinPin) ||
       !parseGpioNumber(web.arg("relay").c_str(),16,relayPin) ||
       (!validRuntimePins(coinPin,relayPin) || (web.arg("edge")!="falling" && web.arg("edge")!="rising"))){
      web.send(400,"text/plain","GPIO values must be whole decimal pins with a safe ESP8266 Coin In / Enable mapping. Settings were NOT saved.");
      return;
    }
    BoardSetup next={coinPin,relayPin,web.arg("edge")=="falling",web.arg("drive")=="1",debounce,group,-1,-1,0,16,2,-1,-1,0,-1,0};
    bool ok=web.hasArg("confirmed")&&(web.arg("drive")=="0"||web.arg("drive")=="1");
    if(web.arg("lcd")!="off"){
      next.columns=web.arg("lcd")=="20x4"?20:16;next.rows=next.columns==20?4:2;
      ok=ok&&(web.arg("lcd")=="16x2"||web.arg("lcd")=="20x4")&&parseGpioNumber(web.arg("addr").c_str(),63,next.address)&&
         parseGpioNumber(web.arg("sda").c_str(),16,next.sda)&&parseGpioNumber(web.arg("scl").c_str(),16,next.scl);
    }
    auto optionalPin=[&](const char* field,int &value){return !web.arg(field).length()||parseGpioNumber(web.arg(field).c_str(),16,value);};
    ok=ok&&optionalPin("button",next.button)&&optionalPin("lamp",next.lamp)&&optionalPin("indicator",next.indicator);
    if(next.lamp>=0)ok=ok&&parseGpioNumber(web.arg("lampHigh").c_str(),1,next.lampHigh);
    if(next.indicator>=0)ok=ok&&parseGpioNumber(web.arg("indicatorHigh").c_str(),1,next.indicatorHigh);
    if(!ok||!next.valid()){web.send(400,"text/plain","Check GPIO conflicts, LCD backpack address and measured active levels.");return;}
    if(!verifyWifi(newSsid,newPass)){
      web.send(400,"text/plain","Wi-Fi verification failed. Settings were NOT saved. Setup mode remains active.");
      if(strlen(cfg.ssid))WiFi.begin(cfg.ssid,cfg.pass); startSetupAp(); return;
    }
    strlcpy(cfg.ssid,newSsid.c_str(),sizeof(cfg.ssid));strlcpy(cfg.pass,newPass.c_str(),sizeof(cfg.pass));
    strlcpy(cfg.server,web.arg("server").c_str(),sizeof(cfg.server));if(web.arg("k").length())strlcpy(cfg.key,web.arg("k").c_str(),sizeof(cfg.key));strlcpy(cfg.id,web.arg("id").c_str(),sizeof(cfg.id));
    cfg.coinActiveLow=web.arg("edge")=="falling";cfg.coinPin=(uint8_t)coinPin;cfg.insertLedPin=255;cfg.relayPin=(uint8_t)relayPin;
    if(!fsReady){
      if(!web.hasArg("init") || !LittleFS.format() || !LittleFS.begin()){web.send(409,"text/plain","Initialize blank storage explicitly");return;}
    }
    if(!next.save()){web.send(500,"text/plain","Board settings could not be saved.");return;}
    saveCfg();web.send(200,"text/plain","Wi-Fi verified and settings saved. Rebooting...");delay(700);ESP.restart();
  });
  web.begin();
  configuredApSince=millis();
}

void connectSta(){
  if(!strlen(cfg.ssid))return;
  WiFi.begin(cfg.ssid,cfg.pass);
  uint32_t t=millis();
  while(WiFi.status()!=WL_CONNECTED && millis()-t<12000){delay(250);yield();}
  if(WiFi.status()==WL_CONNECTED){wifiFailures=0;
    denyRemoteControl();}
}

bool clearPending(bool committed){
  if(!committed){
    return false;
  }
  BpPendingSequence next=pendingSequenceState;
  int ok=committed?bp_pending_sequence_commit(&next):bp_pending_sequence_abandon(&next);
  if(!ok || !persistPendingSequence(next)){
    fsReady=false; pendingReady=true;
    Serial.println("CRITICAL: sequence acknowledgment state failed; coin relay disabled.");
    return false;
  }
  pendingPulses=0; pendingReady=false; pendingNonce=""; pendingTarget=""; lastSend=0;
  return true;
}

void processCapturedCoinPulses() {
  if (benchOnly || coinCapturePersistenceFault) return;

  CoinPulseEvent events[CoinPulseCapture::kMaxPulses];
  uint8_t captured=0;
  bool overflow=false;
  uint32_t overflowEpoch=0;
  if (!coinPulseCapture.snapshot(events, CoinPulseCapture::kMaxPulses,
                                 &captured, &overflow, &overflowEpoch)) {
    coinCapturePersistenceFault=true;
    failClosedCoinCapture("CRITICAL: coin pulse queue snapshot failed; events retained in RAM; admission disabled.");
    return;
  }
  if (!captured && !overflow) return;

  if (overflow) {
    if (!persistCapturedCoinQuarantine(events, captured, true, overflowEpoch, "QUEUE_OVERFLOW")) {
      failClosedCoinCaptureStorage("CRITICAL: overflow quarantine append/readback failed; ISR evidence remains queued; relay disabled.");
    } else {
      failClosedCoinCapture("CRITICAL: ISR queue overflow recorded in quarantine; coin admission disabled for manual reconciliation.");
    }
    return;
  }

  // Denied/ambiguous pulses are appended to the bounded local diagnostic log
  // and byte-checked before their RAM queue prefix is acknowledged. This is
  // not a controller receipt or flash power-loss guarantee. A failed append
  // leaves the ISR queue untouched.
  if (pendingReady) {
    if (!persistCapturedCoinQuarantine(events, captured, false, overflowEpoch, "PENDING_AWAITING_DISPOSITION")) {
      failClosedCoinCaptureStorage("CRITICAL: pending-disposition quarantine failed; captured edges remain queued; relay disabled.");
    } else {
      failClosedCoinCapture("CRITICAL: pulse arrived while a prior event awaits reconciliation; new edges quarantined; no credit.");
    }
    return;
  }
  if (!insertMode || !fsReady || !activeTarget.length()) {
    if (!persistCapturedCoinQuarantine(events, captured, false, overflowEpoch, "ADMISSION_DENIED")) {
      failClosedCoinCaptureStorage("CRITICAL: denied-pulse quarantine failed; captured edges remain queued; no credit.");
    } else {
      failClosedCoinCapture("CRITICAL: unexpected pulse while admission denied; local diagnostic record written; no credit.");
    }
    return;
  }
  if (captured > 255 - pendingPulses) {
    if (!persistCapturedCoinQuarantine(events, captured, false, overflowEpoch, "PENDING_CAPACITY")) {
      failClosedCoinCaptureStorage("CRITICAL: capacity quarantine failed; captured edges remain queued; no credit.");
    } else {
      failClosedCoinCapture("CRITICAL: captured pulses exceed pending capacity; quarantine recorded; no credit.");
    }
    return;
  }

  const uint8_t previousPendingPulses=pendingPulses;
  const String previousPendingNonce=pendingNonce;
  const String previousPendingTarget=pendingTarget;
  const uint32_t previousLastEdge=lastEdge;
  if (pendingPulses == 0) {
    pendingNonce=freshNonce();
    pendingTarget=activeTarget;
  }
  if (pendingTarget != activeTarget) {
    pendingPulses=previousPendingPulses;
    pendingNonce=previousPendingNonce;
    pendingTarget=previousPendingTarget;
    lastEdge=previousLastEdge;
    if (!persistCapturedCoinQuarantine(events, captured, false, overflowEpoch, "TARGET_CHANGED")) {
      failClosedCoinCaptureStorage("CRITICAL: target-change quarantine failed; captured edges remain queued; no credit.");
    } else {
      failClosedCoinCapture("CRITICAL: captured pulse target changed; quarantine recorded; admission disabled.");
    }
    return;
  }

  pendingPulses=static_cast<uint8_t>(previousPendingPulses + captured);
  lastEdge=events[captured-1].atMs;
  if (!savePending()) {
    pendingPulses=previousPendingPulses;
    pendingNonce=previousPendingNonce;
    pendingTarget=previousPendingTarget;
    lastEdge=previousLastEdge;
    if (!persistCapturedCoinQuarantine(events, captured, false, overflowEpoch, "PENDING_WRITE_FAILED")) {
      failClosedCoinCaptureStorage("CRITICAL: pending journal and quarantine writes failed; captured edges remain queued; relay disabled.");
    } else {
      failClosedCoinCapture("CRITICAL: pending journal write failed; captured edges quarantined; manual reconciliation required.");
    }
    return;
  }

  if (!coinPulseCapture.acknowledge(captured, overflowEpoch)) {
    coinCapturePersistenceFault=true;
    failClosedCoinCapture("CRITICAL: pending journal write returned success but ISR queue acknowledgement failed; no dispatch; manual reconciliation required.");
    return;
  }
}

void setup(){
  Serial.begin(115200); loadCfg(); initPendingStore();
  if(!validRuntimePins(cfg.coinPin,cfg.relayPin) || !runtimePinConfigValid){
    runtimePinConfigValid=false;
    Serial.println("CRITICAL: stored GPIO tuple is invalid; using safe pin defaults in RAM and keeping coin admission denied.");
    cfg.coinPin=4;cfg.insertLedPin=14;cfg.relayPin=5;cfg.coinActiveLow=1;
  }
  runCoinPin=cfg.coinPin;runLedPin=cfg.insertLedPin;runRelayPin=cfg.relayPin;runCoinActiveLow=cfg.coinActiveLow;
  benchOnly=!fsReady||!board.load()||board.coin!=cfg.coinPin||board.enable!=cfg.relayPin||board.edgeLow!=cfg.coinActiveLow;
  if(!benchOnly && runtimePinConfigValid && cfg.key[0]){
    runDebounceMs=board.debounce;runPulseGroupMs=board.group;runRelayActiveHigh=board.enableHigh;
    configureRuntimePins(runCoinPin,runRelayPin);beginPeripherals();
  }
  denyRemoteControl();
  if(!runtimePinConfigValid){
    failClosedCoinCapture("CRITICAL: stored GPIO configuration invalid; coin interrupt not attached; admission disabled.");
  } else if (!benchOnly && cfg.key[0] && !coinPulseCapture.begin(runCoinPin, runCoinActiveLow ? FALLING : RISING, coinPulseIsr)) {
    failClosedCoinCapture("CRITICAL: coin interrupt pin or handler is invalid; admission disabled.");
  }
  setupPortal();connectSta();
}

// Physical USB console. Pairing keeps outputs disabled until the operator
// independently assigns and saves pin roles in the WPA2 setup interface.
void serviceConsole(){
  static String line;
  if(!Serial.available())return;
  char c=Serial.read();
  if(c!='\n'){if(c!='\r' && line.length()<260)line+=c;return;}
  if(line=="SETUP"){startSetupAp();Serial.println(String("Setup password: ")+cfg.apPass);}
  else if(line=="STATUS"){
    Serial.printf("STATUS wifi=%d auth=%d window=%d pending=%u ack=%d bench=%d fs=%d\n",
      WiFi.status()==WL_CONNECTED,pairedLink,insertMode,pendingPulses,verifiedAck,benchOnly,fsReady);
  }else if(benchOnly && (line=="OPEN" || line=="SESSION" || line=="PAUSE" || line=="RESUME")){
    WiFiClient client;HTTPClient h;
    const String action=line=="OPEN"?String("open ")+cfg.id:line=="SESSION"?"status":line=="PAUSE"?"pause":"resume";
    if(h.begin(client,"http://"+String(cfg.server)+":8088/cgi-bin/api")){
      h.setTimeout(2000);int code=h.POST(action);String result=h.getString();result.trim();result.replace("\n"," ");
      Serial.printf("CLIENT %d %s\n",code,result.c_str());h.end();
    }
  }else if(benchOnly && line=="INTERNET"){
    WiFiClient client;
    client.setTimeout(1800);int ok=client.connect(IPAddress(1,1,1,1),443);
    Serial.printf("INTERNET %d\n",ok);client.stop();
  }else if(benchOnly && line=="REPLAY" && lastTestCount){
    String seq=exchange("COIN",lastTestNonce,lastTestTarget,lastTestCount);
    Serial.printf("REPLAY %s\n",seq.c_str());
  }else if(line.startsWith("PAIR ") && !pendingPulses && benchOnly){
    int sep=line.indexOf(' ',5);
    int endKey=line.indexOf(' ',sep+1);
    String key=endKey<0?line.substring(sep+1):line.substring(sep+1,endKey);
    String slot=endKey<0?String("slot1"):line.substring(endKey+1);
    IPAddress addr;
    bool okay=sep>5 && addr.fromString(line.substring(5,sep)) && key.length()==64;
    for(char ch:key)if(!isxdigit(ch))okay=false;
    if(slot.length()<1 || slot.length()>=sizeof(cfg.id))okay=false;
    for(char ch:slot)if(!isalnum(ch) && ch!='_' && ch!='-')okay=false;
    if(okay && !fsReady){
      // Explicit physical provisioning only. Refuse to erase mounted evidence.
      if(!LittleFS.begin() && LittleFS.format())initPendingStore();
    }
    if(okay && fsReady && !pendingPulses){
      strlcpy(cfg.key,key.c_str(),sizeof(cfg.key));
      strlcpy(cfg.server,addr.toString().c_str(),sizeof(cfg.server));
      strlcpy(cfg.id,slot.c_str(),sizeof(cfg.id));strcpy(cfg.ssid,"Blaze PisoWiFi Lab");cfg.pass[0]=0;
      saveCfg(); WiFi.begin(cfg.ssid);Serial.println("PAIRED settings saved");
    }else Serial.println("PAIR denied");
  }else if(line.startsWith("TEST ") && benchOnly && fsReady && !admissionFault && insertMode && !pendingPulses){
    int count=0;
    if(parseGpioNumber(line.substring(5).c_str(),255,count) && count>0){
      verifiedAck=false;pendingPulses=count;pendingNonce=freshNonce();pendingTarget=activeTarget;
      if(savePending()){lastTestNonce=pendingNonce;lastTestTarget=pendingTarget;lastTestCount=count;pendingReady=true;lastSend=0;denyRemoteControl();Serial.println("TEST journaled");}
      else failClosedCoinCaptureStorage("TEST journal failure");
    }
  }
  line="";
}

void loop(){
  updatePeripherals();
  serviceConsole();
  processCapturedCoinPulses();
  web.handleClient();
  processCapturedCoinPulses();

  if(WiFi.status()!=WL_CONNECTED && strlen(cfg.ssid) && millis()-lastPoll>8000){
    WiFi.disconnect();WiFi.begin(cfg.ssid,cfg.pass);wifiFailures++;lastPoll=millis();
    if(wifiFailures>=maxWifiRetries)startSetupAp();
  }

  if(insertMode && (WiFi.status()!=WL_CONNECTED || millis()-windowOpened>3000) && !pendingPulses){
    denyRemoteControl();
  }
  if(!admissionFault && fsReady && runtimePinConfigValid && !insertMode && !pendingPulses &&
     WiFi.status()==WL_CONNECTED && millis()-lastPoll>1000){
    uint32_t started=millis();
    String target=exchange("POLL",freshNonce(),"-",0);
    lastPoll=millis();
    pairedLink=target.length()!=0;
    processCapturedCoinPulses();
    if(!admissionFault && millis()-started<2000 &&
       target.length()==32 && bp_pending_sequence_hex_token(target.c_str(),32,32)){
      activeTarget=target;
      windowOpened=millis();
      insertMode=controllerEnabled=coinEnabled=relayEnabled=ledEnabled=true;
      applyOutputs();
    }
  }
  if(pendingPulses && !pendingReady && millis()-lastEdge>runPulseGroupMs){
    pendingReady=true;
    denyRemoteControl();
    lastSend=0;
  }
  if(!admissionFault && fsReady && pendingReady && pendingPulses &&
     WiFi.status()==WL_CONNECTED && (lastSend==0 || millis()-lastSend>1500)){
    String sequence=exchange("COIN",pendingNonce,pendingTarget,pendingPulses);
    lastSend=millis();
    bool committed=sequence.length()>0 && sequence.length()<=19 && sequence[0]!='0';
    for(char ch:sequence)if(!isDigit(ch))committed=false;
    if(committed && clearPending(true)){verifiedAck=true;denyRemoteControl();}
  }
  if(setupApOn && strlen(cfg.ssid) && WiFi.status()==WL_CONNECTED && millis()-configuredApSince>600000UL){
    WiFi.softAPdisconnect(true);setupApOn=false;
  }

  delay(2);
}

