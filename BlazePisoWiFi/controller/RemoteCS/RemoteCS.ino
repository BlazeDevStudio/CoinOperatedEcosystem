#include <ESP8266WiFi.h>
#include <DNSServer.h>
#include "SetupPage.h"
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

struct WifiChoice { char ssid[33];uint8_t mac[6];uint8_t channel; };
Config cfg;
ESP8266WebServer web(80);
DNSServer setupDns;
bool cancelRequested=false, setupRequested=false;
bool remoteEnabled=false;
String remoteConfig,cancelTarget;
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
uint8_t pendingPulses=0, activityPulses=0;
uint32_t lastActivitySend=0;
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
  int split=response.lastIndexOf(' ');
  if(split<1 || split>512 || response.length()!=unsigned(split+65))return "";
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
 if(setupApOn){Serial.println("BlazePwifi setup AP: "+setupApName);return;}
 setupApName="BlazePwifi-Vendo-"+String(ESP.getChipId(),HEX);
 WiFi.mode(WIFI_AP_STA);WiFi.softAP(setupApName.c_str());
 setupDns.start(53,"*",WiFi.softAPIP());setupApOn=true;configuredApSince=millis();
 Serial.println("BlazePwifi setup AP: "+setupApName);
}
void stopSetupAp(){
 setupDns.stop();WiFi.softAPdisconnect(true);WiFi.mode(WIFI_STA);setupApOn=false;
}
String escapeHtml(String value){
 value.replace("&","&amp;");value.replace("<","&lt;");value.replace(">","&gt;");value.replace("\"","&quot;");return value;
}
void setupPortal(){
 web.on("/",[](){
  if(!setupApOn||web.client().localIP()!=WiFi.softAPIP()){web.send(403);return;}
  web.send_P(200,"text/html; charset=utf-8",setupPage);
 });
 web.on("/scan",[](){
  if(!setupApOn||web.client().localIP()!=WiFi.softAPIP()){web.send(403);return;}
  int count=WiFi.scanComplete();
  if(web.hasArg("start")&&count!=WIFI_SCAN_RUNNING){WiFi.scanDelete();WiFi.scanNetworks(true,true);web.send(202,"application/json","[]");return;}
  if(count==WIFI_SCAN_RUNNING){web.send(202,"application/json","[]");return;}
  if(count<0){web.send(503,"application/json","[]");return;}
  String result="[";
  for(int i=0;i<count;i++){
   if(i)result+=",";
   String ssid=WiFi.SSID(i),quoted;
   for(unsigned j=0;j<ssid.length();j++){unsigned char c=ssid[j];if(c=='"'||c=='\\'){quoted+='\\';quoted+=char(c);}else if(c<32){char escaped[7];snprintf(escaped,sizeof(escaped),"\\u%04x",c);quoted+=escaped;}else quoted+=char(c);}
   result+="{\"ssid\":\""+quoted+"\",\"bssid\":\""+WiFi.BSSIDstr(i)+"\",\"channel\":"+String(WiFi.channel(i))+",\"rssi\":"+String(WiFi.RSSI(i))+",\"open\":"+(WiFi.encryptionType(i)==ENC_TYPE_NONE?"true":"false")+"}";
  }
  web.send(200,"application/json",result+"]");
 });
 web.on("/setup",HTTP_POST,[](){
  if(!setupApOn||web.client().localIP()!=WiFi.softAPIP()){web.send(403);return;}
  if(pendingPulses||insertMode){web.send(409,"text/plain","Finish pending credit before reconfiguration.");return;}
  String ssid=web.arg("ssid"),password=web.arg("password"),server=web.arg("server");IPAddress ip;
  if(!ssid.length()||ssid.length()>32||password.length()>64||(server.length()&&!ip.fromString(server))){web.send(400,"text/plain","Check the network and server address.");return;}
  if(!fsReady){if(!web.hasArg("init")||LittleFS.begin()||!LittleFS.format()){web.send(409,"text/plain","Storage requires attention. Existing pending records must be recovered before setup.");return;}initPendingStore();}
  WifiChoice choice{};String selected=web.arg("bssid");
  if(selected.length()){
   unsigned bytes[6];char extra;
   if(selected.length()!=17||sscanf(selected.c_str(),"%2x:%2x:%2x:%2x:%2x:%2x%c",&bytes[0],&bytes[1],&bytes[2],&bytes[3],&bytes[4],&bytes[5],&extra)!=6){web.send(400,"text/plain","Select an access point from the scan results.");return;}
   strlcpy(choice.ssid,ssid.c_str(),sizeof(choice.ssid));for(int i=0;i<6;i++)choice.mac[i]=bytes[i];choice.channel=web.arg("channel").toInt();
   File file=LittleFS.open("/wifi-choice.new","w");
   if(!file||file.write((uint8_t*)&choice,sizeof(choice))!=sizeof(choice)){web.send(500,"text/plain","Could not save the access point selection. Controller storage may be full or unavailable.");return;}file.close();
   if(!LittleFS.rename("/wifi-choice.new","/wifi-choice")){web.send(500,"text/plain","Could not commit the access point selection. Your previous settings are retained.");return;}
  }else LittleFS.remove("/wifi-choice");
  strlcpy(cfg.ssid,ssid.c_str(),sizeof(cfg.ssid));strlcpy(cfg.pass,password.c_str(),sizeof(cfg.pass));
  strlcpy(cfg.server,server.c_str(),sizeof(cfg.server));
  if(!strlen(cfg.key)){String key=freshNonce()+freshNonce()+freshNonce()+freshNonce();strlcpy(cfg.key,key.c_str(),sizeof(cfg.key));}
  String id="vendo-"+String(ESP.getChipId(),HEX);strlcpy(cfg.id,id.c_str(),sizeof(cfg.id));
  File disabled=LittleFS.open("/remote-disabled","w");disabled.close();
  EEPROM.put(0,cfg);if(!EEPROM.commit()){web.send(500,"text/plain","Settings could not be saved.");return;}
  LittleFS.remove("/setup-required");
  web.send(200,"text/html","<meta name=viewport content='width=device-width'><h2>Settings saved</h2><p>Restarting. Rejoin your normal network and open the PisoWiFi administrator page to approve and configure this controller.</p>");delay(1500);ESP.restart();
 });
 web.onNotFound([](){
  if(!setupApOn||web.client().localIP()!=WiFi.softAPIP()){web.send(404);return;}
  web.sendHeader("Location","http://192.168.4.1/");web.send(302,"text/plain","");
 });
 web.begin();
}
void syncRouter(){
 if(WiFi.status()!=WL_CONNECTED||!strlen(cfg.key)||pendingPulses||insertMode)return;
 if(!strlen(cfg.server)){strlcpy(cfg.server,WiFi.gatewayIP().toString().c_str(),sizeof(cfg.server));saveCfg();}
 if(remoteEnabled)nightOn=exchange("LIGHT",freshNonce(),"-",0)=="1";
 String configuration=exchange("CONFIG",freshNonce(),"-",0);
 pairedLink=configuration.length()!=0;
 if(configuration.length()==0){
  WiFiClient client;HTTPClient http;
  if(http.begin(client,"http://"+String(cfg.server)+":4455/cgi-bin/enroll")){
   http.setTimeout(1500);http.POST(String(cfg.id)+" "+cfg.key);http.end();
  }return;
 }
 if(configuration=="-"||configuration==remoteConfig)return;
 int enabled=0;BoardSetup next;char extra;
 if(sscanf(configuration.c_str(),"E%d B3 %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %c",
  &enabled,&next.coin,&next.enable,&next.edgeLow,&next.enableHigh,&next.debounce,&next.group,&next.sda,&next.scl,&next.address,&next.columns,&next.rows,&next.button,&next.lamp,&next.lampHigh,&next.indicator,&next.indicatorHigh,&extra)!=17||!next.valid()||(enabled!=0&&enabled!=1))return;
 remoteConfig=configuration;
 if(!enabled){denyRemoteControl();nightOn=false;remoteEnabled=false;File flag=LittleFS.open("/remote-disabled","w");flag.close();return;}
 if(!next.save())return;
 cfg.coinPin=next.coin;cfg.relayPin=next.enable;cfg.coinActiveLow=next.edgeLow;saveCfg();
 LittleFS.remove("/remote-disabled");
 if(!remoteEnabled||!peripheralsOn){delay(100);ESP.restart();}
 // Apply changed pin assignments after a clean restart.
 BoardSetup prior=board;
 if(memcmp(&prior,&next,sizeof(next))!=0){delay(100);ESP.restart();}
}

void joinConfiguredWifi(){
 WifiChoice choice{};File file=LittleFS.open("/wifi-choice","r");
 if(file&&file.read((uint8_t*)&choice,sizeof(choice))==sizeof(choice)&&choice.ssid[32]==0&&String(choice.ssid)==cfg.ssid){
  WiFi.begin(cfg.ssid,cfg.pass,0,choice.mac,true);
 }else WiFi.begin(cfg.ssid,cfg.pass);
}
void connectSta(){
  if(!strlen(cfg.ssid))return;
  joinConfiguredWifi();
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
  pendingPulses=0; activityPulses=0; pendingReady=false; pendingNonce=""; pendingTarget=""; lastSend=0;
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
  benchOnly=LittleFS.exists("/remote-disabled")||!fsReady||!board.load()||board.coin!=cfg.coinPin||board.enable!=cfg.relayPin||board.edgeLow!=cfg.coinActiveLow;
  if(!LittleFS.exists("/remote-disabled") && !benchOnly && runtimePinConfigValid && cfg.key[0]){
    runDebounceMs=board.debounce;runPulseGroupMs=board.group;runRelayActiveHigh=board.enableHigh;
    configureRuntimePins(runCoinPin,runRelayPin);beginPeripherals();
  }
  denyRemoteControl();
  if(!runtimePinConfigValid){
    failClosedCoinCapture("CRITICAL: stored GPIO configuration invalid; coin interrupt not attached; admission disabled.");
  } else if (!LittleFS.exists("/remote-disabled") && !benchOnly && cfg.key[0] && !coinPulseCapture.begin(runCoinPin, runCoinActiveLow ? FALLING : RISING, coinPulseIsr)) {
    failClosedCoinCapture("CRITICAL: coin interrupt pin or handler is invalid; admission disabled.");
  }
  remoteEnabled=!LittleFS.exists("/remote-disabled");
  const String build="lab.11";File prior=LittleFS.open("/setup-build","r");String installed=prior?prior.readString():String("");prior.close();
  if(fsReady&&installed!=build){File marker=LittleFS.open("/setup-required","w");marker.close();File version=LittleFS.open("/setup-build","w");version.print(build);version.close();}
  setupRequested=LittleFS.exists("/setup-required");
  setupPortal();WiFi.mode(WIFI_STA);
  if(setupRequested){WiFi.disconnect();startSetupAp();}else connectSta();
  if(!strlen(cfg.ssid)||WiFi.status()!=WL_CONNECTED)startSetupAp();
}

// Physical USB console. Pairing keeps outputs disabled until the operator
// independently assigns and saves pin roles in the router administrator interface.
void serviceConsole(){
  static String line;
  if(!Serial.available())return;
  char c=Serial.read();
  if(c!='\n'){if(c!='\r' && line.length()<260)line+=c;return;}
  if(line=="SETUP"){File marker=LittleFS.open("/setup-required","w");marker.close();setupRequested=true;startSetupAp();Serial.println("Open setup AP; browse http://192.168.4.1");}
  else if(line=="STATUS"){
    Serial.printf("STATUS wifi=%d auth=%d window=%d pending=%u ack=%d bench=%d fs=%d ap=%d enabled=%d bssid=%s\n",
      WiFi.status()==WL_CONNECTED,pairedLink,insertMode,pendingPulses,verifiedAck,benchOnly,fsReady,setupApOn,remoteEnabled,WiFi.BSSIDstr().c_str());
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
  if(setupApOn)setupDns.processNextRequest();
  if(setupApOn&&!setupRequested&&WiFi.status()==WL_CONNECTED&&strlen(cfg.ssid)&&millis()-configuredApSince>15000)stopSetupAp();
  static uint32_t lastSync=0;
  if(millis()-lastSync>5000){lastSync=millis();syncRouter();}
  if(cancelRequested){
   relayEnabled=false;coinEnabled=false;applyOutputs();
   if(!pendingPulses&&millis()-lastEdge>runPulseGroupMs){
    if(!cancelTarget.length())cancelRequested=false;
    String result=cancelTarget.length()==32?exchange("CANCEL",freshNonce(),cancelTarget,0):String("");
    if(result=="closed"){cancelRequested=false;cancelTarget="";denyRemoteControl();}
   }
  }
  updatePeripherals();
  serviceConsole();
  processCapturedCoinPulses();
  web.handleClient();
  processCapturedCoinPulses();

  if(!setupRequested && WiFi.status()!=WL_CONNECTED && strlen(cfg.ssid) && millis()-lastPoll>8000){
    WiFi.disconnect();joinConfiguredWifi();wifiFailures++;lastPoll=millis();
    if(wifiFailures>=maxWifiRetries&&!setupApOn)startSetupAp();
  }

  if(insertMode && (WiFi.status()!=WL_CONNECTED || millis()-windowOpened>3000) && !pendingPulses){
    denyRemoteControl();
  }
  if(remoteEnabled && !cancelRequested && !admissionFault && fsReady && runtimePinConfigValid && !insertMode && !pendingPulses &&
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
  if(pendingPulses && !pendingReady && activityPulses!=pendingPulses && WiFi.status()==WL_CONNECTED && millis()-lastActivitySend>500){
    uint8_t count=pendingPulses;lastActivitySend=millis();
    String result=exchange("ACTIVITY",pendingNonce,pendingTarget,count);
    if(result=="active")activityPulses=count;
    processCapturedCoinPulses();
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


  delay(2);
}

