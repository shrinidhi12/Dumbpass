// Transit and walking planner sized for a microcontroller: data stays in flash, small working memory.
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
static const int32_t *H; static const uint8_t *D; static size_t ram,peak;
static void*al(size_t n){ram+=n;if(ram>peak)peak=ram;void*p=calloc(1,n);if(!p)exit(9);return p;}
#define SEC(i) ((const void*)(D+256+H[10+(i)]))
static const uint16_t*nodes,*shp,*tr,*rt,*ps,*st;static const uint32_t*seg,*so,*li,*lk,*go,*gr,*di,*dn,*ti,*ri,*po,*bo,*to,*tl;
static int V,N,GW,GH,nS,nP;
#define KX 0.8434f
#define KY 1.1105f
#define INF 0x7fffffff
typedef struct{int seg,a,b,d;}Snap;
static float dst(float x,float y){return sqrtf(x*x*KX*KX+y*y*KY*KY);}
static int pts(int s,int*x,int*y){int A=seg[3*s]&0x1ffff,B=seg[3*s+1]&0x1ffff,n=(seg[3*s+1]>>17)+2;x[0]=nodes[2*A];y[0]=nodes[2*A+1];const uint16_t*q=shp+so[s];for(int i=1;i<n-1;i++){x[i]=q[2*i-2];y[i]=q[2*i-1];}x[n-1]=nodes[2*B];y[n-1]=nodes[2*B+1];return n;}
static Snap snap(int x,int y){Snap o={-1,0,0,0};float bd=1e9;int C=H[6],ci=(x-H[4])/C,cj=(y-H[5])/C;static int px[600],py[600];
 for(int r=1;r<=3&&!(o.seg>=0&&bd<(r-1)*C*KX);r++)for(int i=ci-r;i<=ci+r;i++)for(int j=cj-r;j<=cj+r;j++){if(i<0||j<0||i>=GW||j>=GH)continue;if(r>1&&abs(i-ci)<r&&abs(j-cj)<r)continue;
  for(uint32_t e=go[i*GH+j];e<go[i*GH+j+1];e++){int s=gr[e];if(!(seg[3*s]>>21&1))continue;int n=pts(s,px,py);float run=0,bestrun=-1;
   for(int k=0;k<n-1;k++){float dx=(px[k+1]-px[k])*KX,dy=(py[k+1]-py[k])*KY,L2=dx*dx+dy*dy,t=L2>0?((x-px[k])*KX*dx+(y-py[k])*KY*dy)/L2:0;if(t<0)t=0;if(t>1)t=1;float d=dst(x-(px[k]+t*(px[k+1]-px[k])),y-(py[k]+t*(py[k+1]-py[k]))),L=sqrtf(L2);if(d<bd){bd=d;bestrun=run+t*L;}run+=L;}
   if(bestrun>=0){o.seg=s;o.a=(int)(bestrun*10);o.b=(int)((run-bestrun)*10);o.d=(int)(bd*10);}}}
 return o;}
// walking distances (decimetres) out to a limit; binary heap in working memory
#define HMAX 60000
static uint32_t*hk;static uint32_t*hv;static int hn;
static void push(uint32_t d,uint32_t n){if(hn>=HMAX)return;int i=hn++;while(i){int p=(i-1)>>1;if(hk[p]<=d)break;hk[i]=hk[p];hv[i]=hv[p];i=p;}hk[i]=d;hv[i]=n;}
static uint32_t pop(uint32_t*dd){uint32_t n=hv[0];*dd=hk[0];hn--;if(hn){uint32_t d=hk[hn],m=hv[hn];int i=0;for(;;){int c=2*i+1;if(c>=hn)break;if(c+1<hn&&hk[c+1]<hk[c])c++;if(hk[c]>=d)break;hk[i]=hk[c];hv[i]=hv[c];i=c;}hk[i]=d;hv[i]=m;}return n;}
static void flood(uint32_t*F,Snap s,uint32_t max){memset(F,255,V*4);hn=0;int A=seg[3*s.seg]&0x1ffff,B=seg[3*s.seg+1]&0x1ffff;F[A]=s.a+s.d;push(F[A],A);if((uint32_t)(s.b+s.d)<F[B]){F[B]=s.b+s.d;push(F[B],B);}
 while(hn){uint32_t d,u=pop(&d);if(d>F[u])continue;if(d>max)break;for(uint32_t e=li[u];e<li[u+1];e++){int g=lk[e];uint32_t a=seg[3*g]&0x1ffff,w=a==u?(seg[3*g+1]&0x1ffff):a,nd=d+(seg[3*g+2]>>16);if(nd<F[w]){F[w]=nd;push(nd,w);}}}}
static uint32_t reach(const uint32_t*F,Snap s,Snap t){if(s.seg==t.seg)return abs(s.a-t.a)+s.d+t.d;uint32_t a=F[seg[3*t.seg]&0x1ffff],b=F[seg[3*t.seg+1]&0x1ffff];a=a==0xffffffff?a:a+t.a;b=b==0xffffffff?b:b+t.b;if(b<a)a=b;return a==0xffffffff?a:a+t.d;}
#define WS(d) ((int)((d)/13))
static int legt(int p,int day,int off,int k,int t,int*bt){const uint32_t*Z=to+2*(day*nP+p),*L=tl+2*Z[0];int n=Z[1]-Z[0],lo=0,hi=n,fr=t-9000-off,best=-1;while(lo<hi){int m=(lo+hi)>>1;if((int)L[2*m]<fr)lo=m+1;else hi=m;}
 for(int i=lo;i<n;i++){int s=L[2*i]+off;if(s>*bt)break;int a=s+rt[ri[L[2*i+1]]+k];if(a>=t&&a<*bt){*bt=a;best=i;}}return best;}
static const int32_t*sxy;static int bsx(int s){return sxy[2*s];}static int bsy(int s){return sxy[2*s+1];}
int main(int c,char**v){int fd=open("city.bin",O_RDONLY);struct stat q;fstat(fd,&q);D=mmap(0,q.st_size,PROT_READ,MAP_PRIVATE,fd,0);H=(const int32_t*)D;V=H[0];N=H[1];GW=H[2];GH=H[3];nS=H[7];nP=H[8];
 sxy=SEC(12);nodes=SEC(0);seg=SEC(1);so=SEC(2);shp=SEC(3);li=SEC(4);lk=SEC(5);go=SEC(6);gr=SEC(7);di=SEC(14);dn=SEC(15);ti=SEC(16);tr=SEC(17);ri=SEC(18);rt=SEC(19);po=SEC(20);ps=SEC(21);bo=SEC(22);st=SEC(23);to=SEC(24);tl=SEC(25);
 uint32_t*F=al(V*4),*G=al(V*4);hk=al(HMAX*4);hv=al(HMAX*4);int*acc=al(nS*4),*egr=al(nS*4),*wa=al(nS*4),*we=al(nS*4),*best=al(nS*4),*tau=al(nS*4),*nt=al(nS*4),*nx=al(nS*4);uint8_t*mk=al(nS),*nm=al(nS);int16_t*qk=al(nP*2);int*aw=al(nS*4),*nw=al(nS*4),*xw=al(nS*4);
 int ax,ay,bx,by,t0,today,yday,lim=c>1?atoi(v[1]):1<<30;
 while(lim--&&scanf("%d %d %d %d %d %d %d",&ax,&ay,&bx,&by,&t0,&today,&yday)==7){
  Snap a=snap(ax,ay),b=snap(bx,by);if(a.seg<0||b.seg<0){printf("none\n");continue;}float crow=dst(ax-bx,ay-by),R=crow<1500?1500:crow>2600?2600:crow;float m=crow<4500?(R>crow*1.7f?R:crow*1.7f):R;flood(F,a,m*10);flood(G,b,R*10);
  int bc=INF,ba=0,br=-1;if(crow<4500){uint32_t w=reach(F,a,b);if(w!=0xffffffff){ba=t0+WS(w);bc=ba;br=0;}}
  for(int s=0;s<nS;s++){uint32_t x=0xffffffff,y=x;if(s<H[60]||dst(nodes[0]*0+bsx(s)-ax,bsy(s)-ay)<1500||dst(bsx(s)-bx,bsy(s)-by)<1500)for(uint32_t e=di[s];e<di[s+1];e++){Snap t={dn[4*e],dn[4*e+1],dn[4*e+2],dn[4*e+3]};uint32_t z=reach(F,a,t);if(z<x)x=z;z=reach(G,b,t);if(z<y)y=z;}acc[s]=x==0xffffffff?INF:WS(x);egr[s]=y==0xffffffff?INF:WS(y);wa[s]=x;we[s]=y;best[s]=tau[s]=acc[s]==INF?INF:t0+acc[s]+(s<H[60]?75:45);mk[s]=tau[s]!=INF;aw[s]=wa[s];}
  int limit=INF;for(int r=1;r<=4;r++){int any=0;memset(qk,255,nP*2);for(int s=0;s<nS;s++)if(mk[s])for(uint32_t e=bo[s];e<bo[s+1];e++){int p=st[2*e],k=st[2*e+1];if(qk[p]<0||qk[p]>k)qk[p]=k;any=1;}if(!any)break;
   for(int s=0;s<nS;s++){nt[s]=nx[s]=INF;nm[s]=0;}
   for(int p=0;p<nP;p++)if(qk[p]>=0){const uint32_t*T=0;int off=0,w=0,n=po[p+1]-po[p];const uint16_t*Q=ps+po[p];
     for(int k=qk[p];k<n;k++){int s=Q[k],arr=INF;if(T){arr=T[0]+off+rt[ri[T[1]]+k];if(arr<best[s]&&arr<limit){best[s]=nt[s]=arr;nw[s]=w;nm[s]=1;}}
      if(tau[s]<INF&&tau[s]<=arr){int bt=arr,i,j;i=legt(p,today,0,k,tau[s],&bt);j=legt(p,yday,-86400,k,tau[s],&bt);if(j>=0){T=tl+2*(to[2*(yday*nP+p)]+j);off=-86400;w=aw[s];}else if(i>=0){T=tl+2*(to[2*(today*nP+p)]+i);off=0;w=aw[s];}}}}
   memset(mk,0,nS);for(int s=0;s<nS;s++)if(nm[s]){if(egr[s]!=INF){int tot=nt[s]+(s<H[60]?60:10)+egr[s];if(tot<limit){limit=tot;int cost=tot+200*r+(int)((nw[s]+we[s])*.015f);if(cost<bc){bc=cost;ba=tot;br=r;}}}
     for(uint32_t e=ti[s];e<ti[s+1];e++){int z=tr[2*e],t=nt[s]+(z==s?60:tr[2*e+1]);if(t<nx[z]){nx[z]=t;xw[z]=nw[s];mk[z]=1;}}if(nt[s]+60<nx[s]){nx[s]=nt[s]+60;xw[s]=nw[s];mk[s]=1;}}
   int*z=tau;tau=nx;nx=z;z=aw;aw=xw;xw=z;}
  if(br<0)printf("none\n");else printf("%d %d\n",ba,br);}
 fprintf(stderr,"working memory %.2f MB\n",peak/1048576.);}
