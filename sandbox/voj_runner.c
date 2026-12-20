#define _GNU_SOURCE
#include <sys/resource.h>
#include <sys/wait.h>
#include <sys/prctl.h>
#include <sys/stat.h>
#include <sys/types.h>
#include <sys/syscall.h>
#include <linux/filter.h>
#include <linux/seccomp.h>
#include <linux/audit.h>
#if __has_include(<linux/landlock.h>)
#include <linux/landlock.h>
#endif
#include <stddef.h>
#include <fcntl.h>
#include <signal.h>
#include <grp.h>
#include <unistd.h>
#include <time.h>
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>

static long long nowms(void){struct timespec t;clock_gettime(CLOCK_MONOTONIC,&t);return (long long)t.tv_sec*1000+t.tv_nsec/1000000;}
static int limit(int r,rlim_t soft,rlim_t hard){struct rlimit l={soft,hard};return setrlimit(r,&l);}
#define DENY(n) BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,(n),0,1),BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ERRNO|(EPERM&SECCOMP_RET_DATA))
static int filter(void){
 struct sock_filter code[]={
 BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,arch)),
#if defined(__x86_64__)
 BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,AUDIT_ARCH_X86_64,1,0),
#elif defined(__aarch64__)
 BPF_JUMP(BPF_JMP|BPF_JEQ|BPF_K,AUDIT_ARCH_AARCH64,1,0),
#else
#error Unsupported architecture
#endif
 BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_KILL_PROCESS),
 BPF_STMT(BPF_LD|BPF_W|BPF_ABS,offsetof(struct seccomp_data,nr)),
#if defined(__x86_64__)
 BPF_JUMP(BPF_JMP|BPF_JGE|BPF_K,0x40000000,0,1),BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_KILL_PROCESS),
#endif
#ifdef __NR_fork
 DENY(__NR_fork),
#endif
#ifdef __NR_vfork
 DENY(__NR_vfork),
#endif
 DENY(__NR_clone),
#ifdef __NR_clone3
 DENY(__NR_clone3),
#endif
 DENY(__NR_socket),DENY(__NR_socketpair),DENY(__NR_ptrace),DENY(__NR_unshare),DENY(__NR_setns),
 DENY(__NR_mount),DENY(__NR_umount2),DENY(__NR_setsid),DENY(__NR_setpgid),DENY(__NR_kill),DENY(__NR_tkill),DENY(__NR_tgkill),
 BPF_STMT(BPF_RET|BPF_K,SECCOMP_RET_ALLOW)};
 struct sock_fprog p={(unsigned short)(sizeof(code)/sizeof(code[0])),code};
 return prctl(PR_SET_NO_NEW_PRIVS,1,0,0,0)||prctl(PR_SET_SECCOMP,SECCOMP_MODE_FILTER,&p);
}
// Landlock is defense in depth inside the MicroVM. Older kernels may not expose it.
// The program never has host credentials, is unprivileged, and has no network.
#if defined(__NR_landlock_create_ruleset) && defined(LANDLOCK_ACCESS_FS_EXECUTE)
static int landlock_allow(int rules,const char *path,uint64_t rights){
 int fd=open(path,O_PATH|O_CLOEXEC);if(fd<0)return errno==ENOENT?0:-1;
 struct stat st;if(fstat(fd,&st)){close(fd);return -1;}
 if(!S_ISDIR(st.st_mode))rights&=LANDLOCK_ACCESS_FS_EXECUTE|LANDLOCK_ACCESS_FS_WRITE_FILE|LANDLOCK_ACCESS_FS_READ_FILE
#ifdef LANDLOCK_ACCESS_FS_TRUNCATE
 |LANDLOCK_ACCESS_FS_TRUNCATE
#endif
 ;
 struct landlock_path_beneath_attr a={.allowed_access=rights,.parent_fd=fd};
 int rc=syscall(__NR_landlock_add_rule,rules,LANDLOCK_RULE_PATH_BENEATH,&a,0);close(fd);return rc;
}
static int restrict_fs(const char *exe, const char *script){
 int abi=syscall(__NR_landlock_create_ruleset,NULL,0,LANDLOCK_CREATE_RULESET_VERSION);
 if(abi<1)return (errno==ENOSYS||errno==EOPNOTSUPP||errno==EINVAL)?0:-1;
 uint64_t read=LANDLOCK_ACCESS_FS_EXECUTE|LANDLOCK_ACCESS_FS_READ_FILE|LANDLOCK_ACCESS_FS_READ_DIR;
 uint64_t write=LANDLOCK_ACCESS_FS_WRITE_FILE|LANDLOCK_ACCESS_FS_REMOVE_DIR|LANDLOCK_ACCESS_FS_REMOVE_FILE|LANDLOCK_ACCESS_FS_MAKE_DIR|LANDLOCK_ACCESS_FS_MAKE_REG|LANDLOCK_ACCESS_FS_MAKE_SYM|LANDLOCK_ACCESS_FS_MAKE_FIFO|LANDLOCK_ACCESS_FS_MAKE_SOCK|LANDLOCK_ACCESS_FS_MAKE_CHAR|LANDLOCK_ACCESS_FS_MAKE_BLOCK;
#ifdef LANDLOCK_ACCESS_FS_REFER
 if(abi>=2)write|=LANDLOCK_ACCESS_FS_REFER;
#endif
#ifdef LANDLOCK_ACCESS_FS_TRUNCATE
 if(abi>=3)write|=LANDLOCK_ACCESS_FS_TRUNCATE;
#endif
 struct landlock_ruleset_attr ruleset={.handled_access_fs=read|write};
 int rules=syscall(__NR_landlock_create_ruleset,&ruleset,sizeof ruleset,0);if(rules<0)return -1;
 // Read interpreter, libraries and executable only. Write inside the per-test cwd.
 const char *dirs[]={"/usr","/lib","/lib64","/bin","/etc/ld.so.cache","/etc/localtime","/dev/null","/dev/urandom",exe,NULL};
 for(int i=0;dirs[i];i++)if(landlock_allow(rules,dirs[i],read)){close(rules);return -1;}
 if(script&&landlock_allow(rules,script,LANDLOCK_ACCESS_FS_READ_FILE)){close(rules);return -1;}
 if(landlock_allow(rules,".",read|write)){close(rules);return -1;}
 int rc=prctl(PR_SET_NO_NEW_PRIVS,1,0,0,0)||syscall(__NR_landlock_restrict_self,rules,0);close(rules);return rc;
}
#else
static int restrict_fs(const char *exe,const char *script){(void)exe;(void)script;return 0;}
#endif
static int safe_open(const char *name,int flags,mode_t m){return open(name,flags|O_NOFOLLOW|O_CLOEXEC,m);}
static int copy_output(const char *from,int to,long long cap){
 int f=safe_open(from,O_RDONLY|O_NONBLOCK,0);if(f<0)return -1;
 struct stat st;if(fstat(f,&st)||!S_ISREG(st.st_mode)){close(f);return -1;}
 if(st.st_size>cap){close(f);return 1;}
 if(ftruncate(to,0)||lseek(to,0,SEEK_SET)<0){close(f);return -1;}
 char buf[8192];ssize_t n;long long total=0;
 while((n=read(f,buf,sizeof buf))>0){total+=n;if(total>cap){close(f);return 1;}ssize_t off=0;while(off<n){ssize_t w=write(to,buf+off,(size_t)(n-off));if(w<=0){close(f);return -1;}off+=w;}}
 close(f);return n<0?-1:0;
}
// invoked as root by the trusted SDK only; program itself runs as nobody.
// argv: cpu_ms memory_mb stack_mb output_kb cwd stdin stdout stderr output_name executable [args...]
int main(int argc,char **argv){
 if(argc<11)return 2;
 long long cpu=atoll(argv[1]),mem=atoll(argv[2])*1024,stack=atoll(argv[3])*1024*1024,cap=atoll(argv[4])*1024;
 if(cpu<=0||mem<=0||stack<=0||cap<=0)return 2;
 int in=safe_open(argv[6],O_RDONLY,0),out=safe_open(argv[7],O_CREAT|O_TRUNC|O_RDWR,0644),err=safe_open(argv[8],O_CREAT|O_TRUNC|O_RDWR,0644);
 if(in<0||out<0||err<0){perror("redirect");return 2;}
 // Separate per-test directory is writable by unprivileged user; all trusted captures are outside it.
 if(chdir(argv[5])){perror("chdir");return 2;}
 long long start=nowms();pid_t pid=fork();
 if(pid<0)return 2;
 if(pid==0){
  if(setpgid(0,0)||dup2(in,0)<0||dup2(out,1)<0||dup2(err,2)<0)_exit(125);
  close(in);close(out);close(err);
  if(limit(RLIMIT_CPU,(cpu+999)/1000,(cpu+999)/1000+1)||limit(RLIMIT_AS,mem*1024,mem*1024)||limit(RLIMIT_STACK,stack,stack)||limit(RLIMIT_FSIZE,cap,cap)||limit(RLIMIT_NPROC,1,1)||limit(RLIMIT_CORE,0,0)||limit(RLIMIT_NOFILE,32,32))_exit(125);
  if(geteuid()==0&&(setgroups(0,NULL)||setgid(65534)||setuid(65534)))_exit(125);
  if(restrict_fs(argv[10],argc>12?argv[12]:NULL)||filter())_exit(125);
  clearenv();setenv("PATH","/usr/bin:/bin",1);setenv("LANG","C.UTF-8",1);setenv("HOME","/nonexistent",1);setenv("PYTHONDONTWRITEBYTECODE","1",1);
  execv(argv[10],argv+10);_exit(126);
 }
 setpgid(pid,pid);close(in);
 clockid_t child_cpu;int cpu_clock_ok=clock_getcpuclockid(pid,&child_cpu)==0;
 int status=0,killed=0;struct rusage r;memset(&r,0,sizeof r);
 for(;;){pid_t w=wait4(pid,&status,WNOHANG,&r);if(w==pid)break;if(w<0&&errno!=EINTR)return 2;
  struct timespec used;int cpu_over=cpu_clock_ok&&clock_gettime(child_cpu,&used)==0&&((long long)used.tv_sec*1000000+used.tv_nsec/1000)>cpu*1000;
  if(cpu_over||nowms()-start>cpu*3){kill(-pid,SIGKILL);kill(pid,SIGKILL);while(wait4(pid,&status,0,&r)<0&&errno==EINTR){}killed=1;break;}
  struct timespec pause={0,2000000};nanosleep(&pause,NULL);
 }
 kill(-pid,SIGKILL);
 long long us=(long long)r.ru_utime.tv_sec*1000000+r.ru_utime.tv_usec+(long long)r.ru_stime.tv_sec*1000000+r.ru_stime.tv_usec;
 long long ms=(us+999)/1000;
 int sig=WIFSIGNALED(status)?WTERMSIG(status):0,exitcode=WIFEXITED(status)?WEXITSTATUS(status):-1;
 const char *hint="OK";struct stat st,es;fstat(out,&st);fstat(err,&es);
 if(killed||us>cpu*1000||sig==SIGXCPU)hint="TLE";
 else if(r.ru_maxrss>=mem)hint="MLE";
 else if(sig==SIGXFSZ||st.st_size>=cap||es.st_size>=cap)hint="OLE";
 else if(sig||exitcode!=0)hint=(exitcode==125||exitcode==126)?"IE":"RE";
 // A failed allocation under RLIMIT_AS may return NULL/throw rather than be killed.
 char msg[4096]={0};lseek(err,0,SEEK_SET);ssize_t got=read(err,msg,sizeof(msg)-1);if(got>0&&strcmp(hint,"RE")==0&&(strstr(msg,"MemoryError")||strstr(msg,"bad_alloc")||strstr(msg,"Cannot allocate memory")))hint="MLE";
 if(strcmp(hint,"OK")==0&&argv[9][0]){
  int c=copy_output(argv[9],out,cap);if(c==1)hint="OLE";else if(c<0)hint="RE";
 }
 close(out);close(err);
 printf("{\"exit_code\":%d,\"signal\":%d,\"cpu_ms\":%lld,\"wall_ms\":%lld,\"peak_kb\":%ld,\"verdict_hint\":\"%s\"}\n",exitcode,sig,ms,nowms()-start,r.ru_maxrss,hint);
 return 0;
}
