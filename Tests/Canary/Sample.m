// macOS process estimates restricted to the test runner and its own app children.
// This helper accepts no paths, arbitrary process queries, or quit operations.
#import <AppKit/AppKit.h>
#include <libproc.h>
#include <mach/mach_time.h>
#include <sys/sysctl.h>
#include <sys/resource.h>
#include <unistd.h>

// Read only the lock bit. A locked, sleeping or missing desktop is a
// blocked measurement; never attempt to wake, unlock or simulate focus.
static int screenStatus(void) {
    CFDictionaryRef session=CGSessionCopyCurrentDictionary();
    if(!session)return 79;
    BOOL locked=CFDictionaryGetValue(session,CFSTR("CGSSessionScreenIsLocked"))==kCFBooleanTrue;
    CFRelease(session);
    if(locked)return 77;
    CGDirectDisplayID screen=CGMainDisplayID();
    if(CGDisplayIsAsleep(screen)!=0)return 78;
    if(CGDisplayIsOnline(screen)!=1||CGDisplayIsActive(screen)!=1)return 79;
    return 0;
}

static pid_t owner, client, gpu;
static double nsPerTick;
static NSMutableDictionary<NSNumber *, NSNumber *> *serials;
static NSString *pathOf(pid_t pid) {
    char path[PROC_PIDPATHINFO_MAXSIZE];
    if (proc_pidpath(pid,path,sizeof path)<=0) return nil;
    return [NSString stringWithUTF8String:path];
}
static BOOL belongsTo(pid_t pid, pid_t parent) {
    struct proc_bsdinfo info;
    return proc_pidinfo(pid,PROC_PIDTBSDINFO,0,&info,sizeof info)==sizeof info &&
        info.pbi_ppid==parent && info.pbi_uid==geteuid();
}
static BOOL ownedWindow(void) {
    return owner==getppid() && client>1 && belongsTo(client,owner) &&
        [pathOf(client) isEqualToString:@"/Applications/ChatGPT.app/Contents/MacOS/ChatGPT"];
}
static void add(pid_t pid, NSString *role, NSMutableArray *out) {
    struct rusage_info_v6 ru;
    if (proc_pid_rusage(pid,RUSAGE_INFO_V6,(rusage_info_t *)&ru)) return;
    NSNumber *idKey=@(ru.ri_proc_start_abstime);
    NSNumber *serial=serials[idKey];
    if (!serial)serial=serials[idKey]=@(serials.count+1);
    [out addObject:@{
        @"n":serial, @"role":role, @"cpu":@((ru.ri_user_time+ru.ri_system_time)*nsPerTick/1e9),
        @"energy":@(ru.ri_energy_nj/1e9), @"mem":@(ru.ri_phys_footprint/1048576.0),
        @"wake":@(ru.ri_interrupt_wkups)
    }];
}
static void scan(pid_t parent, int depth, NSMutableArray *out) {
    if(depth>4)return;
    pid_t children[128];
    int bytes=proc_listpids(PROC_PPID_ONLY,parent,children,sizeof children);
    if(bytes<=0)return;
    for(int i=0;i<bytes/(int)sizeof(pid_t)&&i<128;i++){
        pid_t pid=children[i];
        if(pid<=1||pid==getpid()||!belongsTo(pid,parent))continue;
        NSString *path=pathOf(pid);
        if(pid==client){
            add(pid,@"client",out);
            scan(pid,depth+1,out);
        }else if([path hasPrefix:@"/Applications/ChatGPT.app/Contents/"]){
            NSString *name=path.lastPathComponent;
            NSString *role=[name containsString:@"Renderer"]?@"renderer":
                pid==gpu?@"gpu":
                [name isEqualToString:@"codex"]?@"server":@"utility";
            add(pid,role,out);
            scan(pid,depth+1,out);
        }else if(parent==owner && [path.lastPathComponent isEqualToString:@"PetalLink"]){
            add(pid,@"petal",out);
        }
    }
}
static NSDictionary *sample(void){
    NSMutableArray *procs=[NSMutableArray array];
    add(owner,@"runner",procs);
    scan(owner,0,procs);
    int pressure=0;
    size_t size=sizeof pressure;
    if(sysctlbyname("kern.memorystatus_vm_pressure_level",&pressure,&size,NULL,0)) pressure=-1;
    double la[3]={0};
    getloadavg(la,3);
    return @{@"procs":procs,@"pressure":@(pressure),@"load":@(la[0]),@"temp":@(NSProcessInfo.processInfo.thermalState),
        @"blocked":@(screenStatus()),@"time":@(mach_continuous_time()*nsPerTick/1e9)};
}
static NSDictionary *screen(void){
    CGDirectDisplayID display=CGMainDisplayID();
    CGDisplayModeRef mode=CGDisplayCopyDisplayMode(display);
    NSDictionary *result=@{
       @"w":@(CGDisplayModeGetWidth(mode)),@"h":@(CGDisplayModeGetHeight(mode)),
       @"pxW":@(CGDisplayModeGetPixelWidth(mode)),@"pxH":@(CGDisplayModeGetPixelHeight(mode)),
       @"hz":@(CGDisplayModeGetRefreshRate(mode)),
       @"lowPower":@(NSProcessInfo.processInfo.lowPowerModeEnabled),@"nsPerTick":@(nsPerTick)
    };
    CGDisplayModeRelease(mode);
    return result;
}
int main(int argc, char *argv[]){
    @autoreleasepool {
        if(argc==1)return screenStatus();
        if(argc!=3)return 64;
        owner=getppid();
        client=atoi(argv[1]);
        gpu=atoi(argv[2]);
        if(!ownedWindow()||gpu<=1||!belongsTo(gpu,client))return 65;
        mach_timebase_info_data_t t;
        mach_timebase_info(&t);
        nsPerTick=(double)t.numer/t.denom;
        serials=[NSMutableDictionary dictionary];
        char command[32];
        while(fgets(command,sizeof command,stdin)){
            @autoreleasepool {
                if(!ownedWindow())return 66;
                NSDictionary *out=nil;
                int blocked=screenStatus();
                if(blocked) out=@{@"blocked":@(blocked)};
                else if(!strcmp(command,"sample\n"))out=sample();
                else if(!strcmp(command,"screen\n"))out=screen();
                else if(!strcmp(command,"hide\n")||!strcmp(command,"show\n")){
                    NSRunningApplication *app=[NSRunningApplication runningApplicationWithProcessIdentifier:client];
                    BOOL hide=command[0]=='h';
                    BOOL changed=hide?[app hide]:[app unhide];
                    if(!hide)[app activateWithOptions:0];
                    out=@{@"changed":@(changed)};
                }else return 67;
                NSData *json=[NSJSONSerialization dataWithJSONObject:out options:0 error:nil];
                if(!json)return 68;
                fwrite(json.bytes,1,json.length,stdout);
                fputc('\n',stdout);
                fflush(stdout);
            }
        }
    }
    return 0;
}
