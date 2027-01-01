/* TEST ONLY. Linked into an isolated VM executable, never delivered as driver.
 * Emulates a modem-status provider to exercise the actual capture event loop,
 * journal and asynchronous SQLite bridge without touching a physical tty. */
#define _GNU_SOURCE
#include <sys/ioctl.h>
#include <linux/serial.h>
#include <termios.h>
#include <stdarg.h>
#include <time.h>
#include <string.h>
#include <stdint.h>
#include <errno.h>
static int enabled,started;static uint64_t begin;static unsigned transitions;
static int prior=1;
static uint64_t ms(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return (uint64_t)t.tv_sec*1000+t.tv_nsec/1000000;}
int __wrap_tcgetattr(int fd,struct termios *t){(void)fd;memset(t,0,sizeof *t);return 0;}
int __wrap_tcsetattr(int fd,int action,const struct termios *t){(void)fd;(void)action;(void)t;return 0;}
int __wrap_ioctl(int fd,int request,...){
 (void)fd;if(request==TIOCEXCL||request==TIOCNXCL)return 0;
 va_list ap;va_start(ap,request);void *p=va_arg(ap,void*);va_end(ap);
 if(request==TIOCMBIS||request==TIOCMBIC){if(*(int*)p&TIOCM_RTS){enabled=request==TIOCMBIS;if(enabled&&!started){started=1;begin=ms();}}return 0;}
 if(request==TIOCMGET){uint64_t elapsed=started?ms()-begin:0;int level=1;
  if(enabled&&elapsed>=200&&elapsed<6500){unsigned x=(unsigned)(elapsed-200);if(x/300<21)level=x%300<120?0:1;}
  if(level!=prior){transitions++;prior=level;}*(int*)p=level?TIOCM_DSR:0;return 0;}
 if(request==TIOCGICOUNT){struct serial_icounter_struct *c=p;memset(c,0,sizeof *c);c->dsr=(int)transitions;return 0;}
 errno=ENOTTY;return -1;
}
