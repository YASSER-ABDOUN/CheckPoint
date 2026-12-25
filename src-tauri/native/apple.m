#import <AppKit/AppKit.h>
#import <ApplicationServices/ApplicationServices.h>
#import <Security/Security.h>
#include <stdint.h>

int cp_secret(const char *candidate,char *out){@autoreleasepool {
 NSDictionary *query=@{(__bridge id)kSecClass:(__bridge id)kSecClassGenericPassword,
 (__bridge id)kSecAttrService:@"app.checkpoint.local",(__bridge id)kSecAttrAccount:@"database",(__bridge id)kSecReturnData:@YES};
 CFTypeRef data=NULL;OSStatus s=SecItemCopyMatching((__bridge CFDictionaryRef)query,&data);
 if(s==errSecItemNotFound){
  NSMutableDictionary *add=query.mutableCopy;[add removeObjectForKey:(__bridge id)kSecReturnData];
  add[(__bridge id)kSecValueData]=[NSData dataWithBytes:candidate length:64];
  s=SecItemAdd((__bridge CFDictionaryRef)add,NULL);
  if(s!=errSecSuccess&&s!=errSecDuplicateItem)return 0;
  s=SecItemCopyMatching((__bridge CFDictionaryRef)query,&data);
 }
 if(s!=errSecSuccess)return 0;
 NSData *secret=CFBridgingRelease(data);
 if(secret.length!=64)return 0;memcpy(out,secret.bytes,64);out[64]=0;return 1;
}}
int cp_prompt(char *out){@autoreleasepool{
 NSAlert *a=[NSAlert new];a.messageText=@"Checkpoint · OpenAI API key";
 NSSecureTextField *f=[[NSSecureTextField alloc]initWithFrame:NSMakeRect(0,0,340,30)];
 a.accessoryView=f;[a addButtonWithTitle:@"Store API key"];[a addButtonWithTitle:@"Cancel"];
 if([a runModal]!=NSAlertFirstButtonReturn)return 0;
 return [f.stringValue getCString:out maxLength:513 encoding:NSUTF8StringEncoding];
}}
int cp_access(void){return AXIsProcessTrusted();}
typedef void (*Visit)(void*,const char*,const char*,uint64_t,int,int,int,int,int,int);
static NSArray *windowsFor(pid_t pid){
 if(!cp_access())return @[];
 AXUIElementRef app=AXUIElementCreateApplication(pid);CFTypeRef rows=NULL;
 AXUIElementSetMessagingTimeout(app,0.4);
 AXUIElementCopyAttributeValue(app,kAXWindowsAttribute,&rows);CFRelease(app);
 return rows?CFBridgingRelease(rows):@[];
}
void cp_list(void *ctx,Visit visit){@autoreleasepool {
 CGRect screen=CGDisplayBounds(CGMainDisplayID());
 for(NSRunningApplication *a in NSWorkspace.sharedWorkspace.runningApplications){
 if(a.activationPolicy!=NSApplicationActivationPolicyRegular||!a.bundleURL.isFileURL||!a.bundleIdentifier)continue;
 NSString *path=a.bundleURL.URLByResolvingSymlinksInPath.path;
 if(![[NSBundle bundleWithPath:path].bundleIdentifier isEqualToString:a.bundleIdentifier])continue;
 NSArray *rows=windowsFor(a.processIdentifier);
 for(NSUInteger n=0;n<MAX(1,rows.count);n++){
 CGPoint point={0};CGSize size={0};
 if(rows.count){AXUIElementRef w=(__bridge AXUIElementRef)rows[n];CFTypeRef pos=NULL,dim=NULL;
 if(AXUIElementCopyAttributeValue(w,kAXPositionAttribute,&pos)==kAXErrorSuccess){
 AXValueGetValue((AXValueRef)pos,kAXValueTypeCGPoint,&point);CFRelease(pos);}
 if(AXUIElementCopyAttributeValue(w,kAXSizeAttribute,&dim)==kAXErrorSuccess){
 AXValueGetValue((AXValueRef)dim,kAXValueTypeCGSize,&size);CFRelease(dim);}}
 visit(ctx,path.fileSystemRepresentation,(a.localizedName?:a.bundleIdentifier).UTF8String,((uint64_t)a.processIdentifier<<32)|n,point.x,point.y,size.width,size.height,screen.size.width,screen.size.height);
 }} }}
int cp_open(const char *path,int app){@autoreleasepool {
 NSURL *url=[NSURL fileURLWithPath:[NSString stringWithUTF8String:path]];
 if(app&&![NSBundle bundleWithURL:url].bundleIdentifier)return 0;
 return [NSWorkspace.sharedWorkspace openURL:url];
}}
int cp_focus(uint64_t handle,int x,int y,int w,int h){@autoreleasepool{
 pid_t pid=handle>>32;NSUInteger index=(uint32_t)handle;
 NSRunningApplication *a=[NSRunningApplication runningApplicationWithProcessIdentifier:pid];
 NSArray *rows=windowsFor(pid);
 if(![a activateWithOptions:0])return 0;
 if(!w||!h)return 1;if(index>=rows.count)return 0;
 AXUIElementRef win=(__bridge AXUIElementRef)rows[index];AXUIElementPerformAction(win,kAXRaiseAction);
 CGRect screen=CGDisplayBounds(CGMainDisplayID());
 CGSize size=CGSizeMake(MIN(w,screen.size.width),MIN(h,screen.size.height));
 CGPoint point=CGPointMake(MAX(0,MIN(x,screen.size.width-size.width)),MAX(0,MIN(y,screen.size.height-size.height)));
 AXValueRef pos=AXValueCreate(kAXValueTypeCGPoint,&point),dim=AXValueCreate(kAXValueTypeCGSize,&size);
 AXError p=AXUIElementSetAttributeValue(win,kAXPositionAttribute,pos);
 AXError d=AXUIElementSetAttributeValue(win,kAXSizeAttribute,dim);CFRelease(pos);CFRelease(dim);
 return p==kAXErrorSuccess&&d==kAXErrorSuccess;
}}
