// The map. Projects raise the land, shared tools become routes.
// Noise and the particle swarm are ported from the Java terrain project.
"use strict";

const Land = (() => {
  const G2 = (3 - Math.sqrt(3)) / 6,
    R2 = 0.5 * (Math.sqrt(3) - 1),
    GRAD = [];
  for (let i = 0; i < 24; i++) {
    const a = ((7.5 + 15 * i) * Math.PI) / 180;
    GRAD.push(Math.sin(a), Math.cos(a));
  }
  function makeNoise(n) {
    let seed = BigInt(n);
    const perm = new Int16Array(256),
      src = Int16Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i >= 0; i--) {
      seed = BigInt.asIntN(64, seed * 6364136223846793005n + 1442695040888963407n);
      let r = Number(BigInt.asIntN(64, seed + 31n) % BigInt(i + 1));
      if (r < 0) r += i + 1;
      perm[i] = src[r];
      src[r] = src[i];
    }
    const corner = (i, j, x, y) => {
      let a = 0.5 - x * x - y * y;
      if (a <= 0) return 0;
      const g = perm[(perm[i & 255] + j) & 255] & 30;
      a *= a;
      return a * a * (GRAD[g] * x + GRAD[g + 1] * y);
    };
    const at = (x, y) => {
      const s = (x + y) * R2,
        i = Math.floor(x + s),
        j = Math.floor(y + s),
        t = (i + j) * G2,
        a = x - i + t,
        b = y - j + t;
      return (
        99 *
        (corner(i, j, a, b) +
          corner(i + 1, j, a - 1 + G2, b + G2) +
          corner(i, j + 1, a + G2, b - 1 + G2) +
          corner(i + 1, j + 1, a - 1 + 2 * G2, b - 1 + 2 * G2))
      );
    };
    return (x, y, oct) => {
      let v = 0,
        f = 1,
        a = 1,
        m = 0;
      for (let o = 0; o < oct; o++) {
        v += at(x * f, y * f) * a;
        m += a;
        a *= 0.5;
        f *= 2;
      }
      return v / m;
    };
  }

  // Fields become islands; projects spread out inside their field.
  function layout(projects, X, Z, slim) {
    const C = [
      [-0.56, -0.12],
      [0.2, -0.52],
      [0.3, 0.44],
      [0.78, -0.3],
      [-0.2, 0.75],
      [-0.85, 0.8],
    ];
    const seen = {};
    const p = projects.map((d) => {
      const k = (seen[d.field] = (seen[d.field] || 0) + 1),
        a = k * 2.4,
        r = 0.13 * Math.sqrt(k);
      const c = C[d.field % C.length];
      return { u: c[0] + Math.cos(a) * r, v: c[1] + Math.sin(a) * r * 1.5, c };
    });
    const kx = slim ? Z : X,
      ky = slim ? X : Z;
    for (let it = 0; it < 400; it++) {
      p.forEach((a, i) => {
        let fx = (a.c[0] - a.u) * kx * 0.05,
          fy = (a.c[1] - a.v) * ky * 0.05;
        p.forEach((b, j) => {
          if (i === j) return;
          const dx = (a.u - b.u) * kx,
            dy = (a.v - b.v) * ky,
            d = Math.hypot(dx, dy) + 1e-4,
            want = a.c === b.c ? 0.35 : 0.52;
          if (d < want) {
            fx += (dx / d) * (want - d) * 0.3;
            fy += (dy / d) * (want - d) * 0.3;
          }
        });
        a.u = Math.max(-0.87, Math.min(0.87, a.u + fx / kx));
        a.v = Math.max(-0.82, Math.min(0.82, a.v + fy / ky));
      });
    }
    return p.map((a) => (slim ? [-a.v * X, a.u * Z] : [a.u * X, a.v * Z]));
  }

  // Each project keeps its two strongest links; rare shared tools count more.
  function links(projects) {
    const use = {};
    projects.forEach((p) => p.tools.forEach((t) => (use[t] = (use[t] || 0) + 1)));
    const all = [];
    projects.forEach((a, i) =>
      projects.forEach((b, j) => {
        if (j > i) {
          const s = a.tools.filter((t) => b.tools.includes(t));
          if (s.length) all.push({ a: i, b: j, tools: s, w: s.reduce((x, t) => x + 1 / (use[t] - 1), 0) });
        }
      }),
    );
    const keep = new Set();
    projects.forEach((_, i) =>
      all
        .filter((e) => e.a === i || e.b === i)
        .sort((x, y) => y.w - x.w)
        .slice(0, 2)
        .forEach((e) => keep.add(e)),
    );
    all.forEach((e) => (e.main = keep.has(e)));
    return all;
  }

  const SEA = 0.3,
    H = 0.42;
  const VS = `#version 300 es
  layout(location=0) in vec2 g; layout(location=1) in vec3 a; layout(location=2) in vec2 n;
  uniform mat4 m; out vec3 v,w; out vec2 k;
  void main(){ v=a; k=n; w=vec3(g.x,max(a.x,.3)*${H},g.y); gl_Position=m*vec4(w,1.); }`;
  /* the open sea around the land, all the way to the horizon */
  const SEA_VS = `#version 300 es
  layout(location=0) in vec2 g; uniform mat4 m; out vec3 w;
  void main(){ w=vec3(g.x,${(SEA * H - 0.0012).toFixed(5)},g.y); gl_Position=m*vec4(w,1.); }`;
  /* trees: one small cone, drawn a few thousand times */
  const TREE_VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec4 at; layout(location=2) in float lit;
  uniform mat4 m; out vec3 n; out float s,y;
  void main(){ n=vec3(p.x,.45,p.z); s=lit; y=p.y; gl_Position=m*vec4(at.xyz+p*vec3(.36,1.,.36)*at.w,1.); }`;
  const FS_HEAD = `#version 300 es
  precision highp float; out vec4 o;
  uniform vec3 eye,L,disc,rose,sun,amb,deep,shallow,low,mid,lens; uniform vec2 ext,res; uniform float t,c,ir,neg,px;
  uniform highp sampler2D relief; uniform sampler2D grain;
  vec3 C(int h){ return pow(vec3(h>>16&255,h>>8&255,h&255)/255.,vec3(2.2)); }
  vec4 show(vec3 v){ return vec4(pow(v/(1.+v*.18),vec3(1./2.2)),1.); }
  /* inside the ink circle, but not under the lens that brings the colours back */
  bool inked(){ return length(gl_FragCoord.xy-res*.5)<ir && length(gl_FragCoord.xy-lens.xy)>lens.z; }
  float noise(vec2 p){ return texture(grain,(p+.5)/128.).r; }
  float high(vec2 p){ vec2 n=vec2(textureSize(relief,0)); return texture(relief,((p/ext*.5+.5)*(n-1.)+.5)/n).r; }
  /* the sea mirrors the sky and the mountains, more so the flatter you look at it */
  vec3 water(vec3 p,float h,float lit){
    vec3 E=normalize(eye-p); float r=length(p-eye);
    vec2 a=p.xz*vec2(26.,52.)+vec2(t*.22,t*.3), b=p.xz*vec2(71.,150.)+vec2(-t*.3,t*.42);
    vec2 w=vec2(noise(a)-.5,noise(a+37.)-.5)*.10+vec2(noise(b)-.5,noise(b+11.)-.5)*.07;
    vec3 N=normalize(vec3(w.x,1.,w.y)*vec3(mix(smoothstep(7.,.4,r),.7,c),1.,mix(smoothstep(7.,.4,r),.7,c)));
    vec3 R=reflect(-E,N); R.y=abs(R.y)+.004;
    float F=.02+.9*pow(1.-clamp(dot(E,N),0.,1.),4.);
    vec3 sky=mix(mix(low,rose,smoothstep(.0,.2,R.y)),mid,smoothstep(.14,.6,R.y));
    if(c<.7){ vec3 q=p; float s=.018;
      for(int i=0;i<12;i++){ q+=R*s; s*=1.31;
        if(abs(q.x)>ext.x||abs(q.z)>ext.y) break;
        float g=high(q.xz); if(g>.31&&g*${H}>q.y){ sky=mix(sky,C(0x4a4a3c)*(sun*.16+amb*1.3),.86*(1.-c)); break; } } }
    vec3 col=mix(mix(shallow,deep,smoothstep(0.,.8,(.3-h)/.2))*(.72+.28*lit),sky,F);
    /* the path of light under the sun, or its glitter from above */
    vec3 G=normalize(mix(disc,L,c)+E);
    col+=sun*(pow(max(dot(normalize(N*vec3(1.6,1.,1.)),G),0.),mix(130.,420.,c))*.75+pow(max(dot(N,G),0.),1400.)*1.2)*mix(1.,.13*lit,c);
    return col;
  }`;
  const FS = FS_HEAD + `
  in vec3 v,w; in vec2 k;
  void main(){
    float h=v.x; vec3 N=normalize(vec3(-k.x*${H},1.,-k.y*${H}));
    float e=fract(h/.05), f=fwidth(h/.05), edge=min(e,1.-e)/max(f,1e-4);
    if(inked()){
      vec2 d=smoothstep(ext,ext*.86,abs(w.xz)); float r=length(w-eye);
      float dark=1.-clamp(max(dot(N,L),0.)*v.y*1.25+.12,0.,1.), hatch=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(5.*px))-.5)*2.;
      float g=(1.-smoothstep(px*.55,px*1.25,edge))*smoothstep(.9,.4,f);
      float i=h<.3?g*.28:max(g,(1.-smoothstep(dark*.62-.12,dark*.62+.12,hatch))*.8*step(.08,dark));
      float shore=1.-smoothstep(px*.9,px*1.8,abs(h-.3)/max(fwidth(h),1e-5)); i=max(i,shore)*mix(1.,1.-smoothstep(1.6,3.6,r)*.75,1.-c);
      if(h<.3) i*=d.x*d.y;
      o=vec4(vec3(neg>.5?i:1.-i),1.); return;
    }
    float line=(1.-smoothstep(0.,1.3,edge))*smoothstep(.7,.25,f);
    if(h<.3){
      vec3 col=water(w,h,v.y); vec2 d=smoothstep(ext,ext*.8,abs(w.xz));
      col+=line*shallow*.16*c*d.x*d.y;
      float q=(.3-h)/.2, surf=noise(w.xz*90.+t*.12);
      /* two lines of foam that breathe in and out on the beach */
      float wave=smoothstep(.55,1.,sin(q*62.-t*.8+surf*3.))*smoothstep(.14,.02,q)*step(.35,surf);
      o=show(mix(col,(sun*.42*v.y+amb*1.6),max(.75*(1.-smoothstep(0.,.018,q)),wave*.5))); return;
    }
    float a=noise(w.xz*34.), b=noise(w.xz*120.), y=h+(a-.5)*.05+(b-.5)*.02, steep=1.-N.y;
    vec3 s=mix(C(0xe6c68c),C(0xa3a052),smoothstep(.312,.345,y));
    s=mix(s,C(0x5f8a3f),smoothstep(.35,.42,y)); s=mix(s,C(0x3c6b3a),smoothstep(.44,.54,y));
    vec3 rock=mix(C(0x9c6f58),C(0x74626c),smoothstep(.58,.76,y))*(.82+.36*b);
    s=mix(s,rock,max(smoothstep(.6,.69,y),smoothstep(.36,.56,steep+(b-.5)*.1)*smoothstep(.36,.44,y)));
    s=mix(s,C(0xfff2e6),smoothstep(.79,.85,y)*smoothstep(.62,.36,steep));
    N=normalize(N+vec3(a-.5,0.,noise(w.xz*34.+50.)-.5)*.38+vec3(b-.5,0.,noise(w.xz*120.+50.)-.5)*.28);
    float cloud=1.-.42*c*smoothstep(.52,.72,noise(w.xz*1.7+vec2(t*.018,t*.006))*.65+noise(w.xz*4.3+t*.02)*.35);
    vec3 col=s*(sun*max(dot(N,L),0.)*v.y*cloud+amb*(1.-clamp(v.z*5.,-.25,.8))*(.75+.25*N.y));
    o=show(col*(1.-mix(.06,.2,c)*line));
  }`;
  const SEA_FS = FS_HEAD + `
  in vec3 w;
  void main(){ if(inked()) o=vec4(vec3(1.-neg),1.); else o=show(water(w,.08,1.)); }`;
  const TREE_FS = FS_HEAD + `
  in vec3 n; in float s,y;
  void main(){ float l=max(dot(normalize(n),L),0.);
    if(inked()){ o=vec4(vec3(l>.42?1.-neg:neg),1.); return; }
    o=show(mix(C(0x23482f),C(0x4f7a3c),y)*(sun*l*s*1.15+amb*(.55+.6*y))); }`;
  const mul = (a, b) => {
    const o = new Float32Array(16);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k];
    return o;
  };
  const unit = (v) => {
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mix = (a, b, k) => a + (b - a) * k,
    ease = (k) => k * k * (3 - 2 * k),
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* The shader above, worked out one pixel at a time in JavaScript. Slower, so it draws fewer pixels while moving. */
  function flat(g, { NX, NZ, X, Z, h, data, ST, gx, gz, grain }) {
    const V = NX * NZ,
      sm = (a, b, v) => {
        const k = clamp((v - a) / (b - a), 0, 1);
        return k * k * (3 - 2 * k);
      },
      lin = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => (x / 255) ** 2.2),
      N = 1024,
      rock = new Float32Array(N * 3),
      sea = new Float32Array(N * 3),
      tone = new Uint8ClampedArray(4096);
    /* colour by height, and the curve from light to screen, looked up instead of worked out */
    const steps = [
      [0xa3a052, 0.312, 0.345],
      [0x5f8a3f, 0.35, 0.42],
      [0x3c6b3a, 0.44, 0.54],
      [0x9c6f58, 0.57, 0.65],
      [0x74626c, 0.66, 0.76],
      [0xfff2e6, 0.79, 0.85],
    ];
    for (let i = 0; i < 4096; i++) {
      const v = i / 1024;
      tone[i] = 255 * (v / (1 + v * 0.18)) ** (1 / 2.2);
    }
    const rough = new Float32Array(V);
    for (let p = 0; p < V; p++) rough[p] = 0.86 + 0.28 * Math.abs(Math.sin(p * 12.9898) * 43758.5453 % 1);
    /* light, shade and shadow at each point: worked out again when the land or the hour changes */
    const sunny = new Float32Array(V),
      shade = new Float32Array(V),
      lit = new Float32Array(V),
      see = new Float32Array(V);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++)
        see[j * NX + i] = (1 - sm(X * 0.86, X, Math.abs(gx(i)))) * (1 - sm(Z * 0.86, Z, Math.abs(gz(j))));
    const refresh = (tint) => {
      const L = tint.L;
      for (let i = 0; i < N; i++) {
        const y = i / (N - 1);
        let b = lin(0xe6c68c);
        for (const [c, from, to] of steps) b = b.map((v, k) => mix(v, lin(c)[k], sm(from, to, y)));
        const q = (SEA - y) / 0.2;
        for (let k = 0; k < 3; k++) {
          rock[i * 3 + k] = b[k];
          sea[i * 3 + k] = mix(tint.shallow[k], tint.deep[k], sm(0, 0.8, q));
        }
      }
      for (let p = 0; p < V; p++) {
        const a = -data[p * ST + 3] * H,
          b = -data[p * ST + 4] * H;
        lit[p] = data[p * ST + 1];
        sunny[p] = (Math.max(0, a * L[0] + L[1] + b * L[2]) / Math.hypot(a, 1, b)) * lit[p] * rough[p];
        shade[p] = 1 - clamp(data[p * ST + 2] * 5, -0.25, 0.8);
      }
    };
    const px = new Float32Array(V),
      py = new Float32Array(V),
      pw = new Float32Array(V),
      far = new Float32Array(V),
      gloss = new Float32Array(V);
    let W = 0,
      HH = 0,
      img,
      out,
      deep,
      seen = -1;
    return ({ m, eye, c, radius, neg, lens, tint, version, rays }) => {
      if (seen !== version) {
        seen = version;
        refresh(tint);
      }
      const cv = g.canvas;
      if (cv.width !== W || cv.height !== HH || !img) {
        W = cv.width;
        HH = cv.height;
        img = g.createImageData(W, HH);
        out = img.data;
        deep = new Float32Array(W * HH);
      }
      deep.fill(0);
      const d = W / cv.clientWidth,
        ir = (radius * d) ** 2,
        [lx, ly, lr] = [lens[0] * d, lens[1] * d, (lens[2] * d) ** 2],
        inked = (x, y) =>
          (x - W / 2) ** 2 + (y - HH / 2) ** 2 < ir && (x - lx) ** 2 + (y - ly) ** 2 >= lr,
        step = W * HH < 45e4 ? 2 : 1;
      for (let j = 0; j < NZ; j += step)
        for (let i = 0; i < NX; i += step) {
          const p = j * NX + i,
            x = gx(i),
            z = gz(j),
            y = Math.max(h[p], SEA) * H,
            w = m[3] * x + m[7] * y + m[11] * z + m[15],
            r = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
          pw[p] = w > 0.05 ? 1 / w : 0;
          px[p] = (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * W;
          py[p] = ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * HH;
          far[p] = sm(1.6, 3.6, r) * 0.75 * (1 - c);
          gloss[p] = 0.02 + 0.98 * (1 - clamp((eye[1] - y) / r, 0, 1)) ** 4;
        }
      const { sun, amb, low, mid, rose, shallow } = tint;
      const triangle = (a, b, e) => {
        if (!pw[a] || !pw[b] || !pw[e]) return;
        const ax = px[a],
          ay = py[a],
          bx = px[b],
          by = py[b],
          ex = px[e],
          ey = py[e],
          x0 = Math.max(0, Math.ceil(Math.min(ax, bx, ex) - 0.5)),
          x1 = Math.min(W - 1, Math.floor(Math.max(ax, bx, ex) - 0.5)),
          y0 = Math.max(0, Math.ceil(Math.min(ay, by, ey) - 0.5)),
          y1 = Math.min(HH - 1, Math.floor(Math.max(ay, by, ey) - 0.5));
        if (x0 > x1 || y0 > y1) return;
        const area = (bx - ax) * (ey - ay) - (ex - ax) * (by - ay);
        if (!area) return;
        const s = 1 / area,
          /* how fast the height changes from one pixel to the next: keeps the contour lines even */
          hx = ((h[b] - h[a]) * (ey - ay) - (h[e] - h[a]) * (by - ay)) * s,
          hy = ((h[e] - h[a]) * (bx - ax) - (h[b] - h[a]) * (ex - ax)) * s,
          fh = Math.abs(hx) + Math.abs(hy) + 1e-5,
          f = fh / 0.05,
          soft = 1 - sm(0.25, 0.7, f);
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const X0 = x + 0.5,
              Y0 = y + 0.5,
              v = ((X0 - ax) * (ey - ay) - (ex - ax) * (Y0 - ay)) * s,
              w = ((bx - ax) * (Y0 - ay) - (X0 - ax) * (by - ay)) * s,
              u = 1 - v - w;
            if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
            const o = y * W + x,
              near = u * pw[a] + v * pw[b] + w * pw[e];
            if (near <= deep[o]) continue;
            deep[o] = near;
            const t = u * h[a] + v * h[b] + w * h[e],
              under = t < SEA,
              k = o * 4,
              cut = t / 0.05,
              part = cut - Math.floor(cut),
              edge = Math.min(part, 1 - part) / f,
              S = u * sunny[a] + v * sunny[b] + w * sunny[e];
            if (inked(X0, Y0)) {
              const line = (1 - sm(d * 0.55, d * 1.25, edge)) * (1 - sm(0.4, 0.9, f));
              let ink;
              if (under) ink = line * 0.28;
              else {
                const dark = clamp(0.88 - S * 1.25, 0, 1),
                  r = (X0 + HH - Y0) / (5 * d),
                  hatch = Math.abs(r - Math.floor(r) - 0.5) * 2;
                ink = dark < 0.08 ? line : Math.max(line, (1 - sm(dark * 0.62 - 0.12, dark * 0.62 + 0.12, hatch)) * 0.8);
              }
              ink = Math.max(ink, 1 - sm(d * 0.9, d * 1.8, Math.abs(t - SEA) / fh));
              ink *= 1 - (u * far[a] + v * far[b] + w * far[e]);
              if (under) ink *= u * see[a] + v * see[b] + w * see[e];
              out[k] = out[k + 1] = out[k + 2] = 255 * (neg ? ink : 1 - ink);
              out[k + 3] = 255;
              continue;
            }
            const line = (1 - sm(0, 1.3, edge)) * soft,
              q = ((clamp(under ? t : t + u * grain[a] + v * grain[b] + w * grain[e], under ? 0 : SEA + 0.004, 1) * (N - 1)) | 0) * 3,
              D = u * shade[a] + v * shade[b] + w * shade[e],
              G = under ? u * gloss[a] + v * gloss[b] + w * gloss[e] : 0,
              K = under ? 0.55 + 0.45 * (u * lit[a] + v * lit[b] + w * lit[e]) : 1 - (0.06 + 0.14 * c) * line,
              foam = under ? 0.75 * (1 - sm(0, 0.018, (SEA - t) / 0.2)) : 0;
            for (let i = 0; i < 3; i++) {
              const col = under
                ? mix(
                    mix(sea[q + i] * K + line * shallow[i] * 0.16 * c, mix((rose[i] + mid[i]) / 2, low[i], G), G * 0.88),
                    sun[i] * 0.42 + amb[i] * 1.6,
                    foam,
                  )
                : rock[q + i] * (sun[i] * S + amb[i] * D) * K;
              out[k + i] = tone[Math.min(4095, (col * 1024) | 0)];
            }
            out[k + 3] = 255;
          }
      };
      for (let j = 0; j + step < NZ; j += step)
        for (let i = 0; i + step < NX; i += step) {
          const a = j * NX + i,
            b = a + step * NX;
          triangle(a, b, a + step);
          triangle(a + step, b, b + step);
        }
      /* whatever the land left open is sea below the horizon and sky above it */
      const paper = neg ? 0 : 255;
      for (let y = 0, o = 0; y < HH; y++) {
        const dive = rays(((y + 0.5) / HH) * cv.clientHeight),
          G = 0.02 + 0.98 * (1 - clamp(dive, 0, 1)) ** 4,
          water = [0, 1, 2].map(
            (i) => tone[Math.min(4095, (mix(tint.deep[i], mix((rose[i] + mid[i]) / 2, low[i], G), G * 0.88) * 1024) | 0)],
          );
        for (let x = 0; x < W; x++, o++) {
          if (deep[o]) continue;
          const k = o * 4;
          if (dive <= 0) out[k + 3] = 0;
          else {
            const flat = inked(x + 0.5, y + 0.5);
            out[k] = flat ? paper : water[0];
            out[k + 1] = flat ? paper : water[1];
            out[k + 2] = flat ? paper : water[2];
            out[k + 3] = 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
    };
  }

  /* The hours of the day on the map: where the sun stands, its colour, the shade, the sea and the sky. */
  const DAY = [
    [0, [0.75, 0.34, -0.5], [1.55, 1.05, 0.9], [0.34, 0.33, 0.5], 0x1d4a78, 0x6db4bf, [0x4f78b8, 0x9d9fd0, 0xf0b3b4, 0xffe3bd], 0, [0.1, 0.06]],
    [0.36, [0.25, 1, -0.4], [1.8, 1.68, 1.45], [0.4, 0.47, 0.58], 0x0d4a80, 0x3fb9bf, [0x2a78c0, 0x64a9de, 0xb0d8f0, 0xe4f2f4], 0, [0, 0.9]],
    [0.7, [-0.7, 0.4, -0.52], [2.25, 1.3, 0.72], [0.27, 0.25, 0.46], 0x17336b, 0x3f9dae, [0x2b1d63, 0x7b3f98, 0xe85f7c, 0xffb765], 0, [0, 0.07]],
    [0.86, [-0.75, 0.2, -0.6], [1.6, 0.62, 0.42], [0.24, 0.2, 0.42], 0x15194a, 0x54569a, [0x140f36, 0x47286c, 0xa8406c, 0xf47c4e], 0.35, [0, 0.004]],
    [1, [-0.35, 0.62, -0.6], [0.34, 0.44, 0.74], [0.07, 0.09, 0.19], 0x060d28, 0x1c3a66, [0x02040d, 0x090f2e, 0x17224f, 0x34416f], 1, [0.13, 0.1]],
  ];
  function hourOf(k) {
    const i = clamp(DAY.findIndex((d) => d[0] >= k), 1, DAY.length - 1),
      [a, b] = [DAY[i - 1], DAY[i]],
      u = (k - a[0]) / (b[0] - a[0]),
      hex = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255],
      three = (p, q) => p.map((v, n) => mix(v, q[n], u)),
      colour = (p, q) => three(hex(p), hex(q)),
      light = (c) => c.map((v) => (v / 255) ** 2.2),
      sky = a[6].map((c, n) => colour(c, b[6][n])),
      deep = colour(a[4], b[4]);
    return {
      L: unit(three(a[1], b[1])),
      sun: three(a[2], b[2]),
      amb: three(a[3], b[3]),
      deep: light(deep),
      shallow: light(colour(a[5], b[5])),
      low: light(sky[3]),
      rose: light(sky[2]),
      mid: light(sky[1]),
      night: mix(a[7], b[7], u),
      disc: unit([mix(a[8][0], b[8][0], u), mix(a[8][1], b[8][1], u), -1]),
      css: [...sky, deep].map((c) => `rgb(${c.map(Math.round)})`),
    };
  }

  function start({ canvas, overlay, labels: box, projects, fields, ids, calm, onPick, onView, onHover, onHour }) {
    let still = calm;
    const phone = innerWidth < 760 && innerHeight > 480,
      slim = phone || innerWidth < innerHeight * 0.8,
      X = slim ? 0.86 : 1.75,
      Z = slim ? 1.5 : 1;
    const NX = slim ? 128 : 300,
      NZ = slim ? 222 : 172,
      V = NX * NZ,
      ST = 5;
    const place = layout(projects, X, Z, slim),
      edges = links(projects),
      noise = makeNoise(42);

    /* height */
    const gx = (i) => ((i / (NX - 1)) * 2 - 1) * X,
      gz = (j) => ((j / (NZ - 1)) * 2 - 1) * Z,
      h = new Float32Array(V),
      cell = (2 * X) / (NX - 1),
      data = new Float32Array(V * ST),
      K = projects.length,
      /* what each project adds to the land, so mountains can rise and sink on their own */
      mass = projects.map(() => new Float32Array(V)),
      point = projects.map(() => new Float32Array(V)),
      rough = new Float32Array(V),
      solid = new Float32Array(V),
      sharp = new Float32Array(V),
      grow = projects.map(() => 1),
      grown = projects.map(() => 1);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x = gx(i),
          z = gz(j),
          v = j * NX + i,
          wx = x + noise(x * 2.6 + 9, z * 2.6, 3) * 0.16,
          wz = z + noise(x * 2.6, z * 2.6 + 31, 3) * 0.16;
        rough[v] = noise(x * 3 + 4, z * 3 + 7, 6) * 0.5 + 0.5;
        for (let k = 0; k < K; k++) {
          const [a, b] = place[k];
          mass[k][v] = (0.35 + projects[k].size) * Math.exp(-((wx - a) ** 2 + (wz - b) ** 2) / 0.036);
          point[k][v] = projects[k].size ** 1.4 * Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 0.0105);
        }
      }
    const top = (i, j) => solid[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)];
    /* the shape of the land, for the mountains as high as they are now */
    const shape = () => {
      const m = new Float32Array(V),
        peak = new Float32Array(V);
      for (let k = 0; k < K; k++) {
        const g = grow[k],
          a = mass[k],
          b = point[k];
        if (g < 0.002) continue;
        for (let v = 0; v < V; v++) {
          m[v] += a[v] * g;
          const q = b[v] * g;
          if (q > peak[v]) peak[v] = q;
        }
      }
      for (let v = 0; v < V; v++) {
        const n = rough[v],
          y = 0.08 + (1 - Math.exp(-1.5 * m[v])) * (0.2 + 0.42 * n) + peak[v] * (0.34 + 0.24 * n);
        h[v] = y > 1 ? 1 : y;
        solid[v] = h[v] > SEA ? h[v] : SEA;
      }
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const v = j * NX + i,
            c = solid[v];
          data[v * ST] = h[v];
          data[v * ST + 2] =
            (top(i + 4, j) + top(i - 4, j) + top(i, j + 4) + top(i, j - 4) + top(i + 3, j + 3) + top(i - 3, j + 3) + top(i + 3, j - 3) + top(i - 3, j - 3)) / 8 - c;
          data[v * ST + 3] = (top(i + 1, j) - top(i - 1, j)) / (2 * cell);
          data[v * ST + 4] = (top(i, j + 1) - top(i, j - 1)) / (2 * cell);
        }
    };
    /* shadows: walk from each point towards the sun and see what stands in the way */
    const shadow = () => {
      const [a, b, c] = tint.L,
        flat = Math.hypot(a, c),
        climb = (b / flat / H) * 0.94 * cell,
        far = Math.min(90, Math.ceil(0.72 / climb));
      const di = [],
        dj = [];
      for (let k = 1; k < far; k++) {
        di.push(Math.round((a / flat) * k));
        dj.push(Math.round((c / flat) * k));
      }
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const v = j * NX + i,
            y = solid[v];
          let lit = 1;
          for (let k = 0; k < di.length; k++) {
            const u = i + di[k],
              w = j + dj[k],
              sky = y + (k + 1) * climb;
            if (sky > 1 || u < 0 || w < 0 || u >= NX || w >= NZ) break;
            const over = solid[w * NX + u] - sky;
            if (over > 0) {
              lit = Math.min(lit, 1 - over * 34);
              if (lit <= 0) {
                lit = 0;
                break;
              }
            }
          }
          sharp[v] = lit;
        }
      /* soft edges */
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const v = j * NX + i;
          data[v * ST + 1] =
            i && j && i < NX - 1 && j < NZ - 1
              ? (sharp[v] * 4 + (sharp[v - 1] + sharp[v + 1] + sharp[v - NX] + sharp[v + NX]) * 2 + sharp[v - NX - 1] + sharp[v - NX + 1] + sharp[v + NX - 1] + sharp[v + NX + 1]) / 16
              : sharp[v];
        }
    };
    let hour = 0.7,
      tint = hourOf(hour),
      version = 0;
    shape();
    shadow();
    /* woods on the green slopes, thicker in some places than others */
    const woods = (() => {
      const spots = [],
        rand = (n) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;
      for (let n = 0; n < 60000 && spots.length < (slim ? 3200 : 8000); n++) {
        const x = (rand(n) * 2 - 1) * X,
          z = (rand(n + 0.5) * 2 - 1) * Z;
        if (noise(x * 5 + 60, z * 5, 2) > rand(n + 0.25) * 0.8 - 0.1) 
          spots.push([x, z, 0.011 + rand(n + 0.75) * 0.011]);
      }
      const at = new Float32Array(spots.length * 5);
      return {
        at,
        n: spots.length,
        plant() {
          spots.forEach(([x, z, size], n) => {
            const i = Math.round(((x / X + 1) / 2) * (NX - 1)),
              j = Math.round(((z / Z + 1) / 2) * (NZ - 1)),
              v = j * NX + i,
              y = h[v],
              steep = Math.hypot(data[v * ST + 3], data[v * ST + 4]) * H,
              fits = clamp(Math.min((y - 0.335) * 40, (0.6 - y) * 25, (0.95 - steep) * 5), 0, 1);
            at.set([x, ground(x, z) - 0.002, z, size * fits, data[v * ST + 1]], n * 5);
          });
        },
      };
    })();
    const ground = (x, z) => {
      const u = clamp(((x / X + 1) / 2) * (NX - 1), 0, NX - 1.01),
        v = clamp(((z / Z + 1) / 2) * (NZ - 1), 0, NZ - 1.01),
        i = u | 0,
        j = v | 0,
        a = u - i,
        b = v - j;
      return mix(mix(top(i, j), top(i + 1, j), a), mix(top(i, j + 1), top(i + 1, j + 1), a), b) * H;
    };

    woods.plant();
    /* two ways to paint the same land: the graphics card, or plain JavaScript where there is no 3D */
    const withCard = (gl) => {
      const program = (vs, fs) => {
        const p = gl.createProgram();
        [
          [gl.VERTEX_SHADER, vs],
          [gl.FRAGMENT_SHADER, fs],
        ].forEach(([t, s]) => {
          const x = gl.createShader(t);
          gl.shaderSource(x, s);
          gl.compileShader(x);
          gl.attachShader(p, x);
        });
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
        const u = {};
        return { p, u: (n) => (u[n] ??= gl.getUniformLocation(p, n)) };
      };
      const land = program(VS, FS),
        open = program(SEA_VS, SEA_FS),
        tree = program(TREE_VS, TREE_FS);
      if (!land || !open || !tree) return null;
      const grid = new Float32Array(V * 2),
        idx = new Uint32Array((NX - 1) * (NZ - 1) * 6);
      for (let i = 0; i < V; i++) {
        grid[i * 2] = gx(i % NX);
        grid[i * 2 + 1] = gz((i / NX) | 0);
      }
      let q = 0;
      for (let j = 0; j < NZ - 1; j++)
        for (let i = 0; i < NX - 1; i++) {
          const a = j * NX + i;
          idx.set([a, a + NX, a + 1, a + 1, a + NX, a + NX + 1], q);
          q += 6;
        }
      const buf = (d, t, m) => {
        const b = gl.createBuffer();
        gl.bindBuffer(t, b);
        gl.bufferData(t, d, m);
        return b;
      };
      const attr = (l, n, s, o) => {
        gl.enableVertexAttribArray(l);
        gl.vertexAttribPointer(l, n, gl.FLOAT, false, s, o);
      };
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      buf(grid, gl.ARRAY_BUFFER, gl.STATIC_DRAW);
      attr(0, 2, 0, 0);
      const live = buf(data, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
      attr(1, 3, 20, 0);
      attr(2, 2, 20, 12);
      buf(idx, gl.ELEMENT_ARRAY_BUFFER, gl.STATIC_DRAW);
      /* the sea is four strips around the land, so the two never fight for the same pixel */
      const wide = gl.createVertexArray(),
        F = 160,
        box = (a, b, c, d) => [a, b, c, b, c, d, a, b, c, d, a, d];
      gl.bindVertexArray(wide);
      buf(
        new Float32Array([
          ...box(-F, -F, F, -Z),
          ...box(-F, Z, F, F),
          ...box(-F, -Z, -X, Z),
          ...box(X, -Z, F, Z),
        ]),
        gl.ARRAY_BUFFER,
        gl.STATIC_DRAW,
      );
      attr(0, 2, 0, 0);
      const cone = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2,
          b = ((i + 1) / 6) * Math.PI * 2;
        cone.push(Math.cos(a), 0, Math.sin(a), Math.cos(b), 0, Math.sin(b), 0, 1, 0);
      }
      const forest = gl.createVertexArray();
      gl.bindVertexArray(forest);
      buf(new Float32Array(cone), gl.ARRAY_BUFFER, gl.STATIC_DRAW);
      attr(0, 3, 0, 0);
      const trunks = buf(woods.at, gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW);
      attr(1, 4, 20, 0);
      attr(2, 1, 20, 16);
      gl.vertexAttribDivisor(1, 1);
      gl.vertexAttribDivisor(2, 1);
      /* the heights once more as a picture, so the sea can look up what it mirrors */
      const relief = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, relief);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      /* and one of random grain, for ripples, rock and clouds */
      const grain = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, grain);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.R8,
        128,
        128,
        0,
        gl.RED,
        gl.UNSIGNED_BYTE,
        Uint8Array.from({ length: 16384 }, () => Math.random() * 256),
      );
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.activeTexture(gl.TEXTURE0);
      let seen = -1;
      return (v) => {
        if (seen !== version) {
          seen = version;
          gl.bindBuffer(gl.ARRAY_BUFFER, live);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
          gl.bindBuffer(gl.ARRAY_BUFFER, trunks);
          gl.bufferSubData(gl.ARRAY_BUFFER, 0, woods.at);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, NX, NZ, 0, gl.RED, gl.FLOAT, h);
        }
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        const d = canvas.width / canvas.clientWidth;
        for (const p of [land, tree, open]) {
          gl.useProgram(p.p);
          gl.uniformMatrix4fv(p.u("m"), false, v.m);
          gl.uniform1i(p.u("grain"), 1);
          gl.uniform1f(p.u("t"), (v.now / 1000) % 3600);
          gl.uniform1f(p.u("c"), v.c);
          gl.uniform3fv(p.u("eye"), v.eye);
          gl.uniform2f(p.u("ext"), X, Z);
          for (const k of ["L", "disc", "rose", "deep", "shallow", "low", "mid", "sun", "amb"]) gl.uniform3fv(p.u(k), tint[k]);
          gl.uniform1f(p.u("ir"), v.radius * d);
          gl.uniform3f(p.u("lens"), v.lens[0] * d, canvas.height - v.lens[1] * d, v.lens[2] * d);
          gl.uniform1f(p.u("neg"), v.neg);
          gl.uniform1f(p.u("px"), d);
          gl.uniform2f(p.u("res"), canvas.width, canvas.height);
          if (p === land) {
            gl.bindVertexArray(vao);
            gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
          } else if (p === tree) {
            gl.bindVertexArray(forest);
            gl.drawArraysInstanced(gl.TRIANGLES, 0, cone.length / 3, woods.n);
          } else {
            gl.bindVertexArray(wide);
            gl.drawArrays(gl.TRIANGLES, 0, 24);
          }
        }
      };
    };
    const withoutCard = (g) => flat(g, {
        NX,
        NZ,
        X,
        Z,
        h,
        data,
        ST,
        gx,
        gz,
        /* uneven ground, so the colours don't lie in stripes */
        grain: h.map((_, v) => noise(gx(v % NX) * 9, gz((v / NX) | 0) * 9 + 5, 3) * 0.075),
      });
    let painter = null,
      plain = false;
    const goPlain = () => {
      const fresh = canvas.cloneNode();
      canvas.replaceWith(fresh);
      canvas = fresh;
      plain = true;
      painter = withoutCard(canvas.getContext("2d", { willReadFrequently: true }));
    };
    const begin = () => {
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: (devicePixelRatio || 1) < 1.5,
        powerPreference: "high-performance",
        /* a computer that only pretends to have a graphics card is faster without it */
        failIfMajorPerformanceCaveat: true,
      });
      painter = gl && !gl.isContextLost() ? withCard(gl) : null;
      if (!painter) goPlain();
    };
    const P = slim ? 10 : 16,
      TR = 5;

    /* labels */
    const tags = projects.map((p, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = p.state;
      b.innerHTML = "<i></i><span></span>";
      b.lastChild.textContent = p.name;
      b.onclick = () => onPick(i);
      b.onpointerenter = () => {
        hover = i;
        aim(i);
        if (still) run();
      };
      b.onpointerleave = () => {
        hover = -1;
        onHover?.(-1);
        if (still) run();
      };
      b.onfocus = () => {
        hover = i;
        aim(i);
      };
      b.onblur = () => {
        hover = -1;
        onHover?.(-1);
      };
      box.append(b);
      return b;
    });
    const names = fields.map((f, k) => {
      const mine = place.filter((_, i) => projects[i].field === k),
        e = document.createElement("a");
      e.textContent = f;
      e.href = "#" + ids[k];
      box.append(e);
      const mx = mine.reduce((s, p) => s + p[0], 0) / mine.length,
        mz = slim ? Math.min(...mine.map((p) => p[1])) - 0.3 : Math.min(...mine.map((p) => p[1])) - 0.27;
      const wide = (n) => (Math.max(...mine.map((p) => p[n])) + Math.min(...mine.map((p) => p[n]))) / 2;
      return { e, mid: [wide(0), wide(1)], reach: Math.max(...mine.map((p) => Math.hypot(p[0] - wide(0), p[1] - wide(1)))), x: clamp(mx, -X * 0.7, X * 0.7), z: Math.max(-Z * (slim ? 1.04 : 0.95), mz) };
    });

    /* swarm: update rule of Particle.java, w 0.5, c1 = c2 = 1.5 */
    let target = 0,
      goal = place[0],
      hover = -1,
      chosen = -1,
      lights = null,
      rest = 0;
    const rnd = Math.random,
      bees = Array.from({ length: P }, () => {
        const p = [(rnd() - 0.5) * X, (rnd() - 0.5) * Z];
        return { p, from: [...p], v: [0, 0], best: [...p], f: -9 };
      });
    let gb = null,
      gf = -9;
    const fit = (p) => -Math.hypot(p[0] - goal[0], p[1] - goal[1]);
    function aim(i, spot) {
      if (i === target && gb && !spot) return;
      target = i;
      goal = spot || place[i];
      gb = null;
      gf = -9;
      bees.forEach((s) => {
        s.f = fit(s.p);
        s.best = [...s.p];
        s.v = [(rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25];
        if (s.f > gf) {
          gf = s.f;
          gb = [...s.p];
        }
      });
      rest = performance.now() + 5200;
    }
    const iterate = () =>
      bees.forEach((s) => {
        s.from = [...s.p];
        for (let d = 0; d < 2; d++) {
          const lim = d ? Z : X;
          s.v[d] = 0.5 * s.v[d] + 1.5 * rnd() * (s.best[d] - s.p[d]) + 1.5 * rnd() * (gb[d] - s.p[d]);
          s.p[d] = clamp(s.p[d] + s.v[d], -lim, lim) + (rnd() - 0.5) * 0.02;
        }
        const f = fit(s.p);
        if (f > s.f) {
          s.f = f;
          s.best = [...s.p];
        }
        if (f > gf) {
          gf = f;
          gb = [...s.p];
        }
      });
    aim(0);
    const gather = () => {
      for (let i = 0; i < 30; i++) iterate();
    };
    if (still) gather();

    /* camera */
    let W = 1,
      HH = 1,
      quality = 1,
      rise = 0,
      near = 0,
      mouse = 0,
      look = 0,
      spot = [...place[0]],
      side = 0,
      turn = 0,
      awake = 0,
      sway = 0;
    /* where the page wants the camera: see scene() */
    const want = {
        rise: 0,
        stop: -1,
        turn: 0,
        pan: 0,
        lift: slim ? 0.74 : 0.5,
        shift: 0.36,
        drop: 0,
        ink: 0,
        neg: 0,
        quiet: false,
        /* the island this part of the page stands in front of, or -1 */
        isle: -1,
        round: 0,
      },
      live = { pan: 0, lift: want.lift, shift: 0.36, drop: 0, ink: 0, round: 0 };
    /* how far a visitor has turned and tilted the land by hand */
    const hand = { yaw: 0, tip: 0, toYaw: 0, toTip: 0 },
      /* the lens that brings the colours back, in pixels */
      lens = [0, 0, 0],
      low0 = [0, 0, 0],
      at0 = [0, 0, 0];
    let pointer = null,
      ripple = null;
    const focus = () => (chosen >= 0 ? chosen : want.stop);
    const ctx = overlay.getContext("2d");
    /* label widths are read once, because reading them while moving labels forces a new layout every time */
    let tall = 30,
      widths = [],
      nameWidths = [];
    const measure = () => {
      widths = tags.map((t) => t.lastChild.offsetWidth);
      tall = tags[0].lastChild.offsetHeight || 30;
      nameWidths = names.map((d) => d.e.offsetWidth);
    };
    document.fonts?.ready.then(() => {
      measure();
      redraw = true;
    });
    const size = () => {
      const r = overlay.getBoundingClientRect(),
        d = plain
          ? Math.min(1, Math.sqrt(8e5 / (r.width * r.height))) * quality
          : Math.min(devicePixelRatio || 1, r.width > 1500 ? 1.25 : 1.5) * quality;
      W = r.width;
      HH = r.height;
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(HH * d);
      const o = Math.min(devicePixelRatio || 1, 1.5);
      overlay.width = Math.round(W * o);
      overlay.height = Math.round(HH * o);
      ctx.setTransform(o, 0, 0, o, 0, 0);
      measure();
    };
    addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType === "mouse") {
          mouse = e.clientX / innerWidth - 0.5;
          awake = performance.now();
          pointer = { x: e.clientX, y: e.clientY, t: awake };
        }
      },
      { passive: true },
    );

    const HOT = getComputedStyle(document.documentElement).getPropertyValue("--hot").trim();

    let lastView = null,
      snap = true,
      inkWas = -1,
      negWas = 0,
      last = 0,
      before = 0,
      slow = 0,
      count = 0,
      resize = false,
      redraw = true,
      moved = 0,
      moveQuality = 1,
      old = new Float32Array(16),
      state = "",
      viewWas = "";
    const sharpness = (q) => {
      if (quality !== q) {
        quality = q;
        size();
        redraw = true;
      }
    };
    const relight = () => {
      shadow();
      woods.plant();
      version++;
      redraw = true;
    };
    const reshape = () => {
      shape();
      relight();
    };
    const lamps = place.flatMap(([a, b], of) =>
      Array.from({ length: slim ? 7 : 11 }, (_, n) => {
        const u = of * 9.7 + n * 2.4,
          d = 0.07 + 0.11 * (Math.abs(Math.sin(u * 5.3 + 1) * 7919) % 1);
        return { of, x: a + Math.cos(u) * d, z: b + Math.sin(u) * d };
      }),
    );
    /* the sea keeps moving while nothing else does, as long as the graphics card finds that easy */
    let lensMoves = false,
      breath = !still,
      lazy = 0;
    const settledInk = () => live.ink > 0.98 || plain || still;
    function frame(now) {
      const raw = now - before,
        dt = Math.min(60, raw);
      before = now;
      if (resize) {
        resize = false;
        size();
        redraw = true;
      }
      const go = still ? 1 : 1 - Math.exp(-dt * 0.0075);
      const slowGo = still ? 1 : go * 0.42,
        f0 = focus();
      rise += (want.rise - rise) * (still ? 1 : 1 - Math.exp(-dt * (want.rise < rise - 0.3 ? 0.004 : 0.012)));
      near += ((f0 >= 0 ? 1 : 0) - near) * go * 0.6;
      if (f0 >= 0) {
        if (near < 0.03) spot = [...place[f0]];
        spot = spot.map((v, i) => v + (place[f0][i] - v) * slowGo);
      }
      hand.yaw += (hand.toYaw - hand.yaw) * Math.min(1, go * 1.6);
      hand.tip += (hand.toTip - hand.tip) * Math.min(1, go * 1.6);
      /* mountains rise or sink towards the height they should have */
      if (grow.some((g, k) => Math.abs(grown[k] - g) > 0.004)) {
        for (let k = 0; k < K; k++) grow[k] = Math.abs(grown[k] - grow[k]) < 0.006 ? grown[k] : mix(grow[k], grown[k], still ? 1 : go * 0.8);
        reshape();
      }
      side += ((chosen >= 0 ? 0.42 : want.stop >= 0 ? -0.4 : side) - side) * go * 0.6;
      turn += (want.turn - turn) * slowGo;
      for (const k in live) live[k] += (want[k] - live[k]) * slowGo;
      look += (mouse - look) * go * 0.5;
      if (now - awake < 6000) sway += dt;
      if (snap) {
        rise = want.rise;
        near = 0;
        for (const k in live) live[k] = want[k];
        redraw = true;
      }
      if (Math.abs(live.ink - inkWas) > 0.0005 || want.neg !== negWas) {
        inkWas = live.ink;
        negWas = want.neg;
        redraw = true;
      }
      const radius = live.ink * Math.hypot(W, HH) * 0.51,
        inside = (a, b) => Math.hypot(a - W / 2, b - HH / 2) < radius,
        PEN = want.neg ? "#fff" : "#000";
      const c = ease(rise),
        n = ease(near),
        up = c * (1 - n);

      const fov = ((slim ? 50 : 40) * Math.PI) / 180,
        tan = Math.tan(fov / 2),
        asp = W / HH;
      const swing = still || plain ? 0 : Math.sin(sway * 0.00006) * 0.12 + look * 0.22,
        isle = want.isle >= 0 ? names[want.isle] : null;
      const far = Math.max((Z * (slim ? 1.13 : 1.16)) / tan, (X * 1.02) / (tan * asp));
      /* the low view: the opening shore, or a flight around one island */
      let low = slim
          ? [swing * 1.4 + live.pan * 0.4, live.lift, Z + 0.42]
          : [-0.12 + swing * 2.2 + live.pan, live.lift, Z + 0.5],
        lowAt = [slim ? 0 : -0.06 + live.pan * 0.45, 0.12, slim ? 0.35 : 0.05];
      if (isle) {
        const a = live.round + swing * 0.5,
          d = isle.reach + (slim ? 1.02 : 0.86);
        lowAt = [isle.mid[0], 0.1, isle.mid[1]];
        low = [lowAt[0] + Math.sin(a) * d, slim ? 0.42 : 0.3, lowAt[2] + Math.cos(a) * d];
      }
      const follow = snap ? 1 : Math.min(1, slowGo * 1.4);
      for (let i = 0; i < 3; i++) {
        low0[i] += (low[i] - low0[i]) * follow;
        at0[i] += (lowAt[i] - at0[i]) * follow;
      }
      snap = false;
      const spin = (from, about, a) => {
          const [p, q] = [from[0] - about[0], from[2] - about[2]];
          return [about[0] + p * Math.cos(a) + q * Math.sin(a), from[1], about[2] + q * Math.cos(a) - p * Math.sin(a)];
        },
        lean = 1.37 - hand.tip,
        away = far * (1 - hand.tip * 0.16),
        topAt = [0, 0.1, slim ? 0.05 : 0.04],
        eyeL = spin(low0, at0, hand.yaw),
        eyeT = spin([0, topAt[1] + Math.sin(lean) * away, topAt[2] + Math.cos(lean) * away], topAt, hand.yaw);
      const eyeA = [mix(eyeL[0], eyeT[0], c), mix(eyeL[1], eyeT[1], c * c * 0.35 + c * 0.65), mix(eyeL[2], eyeT[2], c)],
        atA = at0.map((v, i) => mix(v, topAt[i], c));
      const orbit = turn + 0.4 + look * 0.5,
        gy = ground(spot[0], spot[1]),
        hop = f0 >= 0 ? Math.min(0.4, Math.hypot(spot[0] - place[f0][0], spot[1] - place[f0][1]) * 0.4) : 0;
      const eyeB = [spot[0] + Math.sin(orbit) * 0.62, gy + 0.3 + hop, spot[1] + Math.cos(orbit) * 0.62],
        atB = [spot[0], gy - 0.03, spot[1]];
      eyeB[1] = Math.max(eyeB[1], ground(eyeB[0], eyeB[2]) + 0.16);
      const eye = eyeA.map((v, i) => mix(v, eyeB[i], n)),
        at = atA.map((v, i) => mix(v, atB[i], n));
      const z = unit(eye.map((v, i) => v - at[i])),
        x = unit(cross([0, 1, 0], z)),
        y = cross(z, x),
        nr = 0.05,
        fr = 200,
        f = 1 / tan;
      const view = new Float32Array([
        x[0],
        y[0],
        z[0],
        0,
        x[1],
        y[1],
        z[1],
        0,
        x[2],
        y[2],
        z[2],
        0,
        -dot(x, eye),
        -dot(y, eye),
        -dot(z, eye),
        1,
      ]);
      const sx = slim ? 0 : side * n - live.shift * (1 - c) * (1 - n),
        sy = mix(slim ? 0.62 : 0.24, slim ? 0 : 0.03, c) * (1 - n) - (slim ? 0.5 * n : 0) + live.drop;
      const m = mul(
        new Float32Array([
          f / asp,
          0,
          0,
          0,
          0,
          f,
          0,
          0,
          sx,
          sy,
          (fr + nr) / (nr - fr),
          -1,
          0,
          0,
          (2 * fr * nr) / (nr - fr),
          0,
        ]),
        view,
      );

      lastView = { eye, x, y, z, f, asp, sx, sy };
      /* the land is drawn only when the camera moves; once it rests it is drawn one last time at full sharpness */
      const moving = m.some((v, i) => Math.abs(v - old[i]) > (plain ? 3e-3 : 1e-5));
      if (moving) {
        old = m;
        moved = now;
        if (!settled()) sharpness(moveQuality);
      } else if (now - moved > 200) sharpness(1);
      /* where the sky begins and where the sun stands, for the page behind the canvas */
      const over = z[1] / y[1],
        hz = ((1 - over * f + sy) / 2) * HH,
        [lx, ly, lz] = tint.disc,
        dirY = lx * y[0] + ly * y[1] + lz * y[2],
        side0 = x[0] * lx + x[2] * lz,
        ahead = z[0] * lx + z[1] * ly + z[2] * lz,
        sunX = ahead < -0.1 ? ((((f / asp) * side0) / -ahead - sx + 1) / 2) * W : -9999;
      const wide = isle && c < 0.5 && !still ? HH * (slim ? 0.15 : 0.21) : 0,
        fresh = pointer && now - pointer.t < 4000,
        eyeOn = fresh ? [pointer.x, pointer.y] : plain
            ? [W * 0.4, HH * 0.55]
            : [W * (0.5 + 0.2 * Math.sin(now * 0.0005)), HH * (0.55 + 0.1 * Math.sin(now * 0.0008 + 1))],
        lensGo = 1 - Math.exp(-dt * (fresh ? 0.014 : 0.003));
      const lensWas = [...lens];
      for (let i = 0; i < 2; i++) lens[i] += (eyeOn[i] - lens[i]) * lensGo;
      lens[2] = still ? 0 : lens[2] + (wide - lens[2]) * go * 0.5;
      lensMoves = lens.some((v, i) => Math.abs(v - lensWas[i]) > 0.06);
      if (lens[2] < 0.5) lens[2] = 0;
      const scene = moving || redraw || lensMoves || (breath && !settledInk());
      redraw = false;
      if (scene) {
        painter?.({
          m,
          eye,
          c: up,
          radius,
          neg: want.neg,
          now,
          lens,
          tint,
          version,
          rays(py) {
            const k = (1 - (2 * py) / HH + sy) / f,
              d = [0, 1, 2].map((i) => y[i] * k - z[i]);
            return -d[1] / Math.hypot(...d);
          },
        });
      }

      if (!still && now - last > 420) {
        last = now;
        iterate();
      }
      if (hover < 0 && f0 < 0 && now > rest) {
        let i = target;
        do i = (i + 1) % K;
        while ((want.isle >= 0 && projects[i].field !== want.isle) || (lights && !lights.has(i)));
        aim(i);
      }
      const project = (a, b, d) => {
        const w = m[3] * a + m[7] * b + m[11] * d + m[15];
        return [
          (((m[0] * a + m[4] * b + m[8] * d + m[12]) / w + 1) / 2) * W,
          ((1 - (m[1] * a + m[5] * b + m[9] * d + m[13]) / w) / 2) * HH,
          w,
        ];
      };

      /* routes */
      const on = hover >= 0 ? hover : f0,
        lit = (i) =>
          lights
            ? lights.has(i)
            : on < 0 || i === on || edges.some((e) => (e.a === on && e.b === i) || (e.b === on && e.a === i));
      ctx.clearRect(0, 0, W, HH);
      ctx.lineCap = "round";
      for (const e of edges) {
        const hot = lights ? lights.has(e.a) && lights.has(e.b) : on >= 0 && (e.a === on || e.b === on);
        if (!hot && !e.main) continue;
        let alpha = hot ? 0.95 : (lights || on >= 0 ? 0.16 : 0.62) * up;
        if (hot) alpha *= want.stop >= 0 && chosen < 0 ? 0.4 : mix(0.75, 1, c);
        if (lights && !hot) continue;
        if (isle && chosen < 0 && projects[e.a].field !== want.isle && projects[e.b].field !== want.isle) continue;
        if (alpha < 0.03) continue;
        const [a, b] = [place[e.a], place[e.b]],
          len = Math.hypot(a[0] - b[0], a[1] - b[1]),
          bend = 0.1 * ((e.a * 7 + e.b) % 2 ? 1 : -1);
        ctx.beginPath();
        let ok = true,
          mid = null;
        for (let s = 0; s <= 22; s++) {
          const u = s / 22,
            arc = Math.sin(u * Math.PI),
            px = mix(a[0], b[0], u) - (b[1] - a[1]) * arc * bend,
            pz = mix(a[1], b[1], u) + (b[0] - a[0]) * arc * bend,
            r = project(
              px,
              Math.max(mix(ground(...a), ground(...b), u) + arc * len * 0.16, ground(px, pz) + 0.015),
              pz,
            );
          if (r[2] < 0.06) {
            ok = false;
            break;
          }
          if (s === 11) mid = inside(r[0], r[1]);
          s ? ctx.lineTo(r[0], r[1]) : ctx.moveTo(r[0], r[1]);
        }
        if (!ok) continue;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = mid ? PEN : hot ? HOT : "#f7ebdf";
        ctx.lineWidth = hot ? 2.6 : 1.5;
        ctx.setLineDash(hot ? [] : [2, 6]);
        ctx.stroke();
      }
      /* lamps come on around the mountains when it gets dark */
      if (tint.night > 0.02 && live.ink < 0.98) {
        ctx.fillStyle = "#ffd48a";
        for (const q of lamps) {
          if (lights && !lights.has(q.of)) continue;
          const g = ground(q.x, q.z) + 0.004,
            r = project(q.x, g, q.z);
          if (r[2] < 0.06 || g < SEA * H + 0.006) continue;
          let hid = false;
          if (c < 0.6)
            for (let i = 1; i < 7 && !hid; i++)
              hid = ground(mix(q.x, eye[0], i / 9), mix(q.z, eye[2], i / 9)) > mix(g + 0.012, eye[1], i / 9);
          if (hid) continue;
          const R = clamp((HH * 0.0022) / r[2], 0.7, 2.2);
          ctx.globalAlpha = tint.night * 0.16;
          ctx.beginPath();
          ctx.arc(r[0], r[1], R * 4.5, 0, 7);
          ctx.fill();
          ctx.globalAlpha = tint.night;
          ctx.beginPath();
          ctx.arc(r[0], r[1], R, 0, 7);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      if (lens[2] > 2) {
        ctx.strokeStyle = PEN;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(lens[0], lens[1], lens[2], 0, 7);
        ctx.stroke();
      }
      /* a ring where someone pressed the land */
      if (ripple) {
        const a = (now - ripple.t) / 1100;
        if (a > 1) ripple = null;
        else {
          ctx.strokeStyle = HOT;
          ctx.setLineDash([]);
          for (const q of [a, a * 0.55]) {
            ctx.globalAlpha = (1 - a) * 0.9;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            for (let i = 0; i <= 40; i++) {
              const u = (i / 40) * Math.PI * 2,
                px = ripple.x + Math.cos(u) * q * 0.2,
                pz = ripple.z + Math.sin(u) * q * 0.2,
                r = project(px, ground(px, pz) + 0.006, pz);
              i ? ctx.lineTo(r[0], r[1]) : ctx.moveTo(r[0], r[1]);
            }
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }
      /* swarm */
      const k = still ? 1 : Math.min(1, (now - last) / 420);
      ctx.fillStyle = HOT;
      for (const s of bees)
        for (let j = 0; j < TR; j++) {
          const e = ease(Math.max(0, k - (TR - 1 - j) * 0.06)),
            a = mix(s.from[0], s.p[0], e),
            b = mix(s.from[1], s.p[1], e),
            g = ground(a, b) + 0.012,
            r = project(a, g, b);
          if (r[2] < 0.06) continue;
          if (!j) {
            s.behind = false;
            if (c < 0.6 || n > 0.3)
              for (let q = 1; q < 8 && !s.behind; q++) {
                const u = q / 12;
                s.behind = ground(mix(a, eye[0], u), mix(b, eye[2], u)) > mix(g + 0.02, eye[1], u);
              }
          }
          if (s.behind) break;
          ctx.fillStyle = inside(r[0], r[1]) ? PEN : HOT;
          ctx.globalAlpha = ((j + 1) / TR) ** 2 * 0.95;
          ctx.beginPath();
          ctx.arc(r[0], r[1], clamp((HH * 0.0075) / r[2], 1.8, 5) * (0.5 + (0.5 * (j + 1)) / TR), 0, 7);
          ctx.fill();
        }
      ctx.globalAlpha = 1;

      const now2 = [on, want.quiet, want.isle, onHover && hover, lights ? [...lights].join(" ") : "", c < 0.5 ? target : -1].join();
      if (!scene && now2 === state) return;
      state = now2;

      /* labels: bigger projects first, hide what overlaps or stands behind a mountain */
      const taken =
          up > 0.5
            ? names.map((d) => {
                const r = project(d.x, SEA * H, d.z),
                  w = nameWidths[names.indexOf(d)];
                return [r[0] - w / 2, r[1] - 16, w];
              })
            : [],
        order = projects
          .map((_, i) => i)
          .sort((a, b) => (b === on) - (a === on) || projects[b].size - projects[a].size);
      for (const i of order) {
        const [a, b] = place[i],
          g = ground(a, b),
          r = project(a, g, b),
          t = tags[i],
          pole = isle && chosen < 0 ? 14 : mix(slim ? 30 : 44, 9, c),
          w = widths[i],
          th = tall;
        let show =
          r[2] > 0.1 &&
          r[0] > 4 &&
          r[0] < W - 4 &&
          r[1] > 56 &&
          r[1] < HH - 4 &&
          !want.quiet &&
          !(lights && !lights.has(i)) &&
          !(isle && chosen < 0 && (projects[i].field !== want.isle || r[1] > HH * 0.72)) &&
          !(n > 0.3 && i !== f0) &&
          !(!isle && c < 0.4 && n < 0.3 && (slim ? r[1] < HH * 0.68 : r[0] < W * 0.45));
        if (show && c < 0.6 && i !== on)
          for (let s = 1; s < 14 && show; s++) {
            const u = s / 14;
            if (ground(mix(a, eye[0], u), mix(b, eye[2], u)) > mix(g + 0.05, eye[1], u)) show = false;
          }
        let left = clamp(r[0] - w / 2, 8, Math.max(8, W - w - 8)),
          y = r[1] - pole - th;
        /* never under the menu */
        if (c > 0.5 && y < 54) y = r[1] + 9;
        const hits = (l, tp) =>
          taken.some(
            (q) => l < q[0] + q[2] + 5 && l + w + 5 > q[0] && tp < q[1] + th + 3 && tp + th + 3 > q[1],
          );
        if (show && hits(left, y)) {
          const opts =
            c > 0.5
              ? [
                  [left, r[1] + 9],
                  [r[0] + 11, r[1] - 15],
                  [r[0] - w - 11, r[1] - 15],
                ]
              : [];
          const free = opts.find((p) => p[0] > 4 && p[0] + w < W - 4 && !hits(...p));
          if (free) [left, y] = free;
          else show = i === on;
        }
        if (show) taken.push([left, y, w]);
        t.style.opacity = show ? (lit(i) ? 1 : 0.3) : 0;
        t.style.pointerEvents = show ? "" : "none";
        t.classList.toggle("on", i === on || (on < 0 && i === target && c < 0.5));
        t.style.transform = `translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`;
        t.lastChild.style.transform = `translate(${(left - r[0]).toFixed(1)}px,${(y - r[1]).toFixed(1)}px)`;
        t.firstChild.style.height = Math.max(0, r[1] - y - th) + "px";
        if (i === hover && show && chosen < 0) onHover?.(i, left, y, w, th);
      }
      names.forEach((d) => {
        const r = project(d.x, SEA * H, d.z);
        const o = r[1] < 62 ? 0 : Math.max(0, up * 1.6 - 0.6);
        d.e.style.opacity = lights && ![...lights].some((i) => projects[i].field === names.indexOf(d)) ? o * 0.3 : o;
        d.e.style.pointerEvents = o > 0.5 && chosen < 0 && want.ink < 0.5 ? "" : "none";
        d.e.style.transform = `translate(-50%,-50%) translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`;
      });
      const v = [up, n, live.ink, hz / HH, sunX / W, lens[2] && lens[0], lens[2] && lens[1], lens[2], want.isle, tint.night].map((x) => (+x).toFixed(3)).join();
      if (v !== viewWas) {
        viewWas = v;
        onView?.(up, n, radius, { hz, sunX, sunY: ahead < -0.1 ? ((1 - (f * dirY) / -ahead + sy) / 2) * HH : -9999, lens, isle: want.isle });
      }
    }
    const settled = () => {
      const f = focus();
      return (
        Math.abs(want.rise - rise) < 0.002 &&
        Math.abs((f >= 0 ? 1 : 0) - near) < 0.01 &&
        Math.abs(mouse - look) < 0.02 &&
        Math.abs(want.turn - turn) < 0.004 &&
        Math.abs(hand.toYaw - hand.yaw) < 0.002 &&
        Math.abs(hand.toTip - hand.tip) < 0.002 &&
        grow.every((g, k) => g === grown[k]) &&
        !ripple &&
        (want.isle < 0 || still || (plain && !lensMoves)) &&
        (f < 0 || Math.hypot(spot[0] - place[f][0], spot[1] - place[f][1]) < 0.004) &&
        Object.keys(live).every((k) => Math.abs(want[k] - live[k]) < 0.004)
      );
    };

    let seen = true,
      raf = 0;
    const loop = (now) => {
      raf = 0;
      if (seen) raf = requestAnimationFrame(loop);
      const calm = settled(),
        gap = now - before;
      if (calm && gap < 30) return;
      /* while scrolling or flying, lower the resolution if frames take too long */
      if (!calm && gap < 400) {
        slow += gap;
        if (++count === 12) {
          if (slow / 12 > 21 && moveQuality > (plain ? 0.3 : 0.42)) moveQuality *= 0.8;
          slow = count = 0;
        }
      } else {
        slow = count = 0;
        if (breath && gap < 400) {
          lazy = Math.max(0, lazy + (gap > 52 ? 2 : -1));
          if (lazy > 24) breath = false;
        }
      }
      frame(now);
    };
    const run = () => {
      if (still) requestAnimationFrame(frame);
      else if (!raf && seen) raf = requestAnimationFrame(loop);
    };
    begin();
    if (plain) moveQuality = 0.5;
    onHour?.(tint);
    /* turn the land by hand; a short press sends the swarm there */
    {
      const world = overlay.parentElement,
        loose = () => chosen < 0 && ((want.rise > 0.98 && want.ink < 0.02) || want.isle >= 0);
      let from = null;
      world.addEventListener("pointerdown", (e) => {
        if (e.button || e.target.closest("a, button") || !loose()) return;
        from = { x: e.clientX, y: e.clientY, yaw: hand.toYaw, tip: hand.toTip, far: false };
      });
      addEventListener("pointermove", (e) => {
        if (!from) return;
        const dx = e.clientX - from.x,
          dy = e.clientY - from.y;
        if (Math.hypot(dx, dy) > 6) from.far = true;
        if (!from.far) return;
        world.classList.add("held");
        hand.toYaw = clamp(from.yaw - (dx / innerWidth) * 2.6, -1.4, 1.4);
        if (want.isle < 0 && e.pointerType === "mouse") hand.toTip = clamp(from.tip - (dy / innerHeight) * 1.3, 0, 0.72);
        if (still) run();
      });
      const drop = (e) => {
        world.classList.remove("held");
        if (from && !from.far && e.type === "pointerup" && want.isle < 0) press(e.clientX, e.clientY);
        from = null;
      };
      addEventListener("pointerup", drop);
      addEventListener("pointercancel", drop);
    }
    /* which point of the land lies under a point of the screen: found by walking along the line of sight */
    function press(px, py) {
      if (!lastView) return;
      const { eye, x, y, z, f, asp, sx, sy } = lastView,
        a = (((2 * px) / W - 1 + sx) * asp) / f,
        b = (1 - (2 * py) / HH + sy) / f,
        d = unit([0, 1, 2].map((i) => x[i] * a + y[i] * b - z[i]));
      for (let t = 0; t < 9; t += 0.01) {
        const p = eye.map((v, i) => v + d[i] * t);
        if (Math.abs(p[0]) > X || Math.abs(p[2]) > Z || p[1] > ground(p[0], p[2])) continue;
        if (!still) ripple = { x: p[0], z: p[2], t: performance.now() };
        aim(target, [p[0], p[2]]);
        run();
        return;
      }
    }
    /* a phone can take the graphics card away; wait a moment for it to come back, then do without */
    let gone = 0;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      painter = null;
      gone = setTimeout(() => {
        goPlain();
        moveQuality = 0.5;
        resize = redraw = true;
        run();
      }, 1500);
    });
    canvas.addEventListener("webglcontextrestored", () => {
      clearTimeout(gone);
      if (plain) return;
      begin();
      resize = redraw = true;
      run();
    });
    size();
    run();
    new ResizeObserver(() => {
      resize = true;
      run();
    }).observe(overlay);
    return {
      edges,
      /* rise 0 is the horizon and 1 the map; ink 0 is the sunset and 1 the drawing; neg draws it white on black */
      scene(s) {
        if (s.stop >= 0 && s.stop !== want.stop) aim(s.stop);
        /* scrolling on puts the land back the way it was */
        /* from one island straight to another there is nothing to fly over */
        if (s.isle !== want.isle && s.isle >= 0 && rise < 0.1) snap = true;
        if (s.isle !== want.isle || (s.isle < 0 && s.rise !== want.rise)) hand.toYaw = hand.toTip = 0;
        Object.assign(want, s);
        awake = performance.now();
        if (still) run();
      },
      choose(i) {
        if (i >= 0) aim(i);
        chosen = i;
        hover = -1;
        if (still) run();
      },
      light(ids) {
        lights = ids && new Set(ids);
        /* mountains without this skill sink into the sea */
        for (let k = 0; k < K; k++) grown[k] = !lights ? 1 : lights.has(k) ? 1.15 : 0.03;
        if (lights && !lights.has(target)) aim([...lights][0]);
        run();
      },
      time(k) {
        hour = clamp(k, 0, 1);
        tint = hourOf(hour);
        relight();
        onHour?.(tint);
        run();
      },
      calm(v) {
        still = v;
        breath = !v;
        lazy = 0;
        if (v) {
          cancelAnimationFrame(raf);
          raf = 0;
          gather();
        }
        redraw = true;
        resize = true;
        run();
      },
      isles: names.map((d) => d.mid),
      /* the coast as seen from above, for the small map in the corner */
      coast: { NX, NZ, X, Z, h, place },
      pause(v) {
        if (seen && v) seen = false;
        else if (!seen && !v) {
          seen = snap = true;
          run();
        }
      },
    };
  }
  return { start, layout, links, makeNoise };
})();
