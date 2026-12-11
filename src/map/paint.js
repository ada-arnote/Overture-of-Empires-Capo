// SPDX-License-Identifier: AGPL-3.0-or-later
// The painter: WebGL2 by hand. One full-screen triangle; the shader undoes the camera and walks down to the first cell top.
// It writes the depth of what it found, so that the mesh layer's real shapes are hidden by raised cells, and it takes their shadows.
import { DEPTH, SHADE, withParts } from "./mesh.js";
import { noise } from "./hexes.js";
import { feltOf } from "./table.js";
const VS = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uId,uHt,uTab,uShore,uEdge; uniform float uWater; uniform vec2 uSize,uView,uMid,uC,uYaw,uTilt,uLight; uniform float uS,uQ,uDpr,uMost,uUnit,uRelief,uTime,uPat,uCell,uBev,uSlab,uTable,uTall,uK,uShade; uniform vec3 uSun,uRule,uMark; uniform vec4 uWin,uSurf,uWash,uRim,uCont,uMore,uSea,uGrade; uniform vec2 uWoodK; uniform vec3 uTone;${SHADE}
#ifdef MARCH
uniform float uSunK;
#endif
float dep(vec2 p,float z){ vec2 d=(p-uC)*uS; float D=(d.x*uYaw.y+d.y*uYaw.x)*uTilt.y+z*uTilt.x; return .5-.5*uK*D/(1.-uQ*D); }
uniform vec3 uInk,uPale,uWall,uGlow,uLand; out vec4 o;
uniform float uOwnRim; uniform vec3 uSeat[16];
uniform float uRimOne,uHillMark,uSmooth; // p90 (Rhapsody of Realms, ruling 174): one rim where owners differ and none inside; hills as a pen mark, not a lump // reading hook (p10-reading): an owner shown as each tile's rim and sides, so the land itself still reads
vec3 seatOf(float aa){ return uSeat[min(((int(aa*255.+.5)-20)*154)%211,15)]; }
int raw(ivec2 t){ if(t.x<0||t.y<0||t.x>=int(uSize.x)||t.y>=int(uSize.y)) return 0; vec4 v=texelFetch(uId,t,0); return int(v.r*255.+.5)+256*int(v.g*255.+.5); }
int idAt(vec2 p){ return raw(ivec2(floor(p))); }
int idSoft(vec2 p){ vec2 q=p-.5,f=fract(q); ivec2 b=ivec2(floor(q)); int a=raw(b),c=raw(b+ivec2(1,0)),d=raw(b+ivec2(0,1)),e=raw(b+ivec2(1,1));
  if(a==c&&a==d&&a==e) return a; vec4 w=vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y); vec4 s;
  s.x=w.x+(c==a?w.y:0.)+(d==a?w.z:0.)+(e==a?w.w:0.); s.y=w.y+(a==c?w.x:0.)+(d==c?w.z:0.)+(e==c?w.w:0.); s.z=w.z+(a==d?w.x:0.)+(c==d?w.y:0.)+(e==d?w.w:0.); s.w=w.w+(a==e?w.x:0.)+(c==e?w.y:0.)+(d==e?w.z:0.);
  float m=max(max(s.x,s.y),max(s.z,s.w)); return m==s.x?a:m==s.y?c:m==s.z?d:e; }
vec4 tab(int id,int k){ return texelFetch(uTab,ivec2((id&63)*4+k,id>>6),0); } // 0: colour, owner. 1: top, glow, wetness, the land a province is in (1 for none). 2: kind of ground, a seed. 3: the cell's middle
float top(int id){ return id<=0?0.:tab(id,1).r*255./32.*uUnit; }
vec2 plane(vec2 uv,float Z){ float Y=(uv.y*(1.-uQ*Z*uTilt.x)+Z*uTilt.y)/max(.02,uTilt.x+uQ*uv.y*uTilt.y), X=uv.x*(1.-uQ*(Y*uTilt.y+Z*uTilt.x));
  return uC+vec2(X*uYaw.x+Y*uYaw.y,-X*uYaw.y+Y*uYaw.x)/uS; }
float ht(vec2 p){ return texture(uHt,p/uSize).r*255.; }
float edgeD(vec2 p){ return texture(uEdge,p/uSize).r*255./255.*uCell*.5; } // p148: map pixels to the nearest cell edge, from a picture made once (edgeField), so a line can be soft
float grain(vec2 p){ p=floor(p); return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
float nz(vec2 p){ vec2 f=fract(p); f=f*f*(3.-2.*f); return mix(mix(grain(p),grain(p+vec2(1.,0.)),f.x),mix(grain(p+vec2(0.,1.)),grain(p+1.),f.x),f.y); }
#ifdef FINE
// High: heights read as a smooth cubic over four reads, with a fine grain close in (looks only)
float htC(vec2 p){ vec2 ts=vec2(textureSize(uHt,0)),u=p/uSize*ts-.5,i=floor(u),f=u-i,f2=f*f,f3=f2*f;
  vec2 w0=(1.-3.*f+3.*f2-f3)/6.,w1=(4.-6.*f2+3.*f3)/6.,w2=(1.+3.*f+3.*f2-3.*f3)/6.,w3=f3/6.,g0=w0+w1,g1=w2+w3,h0=(i-.5+w1/g0)/ts,h1=(i+1.5+w3/g1)/ts;
  return (g0.y*(g0.x*texture(uHt,h0).r+g1.x*texture(uHt,vec2(h1.x,h0.y)).r)+g1.y*(g0.x*texture(uHt,vec2(h0.x,h1.y)).r+g1.x*texture(uHt,h1).r))*255.; }
float htF(vec2 p,float foot){ return htC(p)+1.6*(nz(p*.42)-.5)*smoothstep(.9,.35,foot); }
// how far the ground round a point rises above it: a little shade in hollows and at the foot of hills
float occ(vec2 p){ float h=ht(p),s=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854+.39; vec2 d=vec2(cos(a),sin(a)); s+=max(0.,ht(p+d*5.)-h)/16.+max(0.,ht(p+d*13.)-h)/40.; } return clamp(s/8.,0.,1.); }
#endif
#ifdef MARCH
// High: what stands between a point and the lamp, walked toward it: raised cells (in the tilted looks) and the hills. Soft at the edges.
float rel(vec2 p){ return ht(p)*.092*uRelief*uSurf.y; }
float sunSh(vec2 p,float zb){ float l=length(uSun.xy); if(l<1e-3) return 0.; vec2 d=uSun.xy/l; float rise=uSun.z/l,z0=zb+rel(p),top0=uMost/uS+23.5*uRelief*uSurf.y,res=1.,s=1.5;
  for(int i=0;i<16;i++){ vec2 q=p+d*s; float hz=z0+s*rise; if(hz>top0) break; float o=(uMost>0.?top(idAt(q))/uS:0.)+rel(q); res=min(res,7.*(hz-o)/s); if(res<-.2) break; s*=1.3; }
  return 1.-smoothstep(0.,1.,clamp(res,0.,1.)); }
#endif
// a shine: g is the slope of the ground, n how tight the glint is. The eye sits where the camera does.
float shine(vec2 g,float n){ vec3 v=vec3(uTilt.y*uYaw.y,uTilt.y*uYaw.x,uTilt.x); return pow(max(dot(normalize(vec3(-g,1.)),normalize(normalize(vec3(uLight,1.3))+v)),0.),n); }
// What the land is, as a shape on the tile's top (looks only). 2 grain in rows, 3 a clay pit in steps, 4 sand in dunes, 5 salt pans, 6 bare rock, 7 low hills. q: the place on the tile, 1 at its rim.
float form(int k,vec2 p,vec2 q,float sd){
  if(k==2){ float a=sd*3.1416; return .5+.5*sin((q.x*cos(a)+q.y*sin(a))*31.); }
  if(k==3){ float t=min(length(q)*(1.+.3*nz(p*.07)),.92)*4.6; return (floor(t)+smoothstep(0.,.3,fract(t)))/4.2; }
  if(k==4){ float t=q.y*8.+sin(q.x*4.+sd*6.)*1.3+nz(p*.06)*2.5; return pow(.5+.5*sin(t),1.6); }
  if(k==5){ vec2 f=abs(fract(q*3.6+sd)-.5); return smoothstep(.37,.47,max(f.x,f.y)); }
  if(k==6) return 1.-abs(2.*nz(p*.13)-1.)+.5*nz(p*.31);
  if(k==7) return 1.3*nz(p*.12+sd)+.5*nz(p*.3);
  return 0.; }
// seat patterns, a second sign beside colour, the same as on the score bar: q is the ground in screen pixels, so lines keep their width at any zoom
float hatch(float u,float P){ return 1.-smoothstep(.6,1.1+.6/uDpr,abs(fract(u/P)-.5)*P); }
float pattern(vec2 q,int k){
  if(k==0) return hatch((q.x+q.y)*.7071,6.5);
  if(k==1){ vec2 g=mod(q+vec2(floor(q.y/6.)*3.,0.),6.)-3.; return 1.-smoothstep(1.2,1.9+.6/uDpr,length(g)); }
  if(k==2) return hatch(q.x,6.);
  if(k==3) return max(hatch((q.x+q.y)*.7071,8.),hatch((q.x-q.y)*.7071,8.));
  if(k==4) return hatch((q.x-q.y)*.7071,6.5);
  return hatch(q.y,5.5); }
// p126: the table (src/map/table.js): uFelt the cloth's box; uRail its edge's width, the corners' radius, its rise and the rule's inset
uniform vec4 uFelt,uRail; uniform vec3 uFeltLo,uFeltHi;
float tsd(vec2 p){ vec2 hs=(uFelt.zw-uFelt.xy)*.5,d=abs(p-(uFelt.xy+uFelt.zw)*.5)-hs+uRail.y; return length(max(d,0.))+min(max(d.x,d.y),0.)-uRail.y; } // from the felt's edge: below 0 on the felt
vec3 face(vec2 p,int id,float foot){
  vec4 a=tab(id,0),b=tab(id,1); vec3 c=mix(a.rgb,uWash.rgb,uWash.a*(a.a<.99?uMore.x:1.)); float e=2.; // a style may wash every colour toward its paper; an owner's less, so it still reads
#ifdef FINE
  vec2 g=vec2(htF(p+vec2(e,0.),foot)-htF(p-vec2(e,0.),foot),htF(p+vec2(0.,e),foot)-htF(p-vec2(0.,e),foot))/100.; // High: smooth relief, and a fine grain to it close in
#else
  vec2 g=vec2(ht(p+vec2(e,0.))-ht(p-vec2(e,0.)),ht(p+vec2(0.,e))-ht(p-vec2(0.,e)))/100.;
#endif
  if(uHillMark>0.&&int(tab(id,2).r*255.+.5)!=7) g*=.12; // p90: the plain lies calm (no groove at each cell's edge), so a hill's relief is what reads
  vec4 t2=tab(id,2),t3=tab(id,3); int kd=int(t2.r*255.+.5); vec2 q=(p-vec2(t3.r+t3.g*256.,t3.b+t3.a*256.)*15.9375)/uCell; float fm=0.;
  if(kd==1){ c=mix(c,uSea.rgb,uSea.a); c=mix(c,uCont.rgb,uMore.w*.22*max(hatch(p.x*uS,40.*uS),hatch(p.y*uS,40.*uS))); } // styles hook: the sea in a colour of the style's, and a sparse grid on it
  // p76 (desktop): the sea as one body of water. sd: how far the land is, from a picture made once (0 at the coast, 1 far out)
  if(kd==1&&uWater>0.){ float sd=texture(uShore,p/uSize).r,shelf=1.-smoothstep(0.,.85,sd);
    c=mix(c,dot(c,vec3(.3,.59,.11))*vec3(.62,.9,1.12),.35); c=mix(c*vec3(.66,.78,.88),mix(c,vec3(.52,.76,.8),.22),shelf); // water's own blue whatever the style's sea; deep away from the land, a paler shelf along the coast
    c*=1.+.07*(nz(p*vec2(.03,.05))-.5)+.04*(nz(p*.11+3.)-.5); // slow swells across the cells, so it reads as water, not tiles
    float rip=sin((sd*16.-.6*nz(p*.05))*6.2832); c*=1.+.045*rip*smoothstep(.04,.14,sd)*(1.-smoothstep(.3,.8,sd)); // p148: swell lines that follow the coast, fading out to sea
    c=mix(c,vec3(.93,.96,.94),.6*(1.-smoothstep(.012,.05+.04*nz(p*.22),sd))); } // a pale line of foam where it meets the land, broken up
  if(kd>1){ float sd=t2.g,rim=kd>5?1.:smoothstep(.93,.78,max(abs(q.x),abs(q.x)*.5+abs(q.y)*.866)/.866); fm=form(kd,p,q,sd);
    g+=vec2(form(kd,p+vec2(1.,0.),q+vec2(1.,0.)/uCell,sd)-fm,form(kd,p+vec2(0.,1.),q+vec2(0.,1.)/uCell,sd)-fm)*rim*(kd==3?.5:kd>5?.2:.16);
    c*=mix(1.,kd==2?.88+.16*fm:kd==3?.74+.3*fm:kd==5?1.03-.12*fm:.9+.15*fm,rim); // p148: calmer, the ground's pattern a shade less loud
    if(a.a<.99){ vec3 bio=kd==2?vec3(.86,.78,.38):kd==3?vec3(.72,.42,.3):kd==4?vec3(.9,.78,.5):kd==5?vec3(.92,.92,.86):kd==6?vec3(.52,.5,.5):vec3(.36,.5,.3); c=mix(c,bio*dot(c,vec3(.3,.59,.11))*1.5,.13*rim); } // p148: a biome tint under an owner's colour: wheat, clay, sand, salt, rock, hill-green, so the land still reads
    if(kd==5) c=mix(c,vec3(.96,.97,.95),.35*rim*(1.-fm)*grain(floor(q*3.6+sd)*7.)); }
  if(uHillMark>0.&&kd==7){ float cp=uCell*.476/(foot*uDpr),lw=1.1/cp,on=0.; vec2 qh=q/.476; // p90: a hill is two small carets in ink, the land's own colour kept; at the smallest only a shade. qh: 1 at a hex's rim (the cell picture's R is 2.1 hexes)
    for(int j=0;j<2;j++){ vec2 h=qh-(j==0?vec2(-.3,.16):vec2(.26,-.14)); float ax=abs(h.x); if(ax<.32) on=max(on,1.-smoothstep(lw*.5,lw*1.3,abs(h.y+.13-1.15*ax)/1.52)); }
    c*=.93; c=mix(c,uInk,uHillMark*.5*on*smoothstep(4.,8.,cp)); }
#ifdef FINE
  float k0=1.-dot(g,uLight)*2.3*uRelief*uSurf.y,k=.96+.4*tanh((k0-.96)/.4); c*=k*(1.-.3*occ(p)); // High: light that eases into its limits, and shade in the hollows
#else
  float k=clamp(1.-dot(g,uLight)*2.3*uRelief*uSurf.y,.56,1.36); c*=k;
#endif
  if(uMark.x>0.){ float sl=length(g); if(sl>.04){ vec2 dn=g/sl; c=mix(c,uInk,uMark.x*smoothstep(.05,.28,sl)*hatch(dot((p-uC)*uS,vec2(-dn.y,dn.x)),4.5)); } } // slopes as pen strokes down the hill c=mix(c,vec3(1.,.97,.9),.30*smoothstep(78.,118.,ht(p))*uRelief);
  if(uCont.a>0.){ float h=ht(p),w=max(length(g)*25.*foot*uDpr,.03),d=abs(fract(h/uMore.z+.5)-.5)*uMore.z,on=uCont.a*smoothstep(30.,33.,h)*smoothstep(.004,.03,length(g))*(a.a<.99?.3:1.); // lit lines along the heights, above the plain, faint over owned land
    c=mix(c,uCont.rgb,on*(1.-smoothstep(.3*w,1.1*w,d)))+uCont.rgb*on*(a.a<.99?0.:.16)*exp(-d/(3.*w)); } // and a soft glow beside them, made here (no glow pass)
  float zo=1.-smoothstep(9.,22.,uCell*uS); // p148: zoomed out, the board turns to a paper map: colour eased toward the page, a fibre to the paper, ink a little stronger
  if(zo>0.){ float l=dot(c,vec3(.3,.59,.11)); c=mix(c,mix(c,vec3(l),.25)*vec3(1.02,.98,.9),zo*.6); c*=1.+zo*.09*(nz(p*.9)-.5)+zo*.05*(nz(p*vec2(.07,.9))-.5); }
  c*=1.+.07*uSurf.x*(grain(p*1.5)-.5); // paper
  if(uMore.y>0.) c*=1.+uMore.y*(.06*sin(p.y*.55+nz(p*vec2(.018,.06))*14.)-.03*nz(p*vec2(.05,.5))); // wood grain
  float wet=b.b; c=mix(c,c*c*1.15,wet*.55); // fresh ink is deeper
  if(wet>0.) c+=vec3(.10)*wet*smoothstep(.0,1.,k-1.)*2.+min(uBev,1.)*uSurf.w*wet*.5*shine(g*2.5+vec2(nz(p*.35)-.5,nz(p*.35+7.)-.5)*.7,18.); // and it shines while it is wet
  if(uBev>0.){ // a tile is a moulded thing: its rim falls away and catches the light, and a taller neighbour shades its foot
    vec2 bv=vec2(0.); float ao=0.,sh=0.;
    for(int i=0;i<12;i++){ float t=float(i)*1.0471976+.3; vec2 d=vec2(cos(t),sin(t)); int n=idAt(p+d*(i<6?uBev:uBev*.5)); if(n==id) continue;
      float dh=(n<=0?0.:tab(n,1).r)-b.r; if(dh>.004) ao+=1.; else if(dh<-.004||(kd!=1&&(uSlab>0.||n<=0||abs(tab(n,0).a-a.a)>.002))) bv+=d; }
    if(kd==1){ for(int i=0;i<6;i++){ float t=float(i)*1.0471976; int n=idAt(p+vec2(cos(t),sin(t))*uCell*.42); if(n>0&&tab(n,1).r>b.r+.004) sh+=1.; }
      c=mix(c*.88,c*1.16+vec3(0.,.035,.03),min(1.,sh/3.+ao/6.)); if(ao>3.) c=mix(c,vec3(.9,.95,.94),.4); c+=.3*uSurf.w*shine(g*4.,50.); c=mix(c,uInk,uMark.y*hatch((p.y-uC.y)*uS*uTilt.x,7.)); } // water: deep away from land, pale and foaming at the shore, and the only gloss on the board
    else c*=1.-.045*ao;
    if(bv!=vec2(0.)){ float f=dot(normalize(bv),uLight)*min(1.,length(bv)/2.5)*(1.+wet); c*=1.+.3*uSurf.z*f; c+=max(f,0.)*.05*uSurf.z; } }
  bool owned=a.a<.99; int mk=int(t2.a*255.+.5),pp=int(t2.b*255.+.5); // p90: mk, a second mark a nation wears beside a neighbour of a like colour (1 to 6, a seat pattern); pp, the live pip
  if(owned&&(uRimOne>0.?mk>0:uPat>0.)){ vec2 d=(p-uC)*uS; int s=mk>0?mk-1:((int(a.a*255.+.5)-20)*154)%211; // 154 undoes the 37 the owner was stored with
    float l=dot(a.rgb,vec3(.2126,.7152,.0722)); c=mix(c,l>.45?uInk:uPale,pattern(vec2(d.x*uYaw.x-d.y*uYaw.y,(d.x*uYaw.y+d.y*uYaw.x)*uTilt.x),s%6)*(l>.45?.32:.27)); }
  bool edge=false;
  if(uRimOne>0.){ // p90 (Rhapsody of Realms): one darker rim of a nation's own colour where owners differ, drawn half on each side, so two
    // nations meet in one line; none between cells of one nation; a faint line between empty cells, and the coast as it was
    float px=foot*uDpr,hw=px*clamp(uCell*.476/px/12.,1.,2.); bool rim=false,dry=false;
    if(owned){ for(int i=0;i<6;i++){ float t=float(i)*1.0471976+.5236; int n=idSoft(p+vec2(cos(t),sin(t))*hw); if(n>0&&n!=id&&abs(tab(n,0).a-a.a)>.002) rim=true; }
      if(rim){ c*=.5; edge=true; } }
    else { float w=max(1.6,foot*1.1)*uMark.z; bool sw=false; for(int i=0;i<6;i++){ float t=float(i)*1.0471976; int n=idSoft(p+vec2(cos(t),sin(t))*w*1.3); if(n!=id){ edge=true; if(n<=0||int(tab(n,2).r*255.+.5)!=1) dry=true; else sw=true; } }
      if(kd==1&&uWater>0.&&!dry) edge=false;
      if(edge) c=mix(c,uInk,kd==1||sw?.16:.07); } }
  else {
  // borders: a firm line where the owner changes, a faint one between cells of one owner.
  // Owned land is ringed by an ink line and a paper line, whatever its colour: paper outside where it meets dark sea, else ink.
  float w=max(1.6,foot*1.1)*uMark.z,px=foot*uDpr,r2=owned?max(w*2.6,min(px*3.2,uCell*.2)):w*2.6; bool own=false,land=false,them=false,dark=false,dry=false;
  for(int i=0;i<6;i++){ float t=float(i)*1.0471976; int n=idSoft(p+vec2(cos(t),sin(t))*r2); if(n!=id){ edge=true; if(n<=0||int(tab(n,2).r*255.+.5)!=1) dry=true; float o2=tab(max(n,0),0).a; if(n<=0||abs(o2-a.a)>.002){ own=true; if(n>0&&o2<.99) them=true; if(n>0&&o2>.99&&dot(tab(n,0).rgb,vec3(.3,.6,.1))<.42) dark=true; } if(n>0){ float m=tab(n,1).a; if((m>.99)!=(b.a>.99)) own=true; else if(abs(m-b.a)>.002) land=true; } } }
  if(kd==1&&uWater>0.&&!dry) edge=false; // p76: no line between two cells of sea
  if(own){ bool near=false; float r1=owned?max(w*1.5,min(px*1.8,uCell*.11)):w*1.5; for(int i=0;i<6;i++){ float t=float(i)*1.0471976; int n=idSoft(p+vec2(cos(t),sin(t))*r1); if(n!=id) near=true; }
    // p148: the lines are soft, from the distance to the edge, not from six probes: one pixel of ramp at either side of each band
    float ed=edgeD(p),aa=max(foot*.9,.35),nr=1.-smoothstep(r1-aa,r1+aa,ed),wo=1.-smoothstep(r2-aa,r2+aa,ed);
    if(owned&&uSmooth>0.&&ed<r2*2.){ // p148: the outline rounded: how much of a ring round the point lies in another nation's land, so a hex's corner is a curve and the edge no staircase
      float rr=max(r2*.9,1.),sm=0.; for(int i=0;i<8;i++){ float t=float(i)*.7854+.39; int n=idSoft(p+vec2(cos(t),sin(t))*rr); if(n<=0||abs(tab(n,0).a-a.a)>.002) sm+=1.; }
      sm/=8.; nr=mix(nr,smoothstep(.2,.38,sm),uSmooth); wo=mix(wo,smoothstep(0.,.12,sm),uSmooth); }
    if(owned){ vec3 A=uInk*.5,B=mix(c,uPale,dark?.9:.6); c=mix(c,dark?mix(A,B,nr):mix(B,A,nr),wo); }
    // beside owned land only the owned side draws the edge, so the ink meets the ground as it is
    else if(!them){ float l=dot(a.rgb,vec3(.3,.6,.1)); vec3 line=l>.36?uInk:uPale; c=mix(c,mix(mix(line,a.rgb,.55),line,nr),mix(.15,.42,nr)*wo); } }
  else if(edge) c=uRim.a>0.?mix(c,uRim.rgb,uRim.a):mix(c,uInk,b.a<.99?.476:.16); // a style may draw the line between cells as wire or light
  if(land) c=mix(c,uLand,own?.6:.92);
  }
  if(owned&&uOwnRim>0.){ vec3 sc=mix(seatOf(a.a),uWash.rgb,uWash.a*.6); float hd=max(abs(q.x),abs(q.x)*.5+abs(q.y)*.866)/.866; c=mix(c,sc,.16); c=mix(c,sc*clamp(k,.9,1.12),smoothstep(.68,.74,hd)); } // reading hook (p10-reading)
  float gl=b.g; if(gl>0.){ float pulse=uTime<=0.?1.:.72+.28*cos(uTime*6.2832); c=mix(c,uGlow,gl*(edge?.95:.34*pulse)); }
  if(pp>0){ float cp=uCell*.476/(foot*uDpr); vec2 d=abs(q/.476-(cp>9.?vec2(.34,-.34):vec2(0.)))*cp; float hs=clamp(cp*.16,1.5,3.),bx=max(d.x,d.y); // p90: the live pip, a square in the cell's corner (pale: yours is taking it; dark: yours is being taken)
    if(bx<hs+1.) c=bx<hs?(pp==1?vec3(.98,.96,.9):vec3(.09,.08,.07)):(pp==1?uInk:uPale); }
  return c; }
void main(){
  vec2 uv=vec2(gl_FragCoord.x/uDpr,uView.y-gl_FragCoord.y/uDpr)-uMid;
  gl_FragDepth=1.;
  if(uTilt.x+uQ*uv.y*uTilt.y<.03){ o=vec4(0.); return; }
  vec2 p0=plane(uv,0.),p=p0; int id=0; float z=0.; bool wall=false;
  if(uMost>0.){ vec2 p1=plane(uv,uMost); int n=int(clamp(ceil(distance(p0,p1)*uS*1.6),2.,64.)); float tp=1.;
    for(int i=0;i<=n;i++){ float t=1.-float(i)/float(n); vec2 a=mix(p0,p1,t); int k=idAt(a); float h=top(k);
      if(h>0.&&h>=uMost*t-1e-3){ id=k; p=a; z=uMost*t; vec2 q=mix(p0,p1,h/uMost);
        if(i==0||idAt(q)==k){ p=q; z=h; } else { float lo=tp,hi=t; for(int j=0;j<5;j++){ float md=(lo+hi)*.5; vec2 b=mix(p0,p1,md); int kk=idAt(b); if(kk>0&&top(kk)>=uMost*md){ hi=md; id=kk; p=b; } else lo=md; } z=uMost*hi; wall=true; }
        break; }
      tp=t; } }
  else id=idSoft(p);
  float den=uTilt.x+uQ*uv.y*uTilt.y, foot=1./(uS*uDpr)/max(.35,den);
  if(id<=0){ // the table: a soft shadow under the board
    float s=0.; for(int i=0;i<10;i++){ float a=float(i)*.6283; s+=idAt(p0+vec2(cos(a),sin(a)*.8)*26.-vec2(7.,16.))>0?1.:0.; s+=idAt(p0+vec2(cos(a),sin(a)*.8)*12.-vec2(5.,10.))>0?1.:0.; }
    if(uTable<=0.){ o=vec4(0.,0.,0.,s/20.*.55); return; }
    // p126: a table, made here: a felt top the size of the board and a low wooden edge round it, lit from the lamp's side.
    // The edge stands up (walked down from its top, as the cells' sides are), but only where no cell is, so it never hides the board.
    vec2 pt=p0; float zt=0.; int part=0; // 0 the felt, 1 the edge's top, 2 its inner side, 3 its outer side, 4 the floor past it
    float s0=tsd(p0); vec2 pH=plane(uv,uRail.z*uS); float sH=tsd(pH);
    if(sH>=0.&&sH<=uRail.x){ part=1; pt=pH; zt=uRail.z; }
    else { for(int i=1;i<=6;i++){ float t=float(i)/6.; vec2 q=mix(pH,p0,t); float sq=tsd(q); if(sq>=0.&&sq<=uRail.x){ part=sH<0.?2:3; pt=q; zt=uRail.z*(1.-t); break; } }
      if(part==0&&s0>uRail.x) part=4; }
    vec2 fc=(uFelt.xy+uFelt.zw)*.5,fh=(uFelt.zw-uFelt.xy)*.5+uRail.x; float pool=1.1-.3*smoothstep(.2,1.05,length((pt-fc)/fh)); // a pool of light on the board
    vec3 c;
    if(part==0){ // the felt: a fine nap that fades out far away, slow cloudy patches, the rule, and shade under the edge's lip
      float fine=smoothstep(1.4,.3,foot),nap=.55*nz(p0*1.9)+.3*nz(p0*vec2(4.3,3.1)+5.)+.15*grain(p0*5.),cloud=.6*nz(p0*.05+11.)+.4*nz(p0*.017+3.);
      float k=.5+(.9*(nap-.5)*fine+.6*(cloud-.5))*(1.-uMore.w*.8); c=mix(uFeltLo,uFeltHi,clamp(k,0.,1.)); // a glass table keeps only the slow patches
      float fw=foot*uDpr*1.2,lw=max(uRail.x*.05,fw*.6); c=mix(c,uRule,(1.-smoothstep(lw,lw+fw,abs(s0+uRail.w)))*.75);
      c=mix(c,uRule,uMore.w*.16*max(hatch(p0.x*uS,48.*uS),hatch(p0.y*uS,48.*uS))); // a faint grid on a glass table
      c*=1.-.4*smoothstep(-uRail.x*.35,0.,s0); // the lip's shadow
      float s2=0.; for(int i=0;i<8;i++){ float a=float(i)*.7854+.39; s2+=idAt(p0+vec2(cos(a),sin(a))*4.5-uLight*3.)>0?1.:0.; }
      c*=(1.-s/20.*.5)*(1.-s2/8.*.3); } // the board's own shadow on the cloth, wide and soft, and close at its foot
    else if(part<4){ // the wooden edge: grain along its length, a rounded top that catches the lamp, the sides in shade
      vec2 r=pt-fc; bool up=abs(r.x)/fh.x>abs(r.y)/fh.y; float al=up?pt.y:pt.x,ac=up?pt.x:pt.y;
      float gr=pow(.5+.5*sin(ac*1.3+nz(vec2(al*.015,ac*.25))*9.),3.),fl=nz(vec2(al*.06,ac*1.6));
      c=mix(vec3(.44,.29,.18),vec3(.27,.16,.1),gr*.7+fl*.3); c=mix(c,uTone,uWoodK.y)*uWoodK.x*1.25;
      vec2 dn=normalize(vec2(tsd(pt+vec2(1.,0.))-tsd(pt-vec2(1.,0.)),tsd(pt+vec2(0.,1.))-tsd(pt-vec2(0.,1.)))+1e-5); // outward
      if(part==1){ float u=clamp(tsd(pt)/uRail.x,0.,1.); vec2 g=dn*(u<.3?(.3-u)/.3:u>.7?-(u-.7)/.3:0.)*.9; c*=clamp(1.-dot(g,uLight)*1.6,.55,1.4); c+=.12*shine(g,24.); }
      else c*=part==2?.62+.3*dot(-dn,uLight):.45+.25*dot(dn,uLight); }
    else c=uTone*.2*(.55+.45*smoothstep(0.,uRail.x*3.,s0-uRail.x)); // the floor past the table, in the table's shadow near it
    if(part<4) c*=pool;
    gl_FragDepth=dep(pt,zt*uS);
    o=vec4(c*uGrade.rgb*(1.-uShade*shd(pt,zt))*(1.-(1.+uGrade.w)*.6*dot(uv/uView,uv/uView)),1.); return; }
  vec3 c;
  if(wall){ vec4 a0=tab(id,0); vec3 b=uOwnRim>0.&&a0.a<.99?seatOf(a0.a):a0.rgb; /* reading hook (p10-reading): an owner's colour on the sides */ float l=.36+.30*clamp(z/max(top(id),.01),0.,1.); vec2 n=vec2(0.);
    if(uBev>0.){ for(int i=0;i<6;i++){ float t=float(i)*1.0471976+.5; vec2 d=vec2(cos(t),sin(t)); if(idAt(p+d*1.7)!=id) n+=d; } if(n!=vec2(0.)) l*=1.25+.55*dot(normalize(n),uLight); } // a side that faces the lamp is lighter
    c=mix(b*l,uWall,.45)*(.9+.12*grain(p)); if(tab(id,1).g>0.) c=mix(c,uGlow,.35); }
#ifdef MARCH
  else { c=face(p,id,foot); c*=1.-uSunK*sunSh(p,uMost>0.?top(id)/uS:0.); }
#else
  else { c=face(uMost>0.?p:p,id,foot); if(uMost>0.){ float h=top(id); for(int k=1;k<=5;k++){ float d=float(k)*3.; if(top(idAt(p+uLight*d))>h+.6*float(k)){ c*=.80; break; } } } }
#endif
  if(!wall) c*=1.-uShade*shd(p,z/uS);
  gl_FragDepth=dep(p,z);
  if(uTable>0.) c*=1.-(1.+uGrade.w)*dot(uv/uView,uv/uView);
  o=vec4(c*uGrade.rgb,1.); }`;

/**
 * p76: a cell picture's ids and heights with the thin gaps between two cells of sea filled with sea (the gap takes one of their
 * numbers), so the water reads as one body; land keeps its gaps. Makes copies; m is not changed.
 */
export function joinSea(m, cells, reach = 3) {
  const { w, h, hw, hh } = m, ids = m.ids.slice(), height = m.height.slice(), wet = (k) => { const id = m.ids[k]; return id > 0 && cells[id - 1]?.kind === 1 ? id : 0; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (m.ids[k]) continue;
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { // sea on both sides along one line, within a few pixels
      let a = 0, b = 0;
      for (let r = 1; r <= reach && !(a && b); r++) {
        const x1 = x + dx * r, y1 = y + dy * r, x2 = x - dx * r, y2 = y - dy * r;
        if (!a && x1 >= 0 && x1 < w && y1 >= 0 && y1 < h) a = wet(y1 * w + x1);
        if (!b && x2 >= 0 && x2 < w && y2 >= 0 && y2 < h) b = wet(y2 * w + x2);
      }
      if (a && b) { ids[k] = a; break; }
    }
  }
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    const k = y * 2 * w + x * 2;
    if (!m.ids[k] && ids[k]) height[y * hw + x] = Math.max(0, Math.min(255, 20 + 5 * noise((x * 2) / 12, (y * 2) / 5) + 2 * noise((x * 2) / 5 + 9, (y * 2) / 4))); // the sea's low swell, as hexes.js makes it
  }
  return { ids, height };
}
/**
 * p76: the distance from land of every point of a cell picture m ({ w, h, ids, R }), as bytes: 0 on land and at the coast, rising to
 * 255 at `reach` cell radii out to sea; the table (id 0) counts as far. cells[i].kind 1 is sea. A two-pass chamfer walk (3 and 4).
 */
export function shoreField(m, cells, reach = 1.8) {
  const { w, h, ids } = m, n = w * h, BIG = 1e9, d = new Float64Array(n);
  for (let k = 0; k < n; k++) { const id = ids[k]; d[k] = id > 0 && cells[id - 1]?.kind !== 1 ? 0 : BIG; }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x;
    if (!d[k]) continue;
    let v = d[k];
    if (x > 0) v = Math.min(v, d[k - 1] + 3);
    if (y > 0) { v = Math.min(v, d[k - w] + 3); if (x > 0) v = Math.min(v, d[k - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[k - w + 1] + 4); }
    d[k] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const k = y * w + x;
    if (!d[k]) continue;
    let v = d[k];
    if (x < w - 1) v = Math.min(v, d[k + 1] + 3);
    if (y < h - 1) { v = Math.min(v, d[k + w] + 3); if (x < w - 1) v = Math.min(v, d[k + w + 1] + 4); if (x > 0) v = Math.min(v, d[k + w - 1] + 4); }
    d[k] = v;
  }
  const out = new Uint8Array(n), far = Math.max(1, m.R * reach * 3);
  for (let k = 0; k < n; k++) out[k] = Math.min(255, Math.round((d[k] / far) * 255));
  return out;
}

/**
 * p148: for every point of a cell picture m ({ w, h, ids, R }), how far it is from the nearest edge between two cells (or a cell and
 * the table), as bytes: 0 on an edge, 255 half a cell radius away or more. A two-pass chamfer walk (3 and 4) from the edge pixels, made
 * once; the painter draws soft lines from it. Pure, so it is tested without a screen.
 */
export function edgeField(m) {
  const { w, h, ids } = m, n = w * h, BIG = 1e9, d = new Float32Array(n).fill(BIG);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x, id = ids[k];
    if (x < w - 1 && ids[k + 1] !== id) d[k] = d[k + 1] = 0;
    if (y < h - 1 && ids[k + w] !== id) d[k] = d[k + w] = 0;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = y * w + x; let v = d[k];
    if (x > 0) v = Math.min(v, d[k - 1] + 3);
    if (y > 0) { v = Math.min(v, d[k - w] + 3); if (x > 0) v = Math.min(v, d[k - w - 1] + 4); if (x < w - 1) v = Math.min(v, d[k - w + 1] + 4); }
    d[k] = v;
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const k = y * w + x; let v = d[k];
    if (x < w - 1) v = Math.min(v, d[k + 1] + 3);
    if (y < h - 1) { v = Math.min(v, d[k + w] + 3); if (x < w - 1) v = Math.min(v, d[k + w + 1] + 4); if (x > 0) v = Math.min(v, d[k + w - 1] + 4); }
    d[k] = v;
  }
  const out = new Uint8Array(n), far = Math.max(1, m.R * 0.5 * 3);
  for (let k = 0; k < n; k++) out[k] = Math.min(255, Math.round((d[k] / far) * 255));
  return out;
}

export class Painter {
  constructor(canvas) {
    this.canvas = canvas;
    const g = this.g = canvas.getContext("webgl2", { alpha: true, antialias: false, depth: true, stencil: false, premultipliedAlpha: false });
    if (!g) throw new Error("no WebGL2");
    this.made = new Map(); this.high = null; this.ms = null;
    this.use([]);
  }
  /** The program for a set of High's parts, made once. Standard is the empty set: the same shader as always. */
  use(parts) {
    const g = this.g, key = parts.join();
    if (!this.made.has(key)) {
      const shader = (type, text) => {
        const s = g.createShader(type);
        g.shaderSource(s, text);
        g.compileShader(s);
        if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s) || "shader");
        return s;
      };
      const P = g.createProgram();
      g.attachShader(P, shader(g.VERTEX_SHADER, VS));
      g.attachShader(P, shader(g.FRAGMENT_SHADER, withParts(FS, parts)));
      g.linkProgram(P);
      if (!g.getProgramParameter(P, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(P) || "program");
      const n = g.getProgramParameter(P, g.ACTIVE_UNIFORMS), u = {};
      for (let i = 0; i < n; i++) { const { name } = g.getActiveUniform(P, i); u[name] = g.getUniformLocation(P, name); }
      this.made.set(key, { P, u });
    }
    const { P, u } = this.made.get(key);
    g.useProgram(P);
    this.P = P; this.u = u;
  }
  /** High's level (src/map/tier.js LEVELS), or null for Standard. */
  tier(level) {
    this.high = level || null;
    this.use(level ? [...(level.fine ? ["FINE"] : []), ...(level.march ? ["MARCH"] : [])] : []);
    if (!level?.msaa) this.drop();
  }
  /** The many-sample picture High draws into, then resolves onto the canvas. */
  drop() { const g = this.g; if (!this.ms) return; g.deleteFramebuffer(this.ms.f); g.deleteRenderbuffer(this.ms.c); g.deleteRenderbuffer(this.ms.d); this.ms = null; }
  target(W, H) {
    const g = this.g, n = Math.min(this.high?.msaa || 0, g.getParameter(g.MAX_SAMPLES));
    if (!n) { g.bindFramebuffer(g.FRAMEBUFFER, null); return; }
    if (!this.ms || this.ms.W !== W || this.ms.H !== H || this.ms.n !== n) {
      this.drop();
      const f = g.createFramebuffer(), c = g.createRenderbuffer(), d = g.createRenderbuffer();
      g.bindRenderbuffer(g.RENDERBUFFER, c); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, g.RGBA8, W, H);
      g.bindRenderbuffer(g.RENDERBUFFER, d); g.renderbufferStorageMultisample(g.RENDERBUFFER, n, g.DEPTH_COMPONENT24, W, H);
      g.bindFramebuffer(g.FRAMEBUFFER, f);
      g.framebufferRenderbuffer(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.RENDERBUFFER, c); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, d);
      this.ms = { f, c, d, W, H, n };
    }
    g.bindFramebuffer(g.FRAMEBUFFER, this.ms.f);
  }
  /** After the pieces are drawn: the many samples onto the canvas, one colour a pixel. */
  resolve() {
    const g = this.g, ms = this.ms;
    if (!ms || !this.high?.msaa) return;
    g.bindFramebuffer(g.READ_FRAMEBUFFER, ms.f); g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null);
    g.blitFramebuffer(0, 0, ms.W, ms.H, 0, 0, ms.W, ms.H, g.COLOR_BUFFER_BIT, g.NEAREST);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
  }
  load(m) {
    const g = this.g;
    this.m = m;
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    (this.textures || []).forEach((t) => g.deleteTexture(t));
    const make = (unit, inner, w, h, format, data, filter) => {
      const t = g.createTexture();
      g.activeTexture(g.TEXTURE0 + unit);
      g.bindTexture(g.TEXTURE_2D, t);
      g.texImage2D(g.TEXTURE_2D, 0, inner, w, h, 0, format, g.UNSIGNED_BYTE, data);
      for (const [k, v] of [[g.TEXTURE_MIN_FILTER, filter], [g.TEXTURE_MAG_FILTER, filter], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
      return t;
    };
    this.rows = Math.ceil((m.n + 1) / 64);
    this.table = new Uint8Array(256 * this.rows * 4);
    this.textures = [make(0, g.RG8, m.w, m.h, g.RG, new Uint8Array(m.ids.buffer), g.NEAREST), make(1, g.R8, m.hw, m.hh, g.RED, m.height, g.LINEAR), make(2, g.RGBA8, 256, this.rows, g.RGBA, this.table, g.NEAREST)];
    this.textures.push(make(6, g.R8, m.w, m.h, g.RED, edgeField(m), g.LINEAR)); // p148: the distance to the nearest cell edge
  }
  /**
   * p76 (desktop): how far each point of the board is from land, in one picture made once (0 on the coast, 255 a little over two
   * cells out), for the sea drawn as water. Sea is a cell of kind 1; the table (no cell) is neither. A two-pass chamfer walk.
   */
  shore(cells) {
    const m = this.m, g = this.g, key = cells.map((c) => (c.kind === 1 ? 1 : 0)).join("");
    if (this.shoreKey === key) return;
    this.shoreKey = key;
    // the thin gaps between two cells of sea are sea too, in the cell picture and the height picture, so the water is one body
    const { ids, height } = joinSea(m, cells);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.textures[0]); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, m.w, m.h, g.RG, g.UNSIGNED_BYTE, new Uint8Array(ids.buffer));
    g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, this.textures[1]); g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, m.hw, m.hh, g.RED, g.UNSIGNED_BYTE, height);
    g.activeTexture(g.TEXTURE5);
    if (!this.shoreTex) { this.shoreTex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.shoreTex); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v); }
    else g.bindTexture(g.TEXTURE_2D, this.shoreTex);
    g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    g.texImage2D(g.TEXTURE_2D, 0, g.R8, m.w, m.h, 0, g.RED, g.UNSIGNED_BYTE, shoreField(m, cells));
  }
  /** Send the cells' colours and states. `cells[i]`: rgb 0 to 255, owner (-1 for none), top, glow and wet 0 to 1, kind of ground. */
  send(cells) {
    const T = this.table, g = this.g;
    cells.forEach((c, i) => {
      const id = i + 1, o = ((id >> 6) * 256 + (id & 63) * 4) * 4, [x, y] = this.m.mid[i].map((v) => Math.round(v * 16));
      T[o] = c.rgb[0]; T[o + 1] = c.rgb[1]; T[o + 2] = c.rgb[2]; T[o + 3] = c.owner < 0 ? 255 : 20 + ((c.owner * 37) % 211); // different for every owner, up to 211 of them
      T[o + 4] = Math.min(255, Math.round(c.top * 32)); T[o + 5] = c.glow * 255; T[o + 6] = c.wet * 255; T[o + 7] = c.land === undefined ? 255 : 40 + c.land * 30;
      T[o + 8] = c.kind || 0; T[o + 9] = (i * 89) % 251; T[o + 10] = c.pip || 0; T[o + 11] = c.mark || 0; T[o + 12] = x & 255; T[o + 13] = x >> 8; T[o + 14] = y & 255; T[o + 15] = y >> 8; // p90: 10 and 11, the live pip and a second mark
    });
    g.activeTexture(g.TEXTURE2);
    g.texSubImage2D(g.TEXTURE_2D, 0, 0, 0, 256, this.rows, g.RGBA, g.UNSIGNED_BYTE, T);
  }
  draw(cam, dpr, o) {
    const g = this.g, u = this.u, m = this.m, W = Math.round(cam.W * dpr), H = Math.round(cam.H * dpr), cv = this.canvas;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    if (this.high) this.target(W, H);
    g.viewport(0, 0, W, H);
    g.useProgram(this.P);
    g.enable(g.DEPTH_TEST); g.depthFunc(g.ALWAYS); // the ground fills the screen and writes every depth, so nothing needs clearing
    g.uniform1f(u.uK, DEPTH); g.uniform1f(u.uShade, o.lamp ? o.style.ground : 0); g.uniform1f(u.uShOn, 0);
    o.lamp?.(u);
    const f3 = (k, c) => g.uniform3f(u[k], c[0] / 255, c[1] / 255, c[2] / 255);
    const sf = o.style.surface; g.uniform4f(u.uSurf, sf.grain, sf.relief, sf.bevel, sf.gloss); g.uniform4f(u.uWash, sf.wash[0] / 255, sf.wash[1] / 255, sf.wash[2] / 255, sf.wash[3]); g.uniform3f(u.uMark, sf.hatch, sf.ruled, sf.edge);
    const f4 = (k, c, a = c[3]) => g.uniform4f(u[k], c[0] / 255, c[1] / 255, c[2] / 255, a), st = o.style.table; // styles hook: rim, contours, sea, the rest, the grade
    f4("uRim", sf.rim); f4("uCont", sf.contour); f4("uSea", sf.sea); g.uniform4f(u.uMore, sf.own, sf.wood, sf.spacing, st.grid); g.uniform4f(u.uGrade, ...o.style.grade); g.uniform3f(u.uTone, st.tone[0] / 255, st.tone[1] / 255, st.tone[2] / 255);
    g.uniform3f(u.uRule, st.rule[0] / 255, st.rule[1] / 255, st.rule[2] / 255); g.uniform2f(u.uWoodK, st.wood[0], st.wood[1]);
    if (o.table) { const T = o.table, f = feltOf(st.baize); g.uniform4f(u.uFelt, ...T.felt); g.uniform4f(u.uRail, T.rail, T.round, T.rise, T.rule); f3("uFeltLo", f.lo); f3("uFeltHi", f.hi); } // p126: the table, its cloth the style's (or the look's)
    g.uniform1i(u.uId, 0); g.uniform1i(u.uHt, 1); g.uniform1i(u.uTab, 2); g.uniform1i(u.uEdge, 6); g.uniform1f(u.uSmooth, 1);
    if (u.uWater) { g.uniform1f(u.uWater, o.water && this.shoreTex ? 1 : 0); g.uniform1i(u.uShore, 5); if (this.shoreTex) { g.activeTexture(g.TEXTURE5); g.bindTexture(g.TEXTURE_2D, this.shoreTex); } } // p76
    g.uniform2f(u.uSize, m.w, m.h); g.uniform2f(u.uView, cam.W, cam.H); g.uniform2f(u.uMid, cam.mx, cam.my); g.uniform2f(u.uC, cam.cx, cam.cy);
    g.uniform2f(u.uYaw, cam.cw, cam.sw); g.uniform2f(u.uTilt, cam.ct, cam.st); g.uniform2f(u.uLight, o.style.sun[0], o.style.sun[1]);
    g.uniform1f(u.uS, cam.s); g.uniform1f(u.uQ, cam.q); g.uniform1f(u.uDpr, dpr); g.uniform1f(u.uUnit, o.unit); g.uniform1f(u.uMost, o.most); g.uniform1f(u.uRelief, o.relief); g.uniform1f(u.uTime, o.time); g.uniform1f(u.uPat, o.pat ? 1 : 0); g.uniform1f(u.uCell, m.R); g.uniform1f(u.uBev, o.bevel); g.uniform1f(u.uSlab, m.R < 20 ? 0 : 1); g.uniform1f(u.uTable, o.table ? 1 : 0); // p126: o.table, the table's size (src/map/table.js tableOf), or null for none (Flat) // cells too small for a rim of their own are bevelled only where the land's owner or height changes
    if (u.uOwnRim) { g.uniform1f(u.uOwnRim, o.rim ? 1 : 0); if (o.rim) g.uniform3fv(u["uSeat[0]"], Float32Array.from({ length: 48 }, (_, i) => (o.rim[(i / 3) | 0]?.[i % 3] ?? 0) / 255)); } // reading hook (p10-reading)
    if (u.uSunK) { g.uniform1f(u.uSunK, o.style.ground * 0.95); if (!o.lamp) g.uniform3f(u.uSun, ...o.style.sun); } // High: raised land shades the ground as a piece's shadow does
    if (u.uRimOne) g.uniform1f(u.uRimOne, o.rims ? 1 : 0); if (u.uHillMark) g.uniform1f(u.uHillMark, o.hills === "mark" ? 1 : 0); // p90
    f3("uInk", o.ink); f3("uPale", o.pale); f3("uWall", o.wall); f3("uGlow", o.glow); f3("uLand", o.land || o.glow);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.disable(g.DEPTH_TEST);
  }
  destroy() { this.g.getExtension("WEBGL_lose_context")?.loseContext(); }
}
