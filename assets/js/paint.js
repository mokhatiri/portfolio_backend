/* How the land looks: the programs for the graphics card, and the painter that runs them.
   One unit is about half the height of the screen; the sea lies at y = 0. */
"use strict";
const Paint = (() => {
  const VERT = `#version 300 es
  precision highp float; precision highp sampler2D; uniform mat4 m; uniform vec3 eye; uniform vec2 ext; uniform sampler2D form,light,low;
  uniform float ln; vec2 at(vec2 p){ return p/ext*.5+.5; } float lift(vec2 u){ return texture(low,u).r; }
  /* shadows are worked out now and then; this fades from the last ones to the new ones */
  float sunlit(vec2 u,float lod){ vec2 s=textureLod(light,u,lod).rg; return mix(s.x,s.y,ln); }
  float sunk(float y,float g){ return y*g-(1.-g)*.22; }`;
  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  uniform mat4 m; uniform vec3 eye,L,disc,sun,amb,deep,shallow,s0,s1,s2,s3,lens; uniform vec2 ext,res; uniform float t,px,ir,neg,clouds,gain,night,top;
  uniform sampler2D form,cover,grain,wave,light,low;
  vec3 C(int h){ return pow(vec3(h>>16&255,h>>8&255,h&255)/255.,vec3(2.2)); }
  vec3 tone(vec3 x){ x*=gain; x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14); return pow(clamp(x,0.,1.),vec3(1./2.2)); }
  float dither(){ return (fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5)/160.; }
  /* inside the ink circle, but not under the lens that brings the colours back */
  bool inked(){ return length(gl_FragCoord.xy-res*.5)<ir && length(gl_FragCoord.xy-lens.xy)>lens.z; }
  uniform float ln; vec2 at(vec2 p){ return p/ext*.5+.5; } float lift(vec2 u){ return texture(low,u).r; }
  /* shadows are worked out now and then; this fades from the last ones to the new ones */
  float sunlit(vec2 u,float lod){ vec2 s=textureLod(light,u,lod).rg; return mix(s.x,s.y,ln); }
  float sunk(float y,float g){ return y*g-(1.-g)*.22; }
  vec4 g4(vec2 p){ return texture(grain,p); }
  /* the sky, and what the sea mirrors of it */
  vec3 heaven(vec3 d,float full){
    float e=max(d.y,0.), mu=max(dot(d,disc),0.), side=pow(dot(normalize(d.xz+1e-5),normalize(disc.xz))*.5+.5,1.6);
    vec3 low=mix(mix(s2,s1,.45),s3,side), rose=mix(mix(s1,s2,.4),s2,.35+.65*side);
    vec3 v=mix(low,rose,smoothstep(0.,.13,e)); v=mix(v,s1,smoothstep(.07,.36,e)); v=mix(v,s0,smoothstep(.28,.85,e));
    v+=sun*(pow(mu,7.)*.10+pow(mu,48.)*.22+pow(mu,420.)*.55*full)*(1.-night*.8);
    if(clouds>0.){
      vec2 p=d.xz/(e+.09), q=p+normalize(disc.xz)*.55;
      vec2 a=vec2(.034,.088),b=vec2(.11,.23),k=vec2(t*.0011,t*.0004);
      float n=g4(p*a+k).r*.62+g4(p*b+k*2.).g*.38, n2=g4(q*a+k).r*.62+g4(q*b+k*2.).g*.38;
      float dens=smoothstep(.46,.70,n)*smoothstep(.012,.10,e)*smoothstep(1.,.45,e)*clouds;
      float lit=clamp(.45+(n-n2)*3.6,0.,1.);
      vec3 dark=mix(s1,s2,.35)*.62, glow=mix(s3,s2,smoothstep(.05,.45,e)*.7)*1.35+sun*(.10+.5*pow(mu,5.));
      v=mix(v,mix(dark,glow,lit),dens*.86);
    }
    return v;
  }
  vec3 ground(float y,float lit){ return mix(C(0x55603a),C(0x7c6658),smoothstep(.06,.22,y))*(sun*lit*.42+amb*.8); }
  vec3 water(vec3 p,float h,float lit){
    vec3 E=normalize(eye-p); float r=length(eye-p);
    /* the big waves come from two places at once, mixed in patches, so they never line up in rows */
    vec2 u=p.xz; float farr=smoothstep(1.,9.,r), gust=.55+.9*g4(u*.17+t*.001).r, swap=smoothstep(.40,.60,textureLod(grain,u*.13,3.).b);
    vec2 n1=mix(texture(wave,mat2(.92,.39,-.39,.92)*u*1.13+vec2(.009,.014)*t).xy,texture(wave,mat2(.57,-.82,.82,.57)*u*.81+vec2(.012,-.008)*t).xy,swap);
    vec2 n=(n1*2.-1.)*.46*(1.-farr*.8)+(texture(wave,mat2(.42,-.91,.91,.42)*u*2.9-vec2(.019,.012)*t).xy*2.-1.)*.55*(1.-.85*smoothstep(1.4,5.,r))+(texture(wave,mat2(.77,.64,-.64,.77)*u*7.3+vec2(.045,-.03)*t).xy*2.-1.)*.5*(1.-smoothstep(1.2,4.,r)); n*=gust*mix(1.15,.16,smoothstep(1.2,7.,r));
    float calm=mix(.30,.13,smoothstep(.15,.9,E.y)); vec3 N=normalize(vec3(n.x*calm,1.,n.y*calm));
    float F=.02+.93*pow(1.-max(dot(E,N),0.),5.);
    vec3 R=reflect(-E,N); R.y=abs(R.y)+.003;
    vec3 sky=heaven(normalize(R),0.);
    if(E.y<.75){
      vec3 M=reflect(-E,normalize(vec3(n.x*.05,1.,n.y*.05))); M.y=abs(M.y)+.002; vec3 q=p; float s=.014,h=0.;
      for(int i=0;i<11;i++){ q+=M*s; s*=1.45; if(abs(q.x)>ext.x||abs(q.z)>ext.y) break;
        vec2 w=at(q.xz); float y=sunk(textureLod(form,w,1.).r,lift(w)); if(y>q.y){ h=smoothstep(0.,.008+.05*s,y-q.y+.004); sky=mix(sky,ground(y,sunlit(w,2.)),h*.92); break; } }
    }
    float d=max(-h,0.); vec3 path=exp(-d*vec3(30.,9.,7.5)*(1.+.6/max(E.y,.25)))*smoothstep(.24,.08,d);
    float ca=1.-abs(g4(u*2.6+n*.03+t*.006).r*2.-1.); ca=pow(ca,7.)*exp(-d*22.);
    vec3 floorc=C(0xd9c394)*(sun*lit*.62+amb)*(.85+ca*1.1), body=mix(shallow,deep,smoothstep(0.,.16,d))*(.55+.45*lit);
    vec3 v=mix(mix(body,floorc,path*.92),sky,F);
    /* the sun glitters on the water close by; far away and seen from low it would shrink to a white needle */
    vec3 G=normalize(disc+E); float g=max(dot(N,G),0.);
    v+=sun*(pow(g,240.)*1.5+pow(g,1800.)*7.)*mix(.35,1.,lit)*(1.-night*.6)*smoothstep(.035,.13,E.y)*mix(1.-smoothstep(1.3,2.8,r),1.,smoothstep(.3,.75,E.y));
    float surf=g4(u*7.+t*.004).g*.6+g4(u*19.-t*.006).b*.4, band=sin(d*430.-t*1.1+g4(u*3.).r*9.)*.5+.5;
    float foam=smoothstep(.0055,.0005,d+(surf-.5)*.008)+smoothstep(.72,1.,band)*smoothstep(.030,.004,d)*smoothstep(.48,.66,surf)*.8;
    return mix(v,sun*.55*lit+amb*1.7,clamp(foam,0.,.92));
  }`;
  const LAND_VS = VERT + `
  layout(location=0) in float y; uniform ivec2 n; out vec3 w; out float g;
  void main(){ vec2 k=vec2(gl_VertexID%n.x,gl_VertexID/n.x); w=vec3((k.x/float(n.x-1)*2.-1.)*ext.x,y,(k.y/float(n.y-1)*2.-1.)*ext.y);
    g=lift(at(w.xz)); w.y=sunk(y,g); gl_Position=m*vec4(w,1.); }`;
  const LAND_FS = HEAD + `
  in vec3 w; in float g; out vec4 o; uniform float snow;
  void main(){
    if(w.y<-.004) discard;
    vec2 u=at(w.xz); vec4 f=texture(form,u),c=texture(cover,u); vec3 N=normalize(vec3(-f.y*g,1.,-f.z*g)); float y=max(w.y,0.), r=length(eye-w), lit=mix(1.,sunlit(u,0.),g), steep=1.-N.y;
    float l1=y/.021, f1=fwidth(l1), edge=min(fract(l1),1.-fract(l1))/max(f1,1e-4);
    if(inked()){
      /* a pen drawing: contour lines, and strokes that get thicker in the shade */
      /* from above, small bumps would fill the paper, so the pen follows a smoother land */
      vec4 fs=textureLod(form,u,3.2*top); l1=mix(y,max(sunk(fs.x,g),0.),top)/mix(.021,.03,top); f1=fwidth(l1); edge=min(fract(l1),1.-fract(l1))/max(f1,1e-4);
      N=normalize(vec3(-fs.y*g,1.,-fs.z*g)); lit=mix(lit,sunlit(u,2.5),top);
      float dark=1.-clamp(max(dot(N,L),0.)*lit*mix(1.25,1.9,top)+.12,0.,1.), hatch=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(5.*px))-.5)*2.;
      float line=(1.-smoothstep(px*.55,px*1.25,edge))*smoothstep(.9,.4,f1);
      float k=max(line,(1.-smoothstep(dark*.62-.12,dark*.62+.12,hatch))*.8*step(.08,dark));
      float yc=textureLod(form,u,1.5).x*g-(1.-g)*.22; k=max(k,1.-smoothstep(px*.9,px*1.8,abs(yc)/max(fwidth(yc),1e-5))); k*=mix(1.-smoothstep(1.6,3.6,r)*.75,1.,top);
      o=vec4(vec3(neg>.5?k:1.-k),1.); return;
    }
    vec4 a=g4(w.xz*3.1), b=g4(w.xz*11.+y*3.), e=g4(w.xz*37.); float near=smoothstep(3.2,.7,r);
    /* close up, the ground is rougher than the map of heights can hold */
    vec2 bump=(texture(wave,w.xz*8.+y*4.).xy-.5)*.9+(texture(wave,w.xz*23.+y*9.).xy-.5)*.7*near;
    float rocky=smoothstep(.31,.48,steep+(b.r-.5)*.16+(a.g-.5)*.10);
    vec3 M=normalize(N+vec3(bump.x,0.,bump.y)*mix(.22,.60,rocky)); float yy=y+(a.r-.5)*.05;
    vec3 sand=mix(C(0xe3c896),C(0xcdb07c),b.g), grass=mix(C(0x7f8d3c),C(0x55702f),a.r*1.4-.2); grass=mix(grass,C(0xa39a4c),smoothstep(.5,.8,b.g)*.5);
    vec3 s=mix(grass,mix(C(0x2c4a28),C(0x3f5c2c),b.r),c.r*.88);
    /* layers of stone, a little tilted, some lighter than others */
    float lay=y*46.+a.r*5.+w.x*3., band=g4(vec2(floor(lay)*.137,.31)).b*.7+g4(vec2(lay*.02,.77)).r*.3;
    vec3 rock=mix(C(0x6d5c55),C(0xb0917a),band)*(.72+.5*b.r); rock=mix(rock,C(0x54494d),smoothstep(.45,.0,fract(lay))*.35*rocky);
    /* water stains running down the walls, warmer and greyer stone, moss where it is not too steep */
    vec2 wall=vec2(dot(w.xz,normalize(vec2(-N.z,N.x)+1e-4))*9.,y*1.3); float stain=g4(wall*vec2(3.1,1.)).r*.6+g4(wall*vec2(9.7,2.)).g*.4;
    rock*=mix(1.,.55+.95*stain,rocky); rock=mix(rock,C(0x8a8a92)*(.6+.6*b.g),smoothstep(.45,.7,a.b)*.55); rock=mix(rock,C(0xb5834f)*(.6+.6*b.r),smoothstep(.55,.78,a.g)*.4);
    rock=mix(rock,C(0x59702f)*(.6+.7*e.r),smoothstep(.40,.62,a.r+b.g*.25-steep*.35)*smoothstep(snow*1.25,snow*.5,yy)*.75);
    vec3 scree=C(0x988373)*(.8+.4*e.b);
    s=mix(s,scree,smoothstep(.20,.33,steep)*(1.-c.r*.7)*.6); s=mix(s,rock,rocky);
    s=mix(s,mix(scree,rock,rocky),smoothstep(snow*.62,snow*.95,yy)*.85);
    float ice=smoothstep(snow,snow+.035,yy+(b.r-.5)*.05-(c.g-.5)*.06)*smoothstep(.56,.36,steep+(e.r-.5)*.14-smoothstep(snow,snow*1.7,yy)*.14); s=mix(s,C(0xf7f3f6),ice);
    s=mix(s,sand,smoothstep(.020,.008,y+(b.r-.5)*.012)*smoothstep(.40,.22,steep)); s*=mix(.58,1.,smoothstep(.001,.006,y))*mix(.72,1.12,c.g);
    float nl=max(dot(M,L),0.);
    vec3 sky=mix(amb*vec3(1.1,.85,.8)*.55,amb*1.25,M.y*.5+.5);
    vec3 v=s*(sun*nl*lit+sky*f.w*(.75+.25*max(dot(M,L)*.5+.5,0.))+sun*.055*f.w*(1.-lit));
    v+=C(0xf7f3f6)*ice*sun*pow(max(dot(M,normalize(L+normalize(eye-w))),0.),40.)*.25*lit;
    /* seen from above the land is a map, with faint lines of equal height */
    v*=1.-.16*top*(1.-smoothstep(0.,1.3,edge))*smoothstep(.7,.25,f1);
    o=vec4(tone(v)+dither(),1.);
  }`;
  /* one sheet of sea to the horizon: it knows how deep it is wherever there is land under it */
  const SEA_VS = VERT + `
  layout(location=0) in vec2 k; out vec3 w; void main(){ w=vec3(k.x,0.,k.y); gl_Position=m*vec4(w,1.); }`;
  const SEA_FS = HEAD + `
  in vec3 w; out vec4 o;
  void main(){
    vec2 u=at(w.xz), i=step(abs(w.xz),ext); float in1=i.x*i.y, h=mix(-.5,sunk(textureLod(form,u,1.).x,lift(u)),in1), lit=mix(1.,sunlit(u,0.),in1*lift(u)*smoothstep(1.,.86,max(abs(u.x*2.-1.),abs(u.y*2.-1.))));
    float l1=h/.021, f1=fwidth(l1), edge=min(fract(l1),1.-fract(l1))/max(f1,1e-4);
    if(inked()){
      /* lines of depth, close to land only */
      vec2 d=smoothstep(ext,ext*.86,abs(w.xz))*smoothstep(-.24,-.11,h); float k=(1.-smoothstep(px*.55,px*1.25,edge))*smoothstep(.9,.4,f1)*.28*d.x*d.y;
      float yc=mix(-.5,sunk(textureLod(form,u,1.5).x,lift(u)),in1); k=max(k,1.-smoothstep(px*.9,px*1.8,abs(yc)/max(fwidth(yc),1e-5))); k*=mix(1.-smoothstep(1.6,3.6,length(eye-w))*.75,1.,top);
      o=vec4(vec3(neg>.5?k:1.-k),1.); return;
    }
    vec3 v=water(w,h,lit); vec2 d=smoothstep(ext,ext*.8,abs(w.xz))*smoothstep(-.17,-.06,h);
    v+=shallow*(1.-smoothstep(0.,1.3,edge))*smoothstep(.7,.25,f1)*.22*top*d.x*d.y;
    o=vec4(tone(v)+dither(),1.);
  }`;
  const SKY_VS = VERT + `
  out vec3 d; uniform mat3 ray; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); d=ray*vec3(p,1.); gl_Position=vec4(p,.99999,1.); }`;
  const SKY_FS = HEAD + `
  in vec3 d; out vec4 o;
  void main(){
    /* inside the ink there is no sky, only paper: the page behind shows through */
    if(inked()) discard;
    vec3 q=normalize(d), v=heaven(q,1.); float mu=dot(q,disc);
    /* white by day, rose as it sets, and the moon at night */
    v+=mix(sun*5.,mix(vec3(3.3,2.2,2.25),sun*2.2,smoothstep(.75,1.,night)),smoothstep(0.,.5,night))*smoothstep(.99966,.99978,mu);
    if(night>.01){ vec2 p=q.xz/(q.y+.25)*63.; vec2 id=floor(p); float h=fract(sin(dot(id,vec2(12.98,78.2)))*43758.5); v+=vec3(.9,.95,1.)*step(.965,h)*smoothstep(.16,.0,length(fract(p)-.5))*night*smoothstep(.0,.2,q.y)*(h-.96)*40.; }
    o=vec4(tone(v)+dither(),1.);
  }`;
  /* trees: two small cones, drawn a few thousand times */
  const TREE_VS = VERT + `
  layout(location=0) in vec3 p; layout(location=1) in vec4 a; layout(location=2) in vec2 b; out vec3 n; out vec3 k;
  void main(){ vec2 u=at(a.xz); float g=lift(u), y=sunk(a.y,g); n=vec3(p.x,.42,p.z); k=vec3(min(1.,sunlit(u,0.)+.1),b.y,p.y); gl_Position=m*vec4(vec3(a.x,y,a.z)+p*vec3(.34,1.,.34)*a.w*step(.3,g),1.); }`;
  const TREE_FS = HEAD + `
  in vec3 n,k; out vec4 o;
  void main(){ float l=max(dot(normalize(n),L),0.)*k.x;
    if(inked()){ o=vec4(vec3(l>.35?1.-neg:neg),1.); return; }
    vec3 s=mix(C(0x1f3a20),mix(C(0x4c6a2c),C(0x7a7a34),k.y*k.y),k.z*.8+.1);
    o=vec4(tone(s*(sun*(l*1.05+.10*k.x)+amb*(.45+.75*k.z)))+dither(),1.); }`;
  /* small life: boats with a wake, birds, lamps */
  const BOAT_VS = VERT + `
  layout(location=0) in vec4 p; layout(location=1) in vec4 a; uniform float t; out vec3 q; flat out float k;
  void main(){ float c=cos(a.z),s=sin(a.z),r=sin(t*1.3+a.x*40.)*.10; vec3 v=p.xyz*a.w; v.x+=v.y*r; v.y+=sin(t*1.7+a.y*30.)*.0006; k=p.w; q=p.xyz;
    gl_Position=m*vec4(a.x+v.x*c+v.z*s,v.y+.0006,a.y-v.x*s+v.z*c,1.); }`;
  const BOAT_FS = HEAD + `
  in vec3 q; flat in float k; out vec4 o;
  void main(){ if(inked()){ if(k>2.5) discard; o=vec4(vec3(neg),1.); return; } if(k>2.5){ float e=1.-abs(q.x)/max(.05+.34*(-q.z)*.35,.01), l=clamp(1.+q.z/5.2,0.,1.); o=vec4(tone(sun*.5+amb*1.6),smoothstep(0.,.5,e)*l*l*.42); return; }
    vec3 s=k<.5?C(0x5a3526):k<1.5?C(0xfff1dd):C(0xf3d9b8); o=vec4(tone(s*(sun*(k<.5?.35:.62)+amb*.9)+(k<.5?vec3(0.):vec3(1.,.86,.72)*night*.35)),1.); }`;
  const BIRD_VS = VERT + `
  layout(location=0) in vec3 p; layout(location=1) in vec4 a; uniform float t;
  void main(){ float h=t*.10*(a.w>.5?1.:-1.)+a.z, f=sin(t*9.+a.z*60.)*.55+.18; float R=.16+.10*fract(a.w*7.3);
    vec3 b=vec3(a.x+cos(h)*R,a.y+sin(h*3.)*.012,0.); b.z=sin(h)*R; float c=cos(h),s=sin(h); float S=.0062;
    vec3 v=vec3(p.x,abs(p.x)*f,p.z)*S; gl_Position=m*vec4(b.x+v.x*c-v.z*s*sign(a.w-.5),b.y+v.y,b.z+a.w*0.+v.x*s+v.z*c*sign(a.w-.5)+floor(a.w*3.)*.18-.2,1.); }`;
  const BIRD_FS = HEAD + `
  out vec4 o; void main(){ o=inked()?vec4(vec3(neg),1.):vec4(tone(amb*.30+sun*.03),1.); }`;
  const LAMP_VS = VERT + `
  layout(location=0) in vec4 a; uniform float px; uniform vec2 res; out float k;
  void main(){ float g=lift(at(a.xz)); gl_Position=m*vec4(a.x,sunk(a.y,g),a.z,1.); k=a.w*step(.5,g); gl_PointSize=clamp(res.y*.030*a.w/gl_Position.w,2.5*px,26.*px); }`;
  const LAMP_FS = HEAD + `
  in float k; out vec4 o; void main(){ if(inked()) discard; float r=length(gl_PointCoord-.5)*2.; float g=pow(max(0.,1.-r),2.6)*.55+smoothstep(.22,.08,r); o=vec4(vec3(1.,.86,.70)*g*night*(.75+.25*k),0.); }`;
  /* pictures that repeat without a seam: cloudy noise, and a sea of many small waves */
  function grain() {
    const N = 256,
      o = new Uint8Array(N * N * 4),
      layer = (k, first) => {
        const a = new Float32Array(N * N);
        let amp = 1,
          sum = 0;
        for (let p = first; p <= 128; p *= 2) {
          for (let j = 0; j < N; j++)
            for (let i = 0; i < N; i++) {
              const x = (i / N) * p,
                y = (j / N) * p,
                a0 = Math.floor(x),
                b0 = Math.floor(y),
                u = x - a0,
                v = y - b0,
                U = u * u * (3 - 2 * u),
                V = v * v * (3 - 2 * v),
                r = (q, w) => Terrain.rnd(q % p, w % p, k * 31 + p);
              a[j * N + i] += amp * Terrain.mix(Terrain.mix(r(a0, b0), r(a0 + 1, b0), U), Terrain.mix(r(a0, b0 + 1), r(a0 + 1, b0 + 1), U), V);
            }
          sum += amp;
          amp *= 0.55;
        }
        let lo = 9,
          hi = -9;
        for (const v of a) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
        return a.map((v) => (v - lo) / (hi - lo));
      };
    const a = layer(1, 4),
      b = layer(2, 8),
      c = layer(3, 128);
    for (let i = 0; i < N * N; i++) {
      o[i * 4] = a[i] * 255;
      o[i * 4 + 1] = b[i] * 255;
      o[i * 4 + 2] = c[i] * 255;
      o[i * 4 + 3] = 255;
    }
    return o;
  }
  function waves() {
    const N = 512,
      sin = new Float32Array(N).map((_, i) => Math.sin((i / N) * Math.PI * 2)),
      nx = new Float32Array(N * N),
      nz = new Float32Array(N * N);
    for (let w = 0; w < 60; w++) {
      const f = 4 + Math.floor(Terrain.rnd(w, 1, 5) ** 1.4 * 74),
        a = (Terrain.rnd(w, 2, 5) - 0.5) * 2.5 + 1.1,
        kx = Math.round(Math.cos(a) * f),
        kz = Math.round(Math.sin(a) * f),
        ph = Math.floor(Terrain.rnd(w, 3, 5) * N),
        k = Math.hypot(kx, kz) || 1,
        amp = 1 / Math.pow(k, 0.45);
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const s = sin[(kx * i + kz * j + ph) & 511] * amp;
          nx[j * N + i] += (kx / k) * s;
          nz[j * N + i] += (kz / k) * s;
        }
    }
    let top = 0;
    for (let i = 0; i < N * N; i++) top = Math.max(top, Math.abs(nx[i]), Math.abs(nz[i]));
    const o = new Uint8Array(N * N * 4);
    for (let i = 0; i < N * N; i++) {
      o[i * 4] = 127.5 + (nx[i] / top) * 127;
      o[i * 4 + 1] = 127.5 + (nz[i] / top) * 127;
      o[i * 4 + 3] = 255;
    }
    return o;
  }
  /* The swarm that writes the name. Every star knows where it starts, where it belongs and when to leave,
     so its place depends on the clock alone and a slow computer sees the name just as soon as a fast one. */
  const STAR_VS = `#version 300 es
  precision highp float; layout(location=0) in vec4 a; layout(location=1) in vec4 b; uniform vec2 res; uniform vec3 mouse; uniform float T,out1,t,px; out float k; out float c;
  void main(){
    float go=smoothstep(b.y,b.y+1.7,T), left=1.-go; vec2 way=a.xy-a.zw;
    vec2 p=mix(a.zw,a.xy,go)+vec2(-way.y,way.x)*sin(go*3.1416)*(b.z-.5)*.9;
    p+=vec2(sin(t*(.5+b.x)+b.z*40.),cos(t*(.4+b.w)+b.x*40.))*mix(.55,34.,left*left);
    vec2 m=p-mouse.xy; float d=length(m); p+=m/max(d,1.)*mouse.z*62.*pow(max(1.-d/150.,0.),2.);
    /* scrolling lets the swarm go again */
    p+=normalize(vec2(b.z-.5,b.w-.7)+1e-3)*out1*out1*(200.+900.*b.x);
    float big=b.x*b.x*b.x; k=(.72+.28*sin(t*(1.4+b.w*2.)+b.z*40.))*smoothstep(0.,1.2,T-b.w*.8)*(1.-out1); c=b.w;
    gl_Position=vec4(p/res*vec2(2.,-2.)+vec2(-1.,1.),.9999,1.); gl_PointSize=px*(3.5+3.2*big+7.*step(.95,b.x));
  }`;
  const STAR_FS = `#version 300 es
  precision highp float; in float k; in float c; out vec4 o;
  void main(){ float r=length(gl_PointCoord-.5)*2.; float v=(smoothstep(.62,.12,r)+.30*pow(max(1.-r,0.),2.))*k; o=vec4(mix(vec3(.80,.89,1.),vec3(1.,.93,.80),c)*v,v); }`;

  /* one painter for one canvas */
  function start(gl, onReady) {
    const canvas = gl.canvas,
      { rnd, clamp } = Terrain,
      smooth = !!(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float")),
      sharp = gl.getExtension("EXT_texture_filter_anisotropic");
    /* the programs are built by the graphics driver on its own time; asking too early would freeze the page */
    const aside = gl.getExtension("KHR_parallel_shader_compile"),
      program = (vs, fs) => {
        const p = gl.createProgram(),
          parts = [
            [gl.VERTEX_SHADER, vs],
            [gl.FRAGMENT_SHADER, fs],
          ].map(([t, s]) => {
            const x = gl.createShader(t);
            gl.shaderSource(x, s);
            gl.compileShader(x);
            gl.attachShader(p, x);
            return x;
          }),
          u = {};
        gl.linkProgram(p);
        return {
          p,
          u: (n) => (u[n] ??= gl.getUniformLocation(p, n)),
          built: () => !aside || gl.getProgramParameter(p, aside.COMPLETION_STATUS_KHR),
          works() {
            if (gl.getProgramParameter(p, gl.LINK_STATUS)) return true;
            if (!gl.isContextLost()) console.warn(parts.map((s) => gl.getShaderInfoLog(s)).join("\n"), gl.getProgramInfoLog(p));
            return false;
          },
        };
      };
    const P = {
      land: program(LAND_VS, LAND_FS),
      tree: program(TREE_VS, TREE_FS),
      sea: program(SEA_VS, SEA_FS),
      sky: program(SKY_VS, SKY_FS),
      boat: program(BOAT_VS, BOAT_FS),
      bird: program(BIRD_VS, BIRD_FS),
      lamp: program(LAMP_VS, LAMP_FS),
      star: program(STAR_VS, STAR_FS),
    };
    let ready = false;
    const wait = () => {
      if (gl.isContextLost()) return;
      if (Object.values(P).some((p) => !p.built())) return setTimeout(wait, 30);
      ready = Object.values(P).every((p) => p.works());
      if (!gl.isContextLost()) onReady(ready);
    };
    setTimeout(wait, 0);
    const buf = (d, t = gl.ARRAY_BUFFER, m = gl.STATIC_DRAW) => {
      const b = gl.createBuffer();
      gl.bindBuffer(t, b);
      gl.bufferData(t, d, m);
      return b;
    };
    const attr = (l, n, s, o, each) => {
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, n, gl.FLOAT, false, s, o);
      if (each) gl.vertexAttribDivisor(l, 1);
    };
    const vao = (fill) => {
      const v = gl.createVertexArray();
      gl.bindVertexArray(v);
      fill();
      gl.bindVertexArray(null);
      return v;
    };
    const SLOT = { form: 0, cover: 1, grain: 2, wave: 3, light: 4, low: 5 };
    const texture = (slot, repeat, mips, fill) => {
      const x = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
      if (mips && sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
      fill();
      if (mips) gl.generateMipmap(gl.TEXTURE_2D);
      return x;
    };
    const bytes = (f, w, h, d) => gl.texImage2D(gl.TEXTURE_2D, 0, f === gl.RED ? gl.R8 : f === gl.RG ? gl.RG8 : gl.RGBA8, w, h, 0, f, gl.UNSIGNED_BYTE, d);
    texture(SLOT.grain, true, true, () => bytes(gl.RGBA, 256, 256, grain()));
    texture(SLOT.wave, true, true, () => bytes(gl.RGBA, 512, 512, waves()));
    const F = 120,
      plane = vao(() => {
        buf(new Float32Array([-F, -F, F, -F, -F, F, F, -F, -F, F, F, F]));
        attr(0, 2, 0, 0);
      }),
      nothing = vao(() => {}),
      cone = [];
    for (const [r, a, b] of [
      [1, 0, 0.62],
      [0.68, 0.38, 1],
    ])
      for (let i = 0; i < 5; i++) {
        const p = (i / 5) * Math.PI * 2,
          q = ((i + 1) / 5) * Math.PI * 2;
        cone.push(Math.cos(p) * r, a, Math.sin(p) * r, Math.cos(q) * r, a, Math.sin(q) * r, 0, b, 0);
      }
    const side = (k, ...v) => v.flatMap((p) => [...p, k]),
      hull = new Float32Array([
        ...side(0, [-0.3, 0.32, -1], [0.3, 0.32, -1], [0, 0, -0.8]),
        ...side(0, [-0.3, 0.32, -1], [0, 0, -0.8], [0, 0, 0.8]),
        ...side(0, [0.3, 0.32, -1], [0, 0, -0.8], [0, 0, 0.8]),
        ...side(0, [-0.3, 0.32, -1], [0, 0, 0.8], [0, 0.42, 1.25]),
        ...side(0, [0.3, 0.32, -1], [0, 0, 0.8], [0, 0.42, 1.25]),
        ...side(0, [-0.3, 0.32, -1], [0.3, 0.32, -1], [0, 0.42, 1.25]),
        ...side(1, [0, 0.5, 0.18], [0, 2.75, 0.1], [0.28, 0.55, -0.95]),
        ...side(2, [0, 0.5, 0.3], [0, 2.4, 0.16], [0.16, 0.5, 1.15]),
        ...side(3, [0, 0.02, 0.9], [-0.75, 0.02, -5.2], [0.75, 0.02, -5.2]),
      ]),
      both = (a, b) => {
        const d = new Uint8Array(a.length * 2);
        for (let v = 0; v < a.length; v++) {
          d[v * 2] = a[v];
          d[v * 2 + 1] = b[v];
        }
        return d;
      };
    let o = null,
      sky = null,
      since = -1e9;

    /* everything the graphics card needs to know about the land */
    function add(W, lit) {
      const { NX, NZ, X, Z, y, idx } = W;
      const deep = (x, z) => {
          const i = Math.round(((x / X + 1) / 2) * (NX - 1)),
            j = Math.round(((z / Z + 1) / 2) * (NZ - 1));
          return i < 6 || j < 6 || i > NX - 7 || j > NZ - 7 ? 0 : -y[j * NX + i];
        },
        fleet = [],
        flock = [];
      for (let n = 0; n < 9000 && fleet.length < 9; n++) {
        const x = (rnd(n, 1, 90) * 2 - 1) * X * 0.92,
          z = (rnd(n, 2, 90) * 2 - 1) * Z * 0.92;
        if (deep(x, z) > 0.045 && fleet.every((b) => Math.hypot(b.x - x, b.z - z) > 0.3)) fleet.push({ x, z, a: rnd(n, 3, 90) * 6.28, w: 0, s: 0.8 + rnd(n, 4, 90) * 0.5 });
      }
      for (let n = 0; n < 34; n++) {
        const g = n % 4;
        flock.push((rnd(g, 5, 91) * 1.5 - 0.75) * X, 0.26 + rnd(g, 6, 91) * 0.1 + rnd(n, 7, 91) * 0.03, g * 1.5 + rnd(n, 8, 91) * 0.5, (g % 2 ? 0.55 : 0.05) + rnd(n, 9, 91) * 0.4);
      }
      const HX = ((NX - 1) >> 1) + 1,
        HZ = ((NZ - 1) >> 1) + 1;
      o = { W, lit, HX, HZ, n: idx.length, trees: W.trees.length / 6, lamps: W.lamps.length / 4, birds: flock.length / 4, fleet, deep, boats: new Float32Array(Math.max(1, fleet.length) * 4), t: 0 };
      o.mesh = vao(() => {
        buf(y);
        attr(0, 1, 0, 0);
        buf(idx, gl.ELEMENT_ARRAY_BUFFER);
      });
      o.wood = vao(() => {
        buf(new Float32Array(cone));
        attr(0, 3, 0, 0);
        buf(W.trees.length ? W.trees : new Float32Array(6));
        attr(1, 4, 24, 0, true);
        attr(2, 2, 24, 16, true);
      });
      o.port = vao(() => {
        buf(hull);
        attr(0, 4, 0, 0);
        o.at = buf(o.boats, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
        attr(1, 4, 0, 0, true);
      });
      o.air = vao(() => {
        buf(new Float32Array([0, 0, 0.35, 0, 0, -0.3, -1, 0, -0.15, 0, 0, 0.35, 0, 0, -0.3, 1, 0, -0.15]));
        attr(0, 3, 0, 0);
        buf(new Float32Array(flock));
        attr(1, 4, 0, 0, true);
      });
      o.glow = vao(() => {
        buf(W.lamps.length ? W.lamps : new Float32Array(4));
        attr(0, 4, 0, 0);
      });
      o.form = texture(SLOT.form, false, smooth, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, NX, NZ, 0, gl.RGBA, gl.HALF_FLOAT, W.form));
      o.cover = texture(SLOT.cover, false, true, () => bytes(gl.RGBA, NX, NZ, W.cover));
      o.light = texture(SLOT.light, false, true, () => bytes(gl.RG, HX, HZ, both(lit, lit)));
      o.low = texture(SLOT.low, false, false, () => bytes(gl.RED, 1, 1, new Uint8Array([255])));
    }
    const bind = (slot, x) => {
      gl.activeTexture(gl.TEXTURE0 + slot);
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    };
    /* boats keep to deep water by turning away from the shallows */
    const sail = (o, t) => {
      const dt = clamp(t - o.t, 0, 0.1);
      o.t = t;
      o.fleet.forEach((b, n) => {
        const see = (a) => o.deep(b.x + Math.sin(b.a + a) * 0.09, b.z + Math.cos(b.a + a) * 0.09) + o.deep(b.x + Math.sin(b.a + a) * 0.05, b.z + Math.cos(b.a + a) * 0.05),
          want = see(0) < 0.09 ? (see(0.6) > see(-0.6) ? 1.1 : -1.1) : Math.sin(t * 0.11 + n * 2) * 0.12;
        b.w += (want - b.w) * Math.min(1, dt * 2);
        b.a += b.w * dt * 0.7;
        b.x += Math.sin(b.a) * dt * 0.011;
        b.z += Math.cos(b.a) * dt * 0.011;
        o.boats.set([b.x, b.z, b.a, 0.0125 * b.s], n * 4);
      });
      gl.bindBuffer(gl.ARRAY_BUFFER, o.at);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, o.boats);
    };

    return {
      add,
      get ready() {
        return ready;
      },
      light(lit) {
        if (!o) return;
        bind(SLOT.light, o.light);
        bytes(gl.RG, o.HX, o.HZ, both(o.lit, lit));
        gl.generateMipmap(gl.TEXTURE_2D);
        o.lit = lit;
        since = performance.now();
      },
      /* true while old shadows are still fading into new ones */
      get fading() {
        return performance.now() - since < 500;
      },
      /* how far each part of the land stands out of the water: a small picture, 0 is sunk and 255 is up */
      low(w, h, d) {
        if (!o) return;
        bind(SLOT.low, o.low);
        bytes(gl.RED, w, h, d);
      },
      /* eight numbers for each star: where it belongs, where it comes from, and four of chance */
      stars(d) {
        sky = { n: d.length / 8 };
        sky.v = vao(() => {
          buf(d);
          attr(0, 4, 32, 0);
          attr(1, 4, 32, 16);
        });
      },
      draw(v) {
        const { tint } = v,
          d = canvas.width / canvas.clientWidth;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        if (!o || !ready) return;
        gl.enable(gl.DEPTH_TEST);
        gl.depthFunc(gl.LEQUAL);
        gl.disable(gl.BLEND);
        for (const k of ["form", "cover", "light", "low"]) bind(SLOT[k], o[k]);
        const use = (p) => {
          gl.useProgram(p.p);
          gl.uniformMatrix4fv(p.u("m"), false, v.m);
          for (const k in SLOT) gl.uniform1i(p.u(k), SLOT[k]);
          for (const k of ["L", "disc", "sun", "amb", "deep", "shallow", "s0", "s1", "s2", "s3"]) gl.uniform3fv(p.u(k), tint[k]);
          gl.uniform3fv(p.u("eye"), v.eye);
          gl.uniform3f(p.u("lens"), v.lens[0] * d, canvas.height - v.lens[1] * d, v.lens[2] * d);
          gl.uniform2f(p.u("ext"), o.W.X, o.W.Z);
          gl.uniform2f(p.u("res"), canvas.width, canvas.height);
          const one = { t: v.t, px: d, ir: v.radius * d, neg: v.neg,
            /* the clouds thin out behind the name */
            clouds: 1 - 0.7 * Math.min(1, Math.max(0, v.swarm.T) / 2.5) * (1 - v.swarm.out), gain: tint.gain, night: tint.night, top: v.top, ln: Math.min(1, (performance.now() - since) / 450), snow: o.W.snow };
          for (const k in one) gl.uniform1f(p.u(k), one[k]);
          gl.uniform2i(p.u("n"), o.W.NX, o.W.NZ);
        };
        use(P.land);
        gl.bindVertexArray(o.mesh);
        gl.drawElements(gl.TRIANGLES, o.n, gl.UNSIGNED_INT, 0);
        if (o.trees) {
          use(P.tree);
          gl.bindVertexArray(o.wood);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, cone.length / 3, o.trees);
        }
        use(P.sea);
        gl.bindVertexArray(plane);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        use(P.sky);
        gl.uniformMatrix3fv(P.sky.u("ray"), false, v.ray);
        gl.bindVertexArray(nothing);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        /* the small things come last, over a finished sea */
        sail(o, v.t);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        if (o.fleet.length) {
          use(P.boat);
          gl.bindVertexArray(o.port);
          gl.drawArraysInstanced(gl.TRIANGLES, 0, hull.length / 4, o.fleet.length);
        }
        use(P.bird);
        gl.bindVertexArray(o.air);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, o.birds);
        if (o.lamps && tint.night > 0.01) {
          use(P.lamp);
          gl.depthMask(false);
          gl.blendFunc(gl.ONE, gl.ONE);
          gl.bindVertexArray(o.glow);
          gl.drawArrays(gl.POINTS, 0, o.lamps);
          gl.depthMask(true);
        }
        if (sky && v.swarm.T > 0 && v.swarm.out < 1) {
          const s = P.star;
          gl.useProgram(s.p);
          /* the stars are as far away as the sky, so mountains stand in front of them */
          gl.depthMask(false);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
          gl.uniform2f(s.u("res"), canvas.clientWidth, canvas.clientHeight);
          gl.uniform3fv(s.u("mouse"), v.swarm.mouse);
          for (const [k, x] of [["T", v.swarm.T], ["out1", v.swarm.out], ["t", v.t], ["px", d * v.swarm.size]]) gl.uniform1f(s.u(k), x);
          gl.bindVertexArray(sky.v);
          gl.drawArrays(gl.POINTS, 0, sky.n);
          gl.depthMask(true);
        }
        gl.bindVertexArray(null);
      },
    };
  }
  return { start };
})();
