#include <gtk/gtk.h>
#include <gio/gdesktopappinfo.h>
#include <libsecret/secret.h>
#include <X11/Xlib.h>
#include <X11/Xatom.h>
#include <stdint.h>
#include <string.h>
#include <unistd.h>
#include <stdio.h>
#include <stdlib.h>

static const SecretSchema schema={ "app.checkpoint.local",SECRET_SCHEMA_NONE,
 {{"slot",SECRET_SCHEMA_ATTRIBUTE_STRING},{NULL,0}}};
int cp_secret(const char *candidate,char *out){
 GError *err=NULL;
 gchar *pw=secret_password_lookup_sync(&schema,NULL,&err,"slot","database",NULL);
 if(err){g_error_free(err);return 0;}
 if(!pw){
  if(!secret_password_store_sync(&schema,SECRET_COLLECTION_DEFAULT,"Checkpoint local data",candidate,NULL,&err,"slot","database",NULL)){
    g_clear_error(&err);return 0;
  }
  pw=secret_password_lookup_sync(&schema,NULL,&err,"slot","database",NULL);
 }
 int ok=pw&&strlen(pw)==64;
 if(ok)memcpy(out,pw,65);
 if(pw){secret_password_free(pw);}
 g_clear_error(&err);return ok;
}
int cp_prompt(char *out){
 GtkWidget *dialog=gtk_dialog_new_with_buttons("Checkpoint · OpenAI",NULL,GTK_DIALOG_MODAL,"Cancel",GTK_RESPONSE_CANCEL,"Store API key",GTK_RESPONSE_OK,NULL);
 GtkWidget *entry=gtk_entry_new();gtk_entry_set_visibility(GTK_ENTRY(entry),FALSE);
 gtk_container_add(GTK_CONTAINER(gtk_dialog_get_content_area(GTK_DIALOG(dialog))),entry);
 gtk_widget_show_all(dialog);int ok=gtk_dialog_run(GTK_DIALOG(dialog))==GTK_RESPONSE_OK;
 if(ok)g_strlcpy(out,gtk_entry_get_text(GTK_ENTRY(entry)),513);
 gtk_widget_destroy(dialog);return ok;
}
typedef void (*Visit)(void*,const char*,const char*,uint64_t,int,int,int,int,int,int);
static unsigned long *property(Display *d,Window w,const char *name,Atom type,unsigned long *n){
 int fmt;Atom actual;unsigned long left;unsigned char *buf=NULL;*n=0;
 if(XGetWindowProperty(d,w,XInternAtom(d,name,False),0,2048,False,type,&actual,&fmt,n,&left,&buf)!=Success||fmt!=32||actual!=type){
 if(buf){XFree(buf);}*n=0;return NULL;}
 return (unsigned long*)buf;
}
void cp_list(void *ctx,Visit visit){
 Display *d=XOpenDisplay(NULL);if(!d)return;
 Window root=DefaultRootWindow(d);unsigned long count=0;
 unsigned long *ids=property(d,root,"_NET_CLIENT_LIST",XA_WINDOW,&count);
 GList *apps=g_app_info_get_all();
 for(unsigned long i=0;i<count;i++){
  unsigned long n;unsigned long *pid=property(d,ids[i],"_NET_WM_PID",XA_CARDINAL,&n);
  if(!pid||n!=1){if(pid)XFree(pid);continue;}
  char link[128];snprintf(link,sizeof link,"/proc/%lu/exe",*pid);XFree(pid);
  gchar *exe=g_file_read_link(link,NULL);if(!exe)continue;
  for(GList *a=apps;a;a=a->next){
   GAppInfo *app=a->data;if(!G_IS_DESKTOP_APP_INFO(app)||!g_app_info_should_show(app))continue;
   const char *binary=g_app_info_get_executable(app);
   if(!binary)continue;
   gchar *found=g_find_program_in_path(binary);
   char *abs=found?realpath(found,NULL):NULL;g_free(found);
   int match=abs&&strcmp(abs,exe)==0;free(abs);if(!match)continue;
   const char *file=g_desktop_app_info_get_filename(G_DESKTOP_APP_INFO(app));if(!file)continue;
   XWindowAttributes info;int x,y;Window child;
   if(XGetWindowAttributes(d,ids[i],&info)&&!info.override_redirect&&info.map_state==IsViewable&&XTranslateCoordinates(d,ids[i],root,0,0,&x,&y,&child))
    visit(ctx,file,g_app_info_get_display_name(app),ids[i],x,y,info.width,info.height,DisplayWidth(d,DefaultScreen(d)),DisplayHeight(d,DefaultScreen(d)));
   break;
  }
  g_free(exe);
 }
 g_list_free_full(apps,g_object_unref);
 if(ids)XFree(ids);
 XCloseDisplay(d);
}
int cp_open(const char *path,int app){
 if(app){GDesktopAppInfo *entry=g_desktop_app_info_new_from_filename(path);if(!entry)return 0;
 int ok=g_app_info_launch(G_APP_INFO(entry),NULL,NULL,NULL);g_object_unref(entry);return ok;}
 gchar *uri=g_filename_to_uri(path,NULL,NULL);if(!uri)return 0;
 int ok=g_app_info_launch_default_for_uri(uri,NULL,NULL);g_free(uri);return ok;
}
int cp_focus(uint64_t handle,int x,int y,int w,int h){
 Display *d=XOpenDisplay(NULL);if(!d)return 0;
 Window root=DefaultRootWindow(d);XEvent e={0};e.xclient.type=ClientMessage;e.xclient.window=handle;e.xclient.format=32;
 e.xclient.message_type=XInternAtom(d,"_NET_ACTIVE_WINDOW",False);e.xclient.data.l[0]=2;
 long mask=SubstructureRedirectMask|SubstructureNotifyMask;
 int ok=XSendEvent(d,root,False,mask,&e);
 if(w>0&&h>0){
 int mw=DisplayWidth(d,DefaultScreen(d)),mh=DisplayHeight(d,DefaultScreen(d));
 w=MIN(w,mw);h=MIN(h,mh);e.xclient.message_type=XInternAtom(d,"_NET_MOVERESIZE_WINDOW",False);
 e.xclient.data.l[0]=(15<<8)|(2<<12);e.xclient.data.l[1]=CLAMP(x,0,mw-w);e.xclient.data.l[2]=CLAMP(y,0,mh-h);
 e.xclient.data.l[3]=w;e.xclient.data.l[4]=h;ok=ok&&XSendEvent(d,root,False,mask,&e);}
 XFlush(d);XCloseDisplay(d);return ok;
}
