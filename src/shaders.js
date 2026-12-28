import { CTRL } from './face.js';
const N = CTRL.length;

// destaque (>0) ou ocultação (-1) por peça, 4 por vetor: celulares só garantem 256 vetores por desenho
const HI = `uniform vec4 uHi[40];
float hiAt(int i){ return dot(uHi[i>>2],vec4(equal(ivec4(i&3),ivec4(0,1,2,3)))); }`;
// destaque só de uma região do dente: 1 coroa, 2 raiz, 3 polpa, 4 colo
const ZONE = `uniform int uZone;
float hiZone(){ float a=hiAt(vPart); if(uZone==0||(uKind!=1&&uKind!=5)) return a; if(uKind==5) return uZone==3?a:0.; return a*(uZone==1?smoothstep(.0,-.03,vF.y):uZone==2?smoothstep(.0,.03,vF.y):uZone==4?smoothstep(.09,.05,abs(vF.y)):0.); }`;
const PROJ = `
uniform vec3 uView; // meia largura, meia altura, focal (px)
vec4 proj(vec3 q){ float w=max((uView.z-q.z)/uView.z,.05); return vec4(q.x/uView.x,q.y/uView.y,-q.z/4000.*w,w); }`;
const WARP = `
uniform vec4 uC[${N}]; uniform vec3 uS[${N}]; uniform vec3 uE[${N}]; uniform vec3 uScale; uniform mat4 uJaw; uniform mat4 uModel; uniform float uBias; uniform int uKind;
void field(vec3 p,out vec3 s,out vec3 e){ s=vec3(0.);e=vec3(0.);float w=.12; for(int i=0;i<${N};i++){vec3 d=p-uC[i].xyz;float g=exp(-dot(d,d)*uC[i].w);w+=g;s+=g*uS[i];e+=g*uE[i];} s/=w;e/=w; }`;

export const headVert = `
in vec4 aP; in vec4 aN; in vec4 aM; in vec4 aF; in vec4 aI0; in vec4 aI1; in vec4 aI2; in vec4 aK0; in vec4 aK1; in vec4 aK2;
out vec3 vN; out vec3 vO; out float vAO; out vec4 vF; flat out int vPart; out float vFade;
${PROJ}${WARP}
void add(vec4 i,vec4 k,inout vec3 s,inout vec3 e){ ivec4 j=ivec4(i+.5); s+=uS[j.x]*k.x+uS[j.y]*k.y+uS[j.z]*k.z+uS[j.w]*k.w; e+=uE[j.x]*k.x+uE[j.y]*k.y+uE[j.z]*k.z+uE[j.w]*k.w; }
${HI}
void main(){
  vPart=int(aM.x*255.+.5); if(hiAt(vPart)<-.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 p=aP.xyz*20.; vec3 s=vec3(0.),e=vec3(0.); add(aI0,aK0,s,e); add(aI1,aK1,s,e); add(aI2,aK2,s,e);
  vec3 q=p*uScale, j=(uJaw*vec4(q,1.)).xyz;
  q=mix(q,j,aP.w)+s+e*aN.w;
  vec3 n=normalize(aN.xyz/uScale); n=normalize(mix(n,mat3(uJaw)*n,aP.w));
  vN=normalize(mat3(uModel)*n); vO=p; vAO=aM.y; vF=vec4(aF.xyz*20.,aF.w); vPart=int(aM.x*255.+.5); vFade=aM.z;
  gl_Position=proj((uModel*vec4(q,1.)).xyz); gl_Position.z-=uBias*aN.w*gl_Position.w; // músculos da face sempre por cima dos ossos
  if(uKind==1) gl_Position.z+=uBias*(aP.w>.5?smoothstep(.40,.48,aM.z):.7*smoothstep(.5,.65,aM.z))*gl_Position.w; // raízes sempre atrás do osso
}`;
export const handVert = `
in vec4 aP; in vec4 aN; in vec4 aM; in vec4 aF; in vec4 aX; in vec4 aW;
out vec3 vN; out vec3 vO; out float vAO; out vec4 vF; flat out int vPart; out float vFade;
uniform mat4 uB[27]; ${HI}
${PROJ}
void main(){
  vPart=int(aM.x*255.+.5); if(hiAt(vPart)<-.5){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec3 p=aP.xyz*200.; mat4 m=uB[int(aX.x+.5)]*aW.x;
  if(aW.y>0.) m+=uB[int(aX.y+.5)]*aW.y+uB[int(aX.z+.5)]*aW.z+uB[int(aX.w+.5)]*aW.w;
  vN=normalize(mat3(m)*aN.xyz); vO=p*.1; vAO=aM.y; vF=vec4(aF.xyz*20.,aF.w); vPart=int(aM.x*255.+.5); vFade=1.;
  gl_Position=proj((m*vec4(p,1.)).xyz);
}`;
export const eyeVert = `
uniform vec3 uCenter; uniform float uR; uniform vec3 uGaze; out vec3 vN; out vec3 vL;
${PROJ}${WARP}
void main(){
  vec3 s,e; field(uCenter,s,e); vec3 f=normalize(uGaze), r=normalize(cross(vec3(0.,1.,0.),f)), u=cross(f,r); mat3 G=mat3(r,u,f);
  vec3 l=position; float k=smoothstep(.86,.97,l.z); l*=1.+k*.055; // córnea saliente
  vL=position; vec3 n=G*position; vN=normalize(mat3(uModel)*n);
  gl_Position=proj((uModel*vec4(uCenter*uScale+s+G*l*uR,1.)).xyz);
}`;

const NOISE = `
float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
#ifdef LITE
float fbm(vec3 p){return ns(p)*.62+ns(p*2.6+7.)*.38;}
#else
float fbm(vec3 p){return ns(p)*.5+ns(p*2.03+7.)*.27+ns(p*4.1+3.)*.15+ns(p*8.3)*.08;}
#endif`;

// corte das camadas: f é a altura com uma ondulação, para a borda ficar irregular
const CUT = `
#ifdef CUT
uniform vec2 uCut; uniform float uDir;
float edge(){ float f=vO.y*uDir+(ns(vO*1.3)-.5)*1.1+(ns(vO*4.5)-.5)*.4; if(f<uCut.x||f>uCut.y) discard; return min(f-uCut.x,uCut.y-f); }
#endif`;

// kind: 0 osso, 1 dente, 2 músculo, 3 cérebro, 4 pele, 5 polpa do dente
// dente: vF = largura, distância até o colo (coroa < 0 < raiz), espessura, sulcos (.5 = plano); vFade = altura (0 ponta, 1 fim da raiz)
export const xrayFrag = `
in vec3 vN; in vec3 vO; in float vAO; in vec4 vF; flat in int vPart; in float vFade;
uniform int uKind; uniform float uGain; ${HI} ${ZONE} uniform float uT; out vec4 o;
${NOISE}${CUT}
void main(){
#ifdef CUT
  edge();
#endif
  float f=1.-abs(normalize(vN).z), r; vec3 c; float a;
  if(uKind==0){ r=.05+.16*f+1.05*pow(f,3.2); c=mix(vec3(.72,.82,1.),vec3(1.,.97,.95),f); a=r*(.72+.5*ns(vO*5.)); }
  else if(uKind==1){ // esmalte claro e denso, raiz mais apagada, linha do colo e sulcos
    float cr=smoothstep(.02,-.02,vF.y), neck=exp(-vF.y*vF.y*900.), gr=smoothstep(.54,.75,vF.w);
    r=mix(.045+.13*f+.62*pow(f,2.6),.12+.22*f+.95*pow(f,2.4),cr); c=mix(vec3(1.,.86,.66),vec3(.84,.94,1.),cr); a=r*(1.+gr*1.1*cr)+neck*.16; }
  else if(uKind==5){ r=.05+.3*f+.5*pow(f,2.); c=mix(vec3(1.,.22,.2),vec3(1.,.5,.34),f); a=r; }
  else if(uKind==2){ float s=ns(vF.xyz*9.); r=.028+.05*f+.42*pow(f,3.5); c=mix(vec3(1.,.2,.2),vec3(1.,.42,.4),s); a=r*(.55+.8*s); }
  else if(uKind==3){ float s=ns(vO*1.8)*.6+ns(vO*5.)*.4; r=.045+.09*f+.2*pow(f,3.); c=mix(vec3(1.,.36,.42),vec3(1.,.66,.52),s); a=r*(.35+1.1*s)*(1.15-.6*vAO); }
  else { r=.012+.95*pow(f,4.5); c=mix(vec3(.12,.34,1.),vec3(.3,.62,1.),pow(f,8.)); a=r*vFade; }
  float hi=hiZone(); c=mix(c,vec3(1.,.8,.25),hi*.85); a*=1.+max(hi,0.)*5.;
  o=vec4(c*a*uGain,0.);
}`;

export const solidFrag = `
in vec3 vN; in vec3 vO; in float vAO; in vec4 vF; flat in int vPart; in float vFade;
uniform int uKind; uniform float uGain; ${HI} ${ZONE} uniform float uT; out vec4 o;
${NOISE}${CUT}
vec3 L(vec3 c){return c*c;}
void main(){
#ifdef CUT
  float rim=edge();
#endif
  vec3 n=normalize(vN); float back=n.z<0.?1.:0.; if(back>.5)n=-n;
  vec3 c; float sp,gl,bump=0.,wrap=.25,hard=uKind<3?1.:0.; // hard: luz mais marcada em ossos, dentes e músculos
  if(uKind==0){
    float s=fbm(vO*1.1), d=fbm(vO*6.), pit=smoothstep(.62,.8,ns(vO*15.));
    c=mix(vec3(.97,.92,.81),vec3(.80,.68,.50),smoothstep(.25,.85,s)); c=mix(c,vec3(.56,.40,.26),smoothstep(.5,.9,d)*.24); c*=1.-pit*.10;
    c*=.965+.07*h(vec3(float(vPart),3.,7.)); c=mix(vec3(.30,.15,.09),c,smoothstep(.08,.82,vAO)); sp=.16; gl=26.; bump=d*.4+pit*.08;
  } else if(uKind==1){
#ifdef LITE
    float s=ns(vO*3.), cr=smoothstep(.02,-.02,vF.y); c=mix(vec3(.80,.69,.50),mix(vec3(.90,.86,.76),vec3(.80,.70,.50),smoothstep(-.5,-.02,vF.y)),cr); c=mix(c,vec3(.66,.69,.71),smoothstep(.12,0.,vFade)*.6);
    c=mix(vec3(.34,.17,.11),c,smoothstep(.04,.62,vAO)); sp=mix(.14,.8,cr); gl=mix(22.,100.,cr); bump=s*.04;
#else
    float s=fbm(vO*3.), y=vF.y+(ns(vO*7.)-.5)*.018, cr=smoothstep(.012,-.012,y), tip=vFade, gr=smoothstep(.535,.72,vF.w), rd=smoothstep(.47,.3,vF.w);
    float st=ns(vec3(vF.x*13.,vF.y*1.6,vF.z*13.)), lobe=ns(vec3(vF.x*6.5,vF.y*.8,4.)), px1=length(fwidth(vF.xyz)), fine=smoothstep(.02,.006,px1);
    // coroa: colo amarelado, corpo claro, borda cinza-azulada translúcida com lóbulos, linhas finas de crescimento
    vec3 e=mix(vec3(.90,.85,.74),vec3(.80,.68,.47),smoothstep(-.50,-.02,vF.y)); e=mix(e,vec3(.93,.90,.84),st*.45);
    e=mix(e,vec3(.66,.69,.71),smoothstep(.12+.07*lobe,.0,tip)*.75); e=mix(e,vec3(.92,.91,.88),smoothstep(.022,.0,tip)*.6+rd*.25);
    e*=1.-.13*smoothstep(.62,.8,ns(vec3(vF.x*30.,vF.y*2.2,vF.z*30.)))*fine; e=mix(e*vec3(1.,.985,.95),vec3(.42,.27,.15),gr*.8);
    // raiz: cemento opaco, com estrias ao comprido
    float rs=ns(vec3(vF.x*22.,vF.y*2.5,vF.z*22.)), rp=fbm(vO*14.); vec3 k=mix(vec3(.86,.77,.59),vec3(.72,.60,.43),rs*.6+rp*.4); k=mix(k,vec3(.40,.25,.14),gr*.6);
    c=mix(k,e,cr); c*=1.-.18*exp(-y*y*2600.); c=mix(vec3(.34,.17,.11),c,smoothstep(.04,.62,vAO));
    sp=mix(.14,.85,cr); gl=mix(22.,130.,cr); bump=mix(rs*.35+rp*.2,s*.04+st*.05+sin(vF.y*150.)*.006*fine-gr*.12,cr);
#endif
  }
  else if(uKind==2){
    float s=ns(vF.xyz*8.)*.55+ns(vF.xyz*19.)*.45, t=smoothstep(.80,1.,abs(vF.w*2.-1.));
    c=mix(vec3(.42,.035,.04),vec3(.90,.28,.20),smoothstep(.12,.92,s)); c*=.86+.26*h(vec3(float(vPart>>1),5.,2.)); // cada músculo com seu tom
    c=mix(c,vec3(.96,.89,.78),t*.75); c=mix(vec3(.16,.01,.02),c,smoothstep(.06,.70,vAO)); sp=.30; gl=38.; bump=s*1.1;
  } else { float s=fbm(vO*2.5), v=smoothstep(.56,.62,ns(vO*3.1))*smoothstep(.70,.62,ns(vO*3.1)); c=mix(vec3(.90,.62,.58),vec3(.80,.46,.44),s); c=mix(c,vec3(.62,.16,.18),v*.18); c=mix(vec3(.42,.10,.11),c,smoothstep(.1,.8,vAO)); sp=.5; gl=48.; bump=s*.2; }
  vec3 dx=dFdx(vO),dy=dFdy(vO); float px=max(length(dx),length(dy)); float k=smoothstep(.12,.03,px);
  #ifdef LITE
  k*=.55;
#endif
  n=normalize(n-vec3(dFdx(bump),dFdy(bump),0.)*k*2.2);
  wrap=mix(wrap,.06,hard); float ao=mix(mix(.10,.035,hard),1.,pow(vAO,mix(1.25,1.7,hard))); ao*=1.-back*.72;
  vec3 l1=normalize(vec3(-.45,.65,.75)), l2=normalize(vec3(.8,.1,.45)), l3=normalize(vec3(0.,-.8,.4));
  float d1=max((dot(n,l1)+wrap)/(1.+wrap),0.), d2=max(dot(n,l2),0.), d3=max(dot(n,l3),0.);
  vec3 lit=vec3(1.,.95,.88)*d1*mix(1.05,1.2,hard)+vec3(.55,.68,1.)*d2*.34+vec3(1.,.6,.45)*d3*.12+mix(vec3(.16,.13,.12),vec3(.34,.38,.46),n.y*.5+.5)*mix(.75,.5,hard);
  float s1=pow(max(dot(n,normalize(l1+vec3(0.,0.,1.))),0.),gl), s2=pow(max(dot(n,normalize(l2+vec3(0.,0.,1.))),0.),gl);
  float fr=pow(1.-max(n.z,0.),4.);
  vec3 col=L(c)*lit*ao+(s1+s2*.4)*sp*ao*vec3(1.,.97,.93)+fr*.10*ao*vec3(.6,.75,1.);
  { float l=dot(col,vec3(.3,.59,.11)); col*=mix(1.,mix(.62,1.05,smoothstep(.02,.42,l)),hard); }
  col=mix(col,vec3(1.,.74,.1)*(.45+.75*max(col.r,max(col.g,col.b))),hiZone()*.85);
#ifdef CUT
  col=mix(col,vec3(1.,.86,.62),smoothstep(.16,0.,rim)*.55);
#endif
  col=col/(1.+col*.18)*1.12; o=vec4(sqrt(clamp(col,0.,1.)),1.)*uGain;
}`;
export const eyeFrag = `
in vec3 vN; in vec3 vL; uniform float uXray; uniform float uGain; uniform int uZone; uniform float uHiE; out vec4 o;
${NOISE}
void main(){
  vec3 n=normalize(vN); float r=length(vL.xy), front=step(0.,vL.z), a=atan(vL.y,vL.x);
  float iris=(1.-smoothstep(.475,.50,r))*front, pup=(1.-smoothstep(.17,.19,r))*front;
  float str=ns(vec3(cos(a)*9.,sin(a)*9.,r*5.))*.6+ns(vec3(cos(a)*22.,sin(a)*22.,r*3.))*.4;
  vec3 ic=mix(vec3(.20,.10,.04),vec3(.62,.38,.15),str)*mix(1.25,.45,smoothstep(.25,.5,r));
  vec3 w=vL*7.+2.5*vec3(ns(vL*4.),ns(vL*4.+9.),ns(vL*4.+5.)); float v=.5*smoothstep(.035,0.,abs(ns(w)-.5))*smoothstep(.55,1.,r+(1.-front));
  vec3 c=mix(vec3(.93,.90,.87),vec3(.78,.22,.18),v*.6+smoothstep(.75,1.1,r)*.25); c=mix(c,ic,iris); c*=1.-pup*.97;
  { float z=uZone==5?iris*(1.-pup):uZone==6?pup:uZone==7?1.-iris:0.; c=mix(c,vec3(1.,.80,.15),z*uHiE*.85); }
  float f=1.-abs(n.z);
  if(uXray>.5){ vec3 g=vec3(1.,.74,.42)*(.03+.12*f+.62*pow(f,3.)); g+=ic*iris*.55*step(0.,n.z)+vec3(1.,.8,.5)*.35*smoothstep(.03,0.,abs(r-.49))*front*step(0.,n.z); g*=1.-pup*.7; o=vec4(g*uGain,0.); return; }
  if(n.z<0.) discard;
  float d=max((dot(n,normalize(vec3(-.45,.65,.75)))+.4)/1.4,0.)*.8+.32; vec3 l=c*c*d*mix(1.,.35,pow(f,2.));
  l+=pow(max(dot(n,normalize(vec3(-.25,.36,1.))),0.),260.)*1.6+pow(max(dot(n,normalize(vec3(.4,.05,.9))),0.),120.)*.15;
  o=vec4(sqrt(clamp(l,0.,1.)),1.)*uGain;
}`;
// escurece o rosto filmado por trás da anatomia
export const maskFrag = `
in vec3 vN; in vec3 vO; in float vAO; in vec4 vF; flat in int vPart; in float vFade; uniform float uGain; uniform int uEar; out vec4 o;
${NOISE}${CUT}
void main(){ if(vPart==uEar) discard;
#ifdef CUT
  edge();
#endif
  float z=abs(normalize(vN).z); o=vec4(vec3(.045,.018,.022)*uGain*vFade,uGain*vFade*smoothstep(.0,.42,z)); }`;
export const bgVert = `out vec2 vUv; void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}`;
export const bgFrag = `in vec2 vUv; uniform sampler2D uV; uniform float uDim; out vec4 o; void main(){o=vec4(texture(uV,vec2(vUv.x,1.-vUv.y)).rgb*uDim,1.);}`;

// lente: cobre com o vídeo tudo o que está fora do círculo (xy centro e z raio, em px do quadro)
export const lensFrag = `in vec2 vUv; uniform sampler2D uV; uniform vec3 uLens; uniform vec2 uSize; out vec4 o; void main(){float a=smoothstep(uLens.z-1.,uLens.z+1.,distance(vUv*uSize,uLens.xy)); if(a<=0.) discard; o=vec4(texture(uV,vec2(vUv.x,1.-vUv.y)).rgb,a);}`;

// acumula o raio-X em alta faixa dinâmica e funde como luz (screen) com um brilho suave
export const compFrag = `in vec2 vUv; uniform sampler2D uX; uniform vec2 uTexel; uniform float uExpo; out vec4 o;
vec3 b(float l,float r){ vec2 t=uTexel*r; return (textureLod(uX,vUv+t*vec2(1.,.4),l).rgb+textureLod(uX,vUv+t*vec2(-.4,1.),l).rgb+textureLod(uX,vUv+t*vec2(-1.,-.4),l).rgb+textureLod(uX,vUv+t*vec2(.4,-1.),l).rgb)*.25; }
void main(){ vec3 x=texture(uX,vUv).rgb;
#ifdef LITE
  x+=textureLod(uX,vUv,4.).rgb*.2;
#else
  x=x+b(2.,4.)*.10+b(3.,9.)*.08+b(5.,30.)*.05;
#endif
  float m=max(x.r,max(x.g,x.b)); x*=uExpo; float k=1.-exp(-m*uExpo); vec3 h=m>1e-4?x/(m*uExpo):vec3(0.); h=mix(h,vec3(1.),smoothstep(.75,1.,k)*.55); o=vec4(h*k,1.); }`;
