/* Blaze native modem-line coin capture. Independent implementation, MIT.
 * Linux tty ioctl layer; accounting stays in the existing OpenWrt ledger.
 * Poll/control and receipt jobs run separately from edge capture. */
#define _GNU_SOURCE
#include <sys/ioctl.h>
#include <sys/stat.h>
#include <sys/statvfs.h>
#include <sys/file.h>
#include <sys/wait.h>
#include <linux/serial.h>
#include <termios.h>
#include <dirent.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <errno.h>
#include <time.h>
#include <unistd.h>

static volatile sig_atomic_t stopping;
static int fd=-1,output_mask,active_high,journal_fd=-1,enabled;
static const char *slot,*spool;
static char active_target[33]="-",nonce[17],run[17];
static unsigned count,sequence;
static uint64_t last_pulse,lease,closing;
struct job { pid_t pid; int pipe; size_t size; char reply[256],file[80]; };
static uint64_t now_ms(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return (uint64_t)t.tv_sec*1000+t.tv_nsec/1000000;}
static void stop(int n){(void)n;stopping=1;}
static int hex(const char *s,size_t n){if(strlen(s)!=n)return 0;for(size_t i=0;i<n;i++)if(!strchr("0123456789abcdef",s[i]))return 0;return 1;}
static void random_id(char out[17]){unsigned char b[8];int r=open("/dev/urandom",O_RDONLY);if(r<0||read(r,b,8)!=8)exit(1);close(r);for(int i=0;i<8;i++)sprintf(out+i*2,"%02x",b[i]);}
static int set_enabled(int on){int bits=output_mask;int asserted=on?active_high:!active_high;
 if(ioctl(fd,asserted?TIOCMBIS:TIOCMBIC,&bits)<0)return -1;
 enabled=on;return 0;
}
static int durable(void){
 char file[48],tmp[48],record[128];snprintf(file,sizeof file,"%s.pending",nonce);snprintf(tmp,sizeof tmp,"%s.tmp",nonce);
 int n=snprintf(record,sizeof record,"%s %s %u\n",active_target,nonce,count);
 int f=openat(journal_fd,tmp,O_WRONLY|O_CREAT|O_TRUNC|O_NOFOLLOW,0600);if(f<0)return -1;
 int ok=write(f,record,n)==n&&fsync(f)==0;close(f);
 if(!ok||renameat(journal_fd,tmp,journal_fd,file)<0||fsync(journal_fd)<0)return -1;return 0;
}
static int seal(void){if(!count)return 0;char a[48],b[48];snprintf(a,sizeof a,"%s.pending",nonce);snprintf(b,sizeof b,"%s.ready",nonce);
 if(renameat(journal_fd,a,journal_fd,b)<0||fsync(journal_fd)<0)return -1;count=0;return 0;}
static int receipt(const char *file,char target[33],char id[17],char pulses[8]){
 int f=openat(journal_fd,file,O_RDONLY|O_NOFOLLOW);if(f<0)return -1;char b[128]={0},extra;ssize_t n=read(f,b,sizeof b-1);close(f);unsigned c;
 if(n<=0||sscanf(b,"%32s %16s %u %c",target,id,&c,&extra)!=3||!hex(target,32)||!hex(id,16)||c<1||c>255)return -1;
 if(strncmp(file,id,16))return -1;snprintf(pulses,8,"%u",c);return 0;
}
static int queued(char file[80],int recover){
 DIR *d=opendir(spool);if(!d)return -1;struct dirent *e;unsigned total=0;file[0]=0;
 while((e=readdir(d))){size_t n=strlen(e->d_name);if(n!=22&&n!=24)continue;
  if(strcmp(e->d_name+16,".ready")&&strcmp(e->d_name+16,".pending"))continue;
  char id[17];memcpy(id,e->d_name,16);id[16]=0;if(!hex(id,16)){closedir(d);return -1;}
  total++;if(count&&!strcmp(id,nonce))continue;if(!file[0]&&(!strcmp(e->d_name+16,".ready")||recover))snprintf(file,80,"%s",e->d_name);
 }closedir(d);return total>64?-1:(int)total;
}
static int launch(struct job *j,const char *op,const char *a,const char *b,const char *c){
 int p[2];if(pipe2(p,O_CLOEXEC)<0)return -1;pid_t pid=fork();if(pid<0){close(p[0]);close(p[1]);return -1;}
 if(!pid){dup2(p[1],1);close(p[0]);close(p[1]);if(fd>=0)close(fd);if(journal_fd>=0)close(journal_fd);
  execl("/bin/sh","sh","/usr/lib/blazepiso/serial-account",slot,op,a,b,c,(char*)0);_exit(127);}
 close(p[1]);fcntl(p[0],F_SETFL,O_NONBLOCK);j->pid=pid;j->pipe=p[0];j->size=0;j->reply[0]=0;return 0;
}
static int completed(struct job *j){
 if(!j->pid)return 0;ssize_t n=read(j->pipe,j->reply+j->size,sizeof j->reply-1-j->size);if(n>0)j->size+=(size_t)n;j->reply[j->size]=0;
 int status=0;pid_t done=waitpid(j->pid,&status,WNOHANG);if(done==0|| (done<0&&errno==EINTR))return 0;
 while((n=read(j->pipe,j->reply+j->size,sizeof j->reply-1-j->size))>0)j->size+=(size_t)n;
 j->reply[j->size]=0;close(j->pipe);j->pid=0;return done>0&&WIFEXITED(status)&&WEXITSTATUS(status)==0?1:-1;
}
static void cancel_job(struct job *j){if(j->pid){kill(j->pid,SIGTERM);waitpid(j->pid,0,0);close(j->pipe);j->pid=0;}}
static int line_mask(const char *s){if(!strcmp(s,"dsr"))return TIOCM_DSR;if(!strcmp(s,"cts"))return TIOCM_CTS;if(!strcmp(s,"dcd"))return TIOCM_CAR;if(!strcmp(s,"ri"))return TIOCM_RNG;return 0;}
static unsigned transitions(struct serial_icounter_struct *s,int mask){return mask==TIOCM_DSR?(unsigned)s->dsr:mask==TIOCM_CTS?(unsigned)s->cts:mask==TIOCM_CAR?(unsigned)s->dcd:(unsigned)s->rng;}
struct filter {int previous;uint64_t last;unsigned debounce;int rising;};
static int edge(struct filter *f,int level,uint64_t ms){int changed=level!=f->previous;f->previous=level;
 if(!changed||level!=f->rising||ms-f->last<f->debounce)return 0;f->last=ms;return 1;}
static int selftest(void){struct filter f={0,0,40,1};unsigned n=0;
 for(unsigned coin=0;coin<21;coin++){uint64_t t=100+coin*100;n+=edge(&f,1,t);n+=edge(&f,0,t+2);n+=edge(&f,1,t+3);n+=edge(&f,0,t+50);}
 if(n!=21||edge(&f,0,9999))return 1;
 f=(struct filter){1,0,20,0};if(!edge(&f,0,100)||edge(&f,0,101)||edge(&f,1,130)||!edge(&f,0,160))return 1;
 puts("PASS 21 continuous pulses, bounce rejection, idle transitions, both polarities");return 0;}
int main(int argc,char **argv){
 if(argc==2&&!strcmp(argv[1],"--selftest"))return selftest();
 if(argc==2&&!strcmp(argv[1],"--version")){puts("Blaze serial-lines 1");return 0;}
 if(argc!=11){fprintf(stderr,"serial-lines SLOT DEVICE INPUT EDGE ENABLE ACTIVE AUX DEBOUNCE GROUP SPOOL\n");return 2;}
 slot=argv[1];spool=argv[10];int mask=line_mask(argv[3]);int rising=!strcmp(argv[4],"rising");
 output_mask=!strcmp(argv[5],"rts")?TIOCM_RTS:!strcmp(argv[5],"dtr")?TIOCM_DTR:0;
 active_high=atoi(argv[6]);unsigned debounce=(unsigned)atoi(argv[8]),group=(unsigned)atoi(argv[9]);
 if(!mask||!output_mask||(!rising&&strcmp(argv[4],"falling"))||strlen(slot)>32||strspn(slot,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")!=strlen(slot)||!strlen(slot)||
  (strcmp(argv[6],"0")&&strcmp(argv[6],"1"))||debounce<5||debounce>500||group<50||group>2000||group<=debounce||
  (strcmp(argv[7],"keep")&&strcmp(argv[7],"0")&&strcmp(argv[7],"1")))return 2;
 umask(077);signal(SIGTERM,stop);signal(SIGINT,stop);signal(SIGPIPE,SIG_IGN);
 journal_fd=open(spool,O_RDONLY|O_DIRECTORY|O_NOFOLLOW);if(journal_fd<0){perror("journal directory");return 1;}
 int lock=openat(journal_fd,"capture.lock",O_CREAT|O_RDWR|O_CLOEXEC,0600);if(lock<0||flock(lock,LOCK_EX|LOCK_NB)<0)return 1;
 fd=open(argv[2],O_RDWR|O_NOCTTY|O_NONBLOCK|O_CLOEXEC);if(fd<0){perror("serial open");return 1;}
 if(ioctl(fd,TIOCEXCL)<0||set_enabled(0)<0){perror("modem controls unavailable");close(fd);return 1;}
 struct termios term;if(tcgetattr(fd,&term)<0)goto failed;cfmakeraw(&term);term.c_cflag|=CLOCAL|CREAD;term.c_cflag&=~CRTSCTS;
 if(active_high)term.c_cflag|=HUPCL;else term.c_cflag&=~HUPCL;
 if(tcsetattr(fd,TCSANOW,&term)<0)goto failed;
 if(strcmp(argv[7],"keep")){int aux=output_mask==TIOCM_RTS?TIOCM_DTR:TIOCM_RTS;if(ioctl(fd,atoi(argv[7])?TIOCMBIS:TIOCMBIC,&aux)<0)goto failed;}
 int bits;if(ioctl(fd,TIOCMGET,&bits)<0)goto failed;
 struct filter filter={!!(bits&mask),0,debounce,rising};struct serial_icounter_struct ic;
 int has_counter=ioctl(fd,TIOCGICOUNT,&ic)==0;unsigned previous=has_counter?transitions(&ic,mask):0;
 fprintf(stderr,"capture ready: %s, %s edge, %s, %s\n",argv[3],argv[4],argv[5],has_counter?"transition loss detection available":"level polling; verify pulse width on hardware");
 struct job polljob={0},coinjob={0};uint64_t nextpoll=0,nextcoin=0,nextscan=0,nextspace=0;char ready[80]="";int backlog=0;random_id(run);int recovery=1;
 while(!stopping){
  uint64_t ms=now_ms();int rc=completed(&polljob);
  if(rc){char target[33],extra;unsigned ttl;
   if(rc>0&&sscanf(polljob.reply,"%32s %u %c",target,&ttl,&extra)==2&&ttl<=1500&&(!strcmp(target,"-")||hex(target,32))){
    if(strcmp(target,active_target)){
     if(strcmp(active_target,"-")){if(!closing)closing=ms+2000;if(set_enabled(0)<0)break;}
     else if(!recovery&&hex(target,32)){strcpy(active_target,target);sequence=0;closing=0;lease=ms+ttl;filter.previous=!!(bits&mask);}
    }else if(!closing)lease=ms+ttl;
   }else{lease=0;if(set_enabled(0)<0)break;}
  }
  rc=completed(&coinjob);if(rc){ready[0]=0;nextscan=0;if(rc>0&&!strncmp(coinjob.reply,"OK\n",3)){if(unlinkat(journal_fd,coinjob.file,0)<0||fsync(journal_fd)<0)break;}else{fprintf(stderr,"receipt remains pending; acceptance inhibited\n");lease=0;recovery=1;nextcoin=ms+1000;}}
  if(ms>=nextscan){backlog=queued(ready,recovery);nextscan=ms+50;}if(backlog<0)break;if(recovery&&!backlog)recovery=0;
  if(!coinjob.pid&&ready[0]&&ms>=nextcoin){char t[33],id[17],p[8];if(receipt(ready,t,id,p)<0){fprintf(stderr,"invalid journal; manual reconciliation required\n");break;}
   strcpy(coinjob.file,ready);ready[0]=0;nextscan=0;if(launch(&coinjob,"coin",t,id,p)<0)break;}
  if(!polljob.pid&&ms>=nextpoll){char seq[16];snprintf(seq,sizeof seq,"%u",sequence);if(launch(&polljob,"poll",active_target,run,seq)<0)break;nextpoll=ms+300;}
  if(closing&&ms>=closing){if(seal()<0)break;strcpy(active_target,"-");closing=0;}
  struct statvfs space;if(ms>=nextspace){nextspace=ms+1000;if(fstatvfs(journal_fd,&space)<0||space.f_bavail*(uint64_t)space.f_frsize<196608){fprintf(stderr,"journal storage reserve reached\n");break;}}
  if(!closing&&strcmp(active_target,"-")&&ms>=lease)closing=ms+2000;
  int allow=!recovery&&!closing&&strcmp(active_target,"-")&&ms<lease;
  if(enabled!=allow&&set_enabled(allow)<0)break;
  if(ioctl(fd,TIOCMGET,&bits)<0){perror("serial disconnected");break;}
  if(has_counter){if(ioctl(fd,TIOCGICOUNT,&ic)<0)break;unsigned cur=transitions(&ic,mask),delta=cur-previous;previous=cur;
   if(delta>1){fprintf(stderr,"missed modem transitions; reconcile coin count\n");break;}}
  if(edge(&filter,!!(bits&mask),ms)&&(enabled||closing)){
   if(!count)random_id(nonce);count++;sequence++;last_pulse=ms;
   if(durable()<0){perror("durable pulse journal");break;}
   if(count==255&&seal()<0)break;
  }
  if(count&&ms-last_pulse>=group&&seal()<0)break;
  struct timespec delay={0,2000000};nanosleep(&delay,0);
 }
 set_enabled(0);
 if(!stopping){int f=openat(journal_fd,"fault",O_CREAT|O_TRUNC|O_WRONLY|O_NOFOLLOW,0600);if(f>=0){const char msg[]="Capture fault: verify connection, timing and journal; reconcile physical coins before reset.\n";write(f,msg,sizeof msg-1);fsync(f);close(f);fsync(journal_fd);}}
 cancel_job(&polljob);cancel_job(&coinjob);seal();ioctl(fd,TIOCNXCL);close(fd);close(journal_fd);close(lock);
 return stopping?0:1;
failed:perror("serial configuration");set_enabled(0);ioctl(fd,TIOCNXCL);close(fd);return 1;
}
