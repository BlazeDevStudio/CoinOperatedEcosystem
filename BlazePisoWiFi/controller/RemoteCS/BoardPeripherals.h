#pragma once
#include <Wire.h>

// Optional HD44780 with a PCF8574 backpack: P0 RS, P1 RW, P2 E, P3 backlight, P4..P7 data.
struct BoardSetup {
 int coin,enable,edgeLow,enableHigh,debounce,group;
 int sda,scl,address,columns,rows,button,lamp,lampHigh,indicator,indicatorHigh;
 bool valid() const {
  if(!validRuntimePins(coin,enable)||edgeLow<0||edgeLow>1||enableHigh<0||enableHigh>1||
     debounce<1||debounce>250||group<=debounce||group>2000)return false;
  bool lcd=sda!=-1;
  if(lcd!=(scl!=-1)||(lcd&&(!((address>=0x20&&address<=0x27)||(address>=0x38&&address<=0x3f))||
      !((rows==2&&columns==16)||(rows==4&&columns==20)))))return false;
  if(lampHigh<0||lampHigh>1||indicatorHigh<0||indicatorHigh>1)return false;
  unsigned used=(1U<<coin)|(1U<<enable);
  for(int pin:{sda,scl,button,lamp,indicator}){
   if(pin==-1)continue;
   if(!(pin==4||pin==5||pin==12||pin==13||pin==14||pin==16)||(used&(1U<<pin)))return false;
   used|=1U<<pin;
  }
  return sda!=16&&scl!=16&&button!=16;
 }
 bool save() const {
  File f=LittleFS.open("/board.new","w");if(!f)return false;
  char line[112];int n=snprintf(line,sizeof(line),"B3 %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d\n",coin,enable,edgeLow,enableHigh,debounce,group,sda,scl,address,columns,rows,button,lamp,lampHigh,indicator,indicatorHigh);
  bool ok=n>0&&size_t(n)<sizeof(line)&&f.write((const uint8_t*)line,n)==size_t(n);f.close();return ok&&LittleFS.rename("/board.new","/board.cfg");
 }
 bool load(){
  File f=LittleFS.open("/board.cfg","r");if(!f||f.size()>112)return false;
  String line=f.readStringUntil('\n');char extra;
  return sscanf(line.c_str(),"B3 %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %d %c",&coin,&enable,&edgeLow,&enableHigh,&debounce,&group,&sda,&scl,&address,&columns,&rows,&button,&lamp,&lampHigh,&indicator,&indicatorHigh,&extra)==16&&valid();
 }
};
BoardSetup board{};
bool displayOn=false,peripheralsOn=false,detailsOn=false,nightOn=false;
void lcdNibble(uint8_t v,bool data){
 uint8_t value=(v<<4)|8|(data?1:0);
 Wire.beginTransmission(board.address);Wire.write(value);Wire.write(value|4);Wire.write(value);
 if(Wire.endTransmission()!=0)displayOn=false;
 delayMicroseconds(50);
}
void lcdByte(uint8_t v,bool data=false){lcdNibble(v>>4,data);lcdNibble(v&15,data);}
void lcdLine(uint8_t row,const String &s){
 static const uint8_t offset[]={0,64,20,84};lcdByte(0x80|offset[row]);
 for(int i=0;i<board.columns;i++)lcdByte(i<(int)s.length()?s[i]:' ',true);
}
void beginPeripherals(){
 for(int p:{board.lamp,board.indicator})if(p>=0){
  writeLogical(p,false,p==board.lamp?board.lampHigh:board.indicatorHigh);pinMode(p,OUTPUT);
 }
 if(board.button>=0)pinMode(board.button,INPUT_PULLUP);
 peripheralsOn=true;if(board.sda<0)return;
 Wire.begin(board.sda,board.scl);Wire.setClock(100000);Wire.beginTransmission(board.address);
 if(Wire.endTransmission()!=0)return;
 displayOn=true;delay(50);lcdNibble(3,false);delay(5);lcdNibble(3,false);delay(1);lcdNibble(3,false);lcdNibble(2,false);
 lcdByte(0x28);lcdByte(0x0c);lcdByte(0x06);lcdByte(1);delay(2);
}
void updatePeripherals(){
 if(!peripheralsOn)return;
 static bool sampledLow=false,stableLow=true,buttonArmed=false;static uint32_t buttonChanged=0,lastDraw=0;
 uint32_t now=millis();
 if(board.button>=0){
  bool low=digitalRead(board.button)==LOW;
  if(low!=sampledLow){sampledLow=low;buttonChanged=now;}
  if(now-buttonChanged>=150 && stableLow!=sampledLow){
    stableLow=sampledLow;
    if(!stableLow)buttonArmed=true;
    else if(buttonArmed){
      buttonArmed=false;
      String target=activeTarget.length()?activeTarget:pendingTarget;
      if((insertMode||pendingPulses)&&target.length()==32){cancelTarget=target;cancelRequested=true;}
    }
  }
 }
 if(board.indicator>=0)writeLogical(board.indicator,insertMode&&!admissionFault,board.indicatorHigh);
 if(board.lamp>=0)writeLogical(board.lamp,nightOn,board.lampHigh);
 if(!displayOn||now-lastDraw<750)return;lastDraw=now;
 String status=admissionFault?"Check controller":pendingPulses?"Credit pending":insertMode?"Insert coin":pairedLink?"Slot ready":"Connecting";
 lcdLine(0,detailsOn?"Router":String(cfg.id));lcdLine(1,detailsOn?String(cfg.server):status);
 if(board.rows==4){lcdLine(2,WiFi.localIP().toString());lcdLine(3,"Pulses: "+String(pendingPulses));}
}
