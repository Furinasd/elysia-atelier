// Compile each endpoint with a distinct identifier and the same local signing
// certificate. The workshop owns a single socket in its mode-0700 directory.
// This helper has no file protocol, shell, URL handler, or network listener.
#import <Foundation/Foundation.h>
#import <Security/Security.h>
#include <sys/un.h>
#include <sys/stat.h>
#include <sys/socket.h>
#include <poll.h>
#include <signal.h>
#include <unistd.h>

#ifndef PETAL_LEAF
#error Local signing identity required
#endif

#define SIGNED_AS(name) CFSTR("identifier \"" name "\" and certificate leaf = H\"" PETAL_LEAF "\"")
#define PREFIX "io.github.furinasd.elysia-atelier."
#ifdef PETAL_CLIENT
#define EXPECTED_PARENT SIGNED_AS(PREFIX "dragon")
#define EXPECTED_PEER SIGNED_AS(PREFIX "petal-server")
#else
#define EXPECTED_PARENT CFSTR("anchor apple generic and certificate leaf[subject.OU] = \"2DC432GLL2\" and identifier \"node\"")
#define EXPECTED_PEER SIGNED_AS(PREFIX "petal-client")
#endif

static BOOL trusted(NSDictionary *attributes, CFStringRef rule) {
    SecCodeRef guest = NULL;
    SecRequirementRef requirement = NULL;
    BOOL ok = SecRequirementCreateWithString(rule, kSecCSDefaultFlags, &requirement) == errSecSuccess &&
        SecCodeCopyGuestWithAttributes(NULL, (__bridge CFDictionaryRef)attributes, kSecCSDefaultFlags, &guest) == errSecSuccess &&
        SecCodeCheckValidity(guest, kSecCSDefaultFlags, requirement) == errSecSuccess;
    if (guest) CFRelease(guest);
    if (requirement) CFRelease(requirement);
    return ok;
}

static BOOL peerOK(int fd) {
    @autoreleasepool {
        uid_t uid;
        gid_t gid;
        audit_token_t token;
        socklen_t n = sizeof(token);
        if (getpeereid(fd, &uid, &gid) || uid != geteuid() ||
            getsockopt(fd, SOL_LOCAL, LOCAL_PEERTOKEN, &token, &n) || n != sizeof(token)) return NO;
        NSData *data = [NSData dataWithBytes:&token length:n];
        return trusted(@{(__bridge NSString *)kSecGuestAttributeAudit:data}, EXPECTED_PEER);
    }
}

static int putBytes(int fd, const char *s, size_t n) {
    while (n) {
        ssize_t wrote = write(fd, s, n);
        if (wrote < 0 && errno == EINTR) continue;
        if (wrote <= 0) return -1;
        n -= wrote;
        s += wrote;
    }
    return 0;
}

// The only byte the pet can send is '?'. No renderer, command, identifier
// or free-form request can be passed to the workshop.
static int relay(int listener, int peer) {
    char buf[4096];
    for (;;) {
        struct pollfd items[] = {{STDIN_FILENO, POLLIN, 0},{listener, POLLIN, 0},{peer, POLLIN, 0}};
        if (poll(items, 3, -1) < 0) {
            if (errno == EINTR) continue;
            break;
        }
        if (items[0].revents) {
            ssize_t n = read(STDIN_FILENO, buf, sizeof buf);
            if (n<=0) break;
#ifdef PETAL_CLIENT
            if (n!=1 || buf[0]!='?') break;
#endif
            if (peer>=0 && putBytes(peer, buf, (size_t)n)) {
                close(peer);
                peer=-1;
                if (listener<0 || putBytes(STDOUT_FILENO, "-", 1)) break;
            }
        }
        if (peer>=0 && items[2].revents) {
            ssize_t n = read(peer, buf, sizeof buf);
#ifdef PETAL_CLIENT
            if (n<=0 || putBytes(STDOUT_FILENO, buf, (size_t)n)) break;
#else
            if (n==1 && buf[0]=='?') {
                if (putBytes(STDOUT_FILENO, "?", 1)) break;
            } else {
                close(peer);
                peer=-1;
                if (putBytes(STDOUT_FILENO, "-", 1)) break;
            }
#endif
        }
        if (listener>=0 && items[1].revents) {
            int next = accept(listener, NULL, NULL);
            if (next < 0) continue;
            if (peer>=0 || !peerOK(next)) { close(next); continue; }
            peer=next;
            struct timeval timeout = {1,0};
            setsockopt(peer, SOL_SOCKET, SO_SNDTIMEO, &timeout, sizeof timeout);
            if (putBytes(STDOUT_FILENO, "+", 1)) break;
        }
    }
    if (peer>=0) close(peer);
    return 0;
}

int main(void) {
    @autoreleasepool {
        signal(SIGPIPE, SIG_IGN);
        umask(0077);
        struct stat dir, st;
        if (lstat(".", &dir) || !S_ISDIR(dir.st_mode) || dir.st_uid!=geteuid() || (dir.st_mode & 0077)) return 71;
        pid_t parent=getppid();
        if (parent<2 || !trusted(@{(__bridge NSString *)kSecGuestAttributePid:@(parent)},EXPECTED_PARENT) || parent!=getppid()) return 72;
        struct sockaddr_un addr={.sun_family=AF_UNIX, .sun_len=sizeof(addr), .sun_path="petal-v1.sock"};
        int fd=socket(AF_UNIX, SOCK_STREAM, 0);
        if (fd<0) return 73;
#ifdef PETAL_CLIENT
        if (lstat(addr.sun_path,&st) || !S_ISSOCK(st.st_mode) || st.st_uid!=geteuid() ||
            connect(fd,(struct sockaddr *)&addr,sizeof(addr))) return 74;
        if (!peerOK(fd)) return 75;
        return relay(-1,fd);
#else
        if (!lstat(addr.sun_path,&st)) {
            if (!S_ISSOCK(st.st_mode) || st.st_uid!=geteuid() || unlink(addr.sun_path)) return 74;
        } else if (errno!=ENOENT) return 74;
        if (bind(fd,(struct sockaddr *)&addr,sizeof(addr)) || listen(fd,2)) return 75;
        struct stat created;
        if (lstat(addr.sun_path,&created)) return 76;
        int status=relay(fd,-1);
        close(fd);
        if (!lstat(addr.sun_path,&st) && st.st_ino==created.st_ino && st.st_dev==created.st_dev) unlink(addr.sun_path);
        return status;
#endif
    }
}
