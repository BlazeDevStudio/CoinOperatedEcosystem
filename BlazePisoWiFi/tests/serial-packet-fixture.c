#define _GNU_SOURCE
#include <fcntl.h>
#include <stdlib.h>
#include <stdio.h>
#include <string.h>
#include <unistd.h>
#include <poll.h>
#include <signal.h>
#include <sys/wait.h>
static int line(int fd,char *b,size_t max){size_t n=0;while(n+1<max){struct pollfd p={fd,POLLIN,0};if(poll(&p,1,5000)<=0)return -1;char c;if(read(fd,&c,1)!=1)return -1;if(c=='\n'){b[n]=0;return 0;}if(c!='\r')b[n++]=c;}return -1;}
int main(void){
 int m=posix_openpt(O_RDWR|O_NOCTTY);if(m<0||grantpt(m)||unlockpt(m))return 1;
 char *slave=ptsname(m);unlink("/dev/ttyUSB0");if(!slave||symlink(slave,"/dev/ttyUSB0"))return 1;
 pid_t child=fork();if(!child){close(m);execl("/bin/sh","sh","/usr/lib/blazepiso/driver","/etc/blazepiso/drivers/slot1",(char*)0);_exit(127);}
 sleep(1);int counts[]={1,5,5,10},ok=1;char b[256],t[33],nonce[17],msg[200];
 for(int i=0;i<4&&ok;i++){
  write(m,"POLL\n",5);if(line(m,b,sizeof b)||sscanf(b,"WINDOW %32s",t)!=1||strlen(t)!=32){ok=0;break;}
  snprintf(nonce,sizeof nonce,"%016x",100+i);
  snprintf(msg,sizeof msg,"ACTIVITY %s %s %d\n",nonce,t,counts[i]);write(m,msg,strlen(msg));
  if(line(m,b,sizeof b)||strcmp(b,"ACTIVITY active")){ok=0;break;}
  snprintf(msg,sizeof msg,"COIN %s %s %d\n",nonce,t,counts[i]);write(m,msg,strlen(msg));
  if(line(m,b,sizeof b)||strncmp(b,"ACK ",4)){ok=0;break;}
  char original[256];strcpy(original,b);write(m,msg,strlen(msg));if(line(m,b,sizeof b)||strcmp(b,original)){ok=0;break;}
 }
 kill(child,SIGTERM);waitpid(child,0,0);close(m);unlink("/dev/ttyUSB0");
 if(ok)puts("PASS pseudo-tty POLL/ACTIVITY/COIN/ACK, 1+5+5+10 and duplicate ACK");else fprintf(stderr,"Unexpected serial response: %s\n",b);return ok?0:1;
}
