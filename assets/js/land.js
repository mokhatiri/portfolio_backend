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
  const FS = `#version 300 es
  precision highp float; in vec3 v,w; in vec2 k; out vec4 o; uniform vec3 eye; uniform vec2 ext; uniform float t,c; uniform vec3 deep,shallow,haze,sun,amb; uniform float nr,ir,neg,px;  uniform vec2 res;
  vec3 C(int h){ return pow(vec3(h>>16&255,h>>8&255,h&255)/255.,vec3(2.2)); }
  void main(){
    float h=v.x;
    vec3 b=mix(C(0xd8c08a),C(0x7d8d50),smoothstep(.312,.35,h));
    b=mix(b,C(0x4d6b35),smoothstep(.42,.52,h)); b=mix(b,C(0x8b7058),smoothstep(.56,.66,h));
    b=mix(b,C(0x6a6668),smoothstep(.7,.78,h)); b=mix(b,C(0xf3ebe2),smoothstep(.84,.92,h));
    vec3 N=normalize(vec3(-k.x*${H},1.,-k.y*${H})), L=normalize(vec3(-.86,.5,-.45)), E=normalize(eye-w);
    vec3 col=b*(sun*max(dot(N,L),0.)*v.y+amb*(1.-clamp(v.z*5.,-.25,.8)));
    float e=fract(h/.05), f=fwidth(h/.05), line=1.-smoothstep(0.,1.3,min(e,1.-e)/max(f,1e-4));
    line*=smoothstep(.7,.25,f);
    if(h<.3){
      float q=(.3-h)/.2, s=smoothstep(1.2,.35,length(w-eye))*sin(w.x*95.+t*.9+sin(w.z*60.-t*.6)*1.6)*sin(w.z*130.+t*.7);
      col=mix(shallow,deep,smoothstep(0.,.75,q))*(.45+.55*v.y);
      col+=line*shallow*.3*c;
      col+=vec3(1.,.72,.5)*pow(max(dot(normalize(vec3(s*.035,1.,s*.05)),normalize(L+E)),0.),90.)*.3*v.y*(1.-c)*smoothstep(2.4,.9,length(w-eye));
      col=mix(col,C(0xe9e0c4),.55*(1.-smoothstep(.0,.03,q+.004*s)));
    } else col*=1.-.32*line;
    float r=length(w-eye);
    col=mix(col,haze,smoothstep(1.5,3.6,r)*.75*(1.-c));
    vec2 d=smoothstep(ext,ext*.86,abs(w.xz));
    float A=d.x*mix(smoothstep(-ext.y,-ext.y*.86,w.z),d.y,c); if(h<.3) A*=1.-nr*smoothstep(.9,2.1,r);
    o=vec4(pow(col/(1.+col*.18),vec3(1./2.2))*A,A);
    if(length(gl_FragCoord.xy-res*.5)<ir){
      float dark=1.-clamp(max(dot(N,L),0.)*v.y*1.25+.12,0.,1.), hatch=abs(fract((gl_FragCoord.x+gl_FragCoord.y)/(5.*px))-.5)*2.;
      float g=1.-smoothstep(px*.55,px*1.25,min(e,1.-e)/max(f,1e-4)); g*=smoothstep(.9,.4,f);
      float i=h<.3?g*.28:max(g,(1.-smoothstep(dark*.62-.12,dark*.62+.12,hatch))*.8*step(.08,dark));
      float shore=1.-smoothstep(px*.9,px*1.8,abs(h-.3)/max(fwidth(h),1e-5)); i=max(i,shore)*mix(1.,1.-smoothstep(1.6,3.6,r)*.75,1.-c);
      if(h<.3) i*=d.x*mix(smoothstep(-ext.y,-ext.y*.86,w.z),d.y,c);
      o=vec4(vec3(neg>.5?i:1.-i),1.);
    }
  }`;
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
  function flat(g, { NX, NZ, X, Z, h, data, ST, gx, gz, tint }) {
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
      [0x7d8d50, 0.312, 0.35],
      [0x4d6b35, 0.42, 0.52],
      [0x8b7058, 0.56, 0.66],
      [0x6a6668, 0.7, 0.78],
      [0xf3ebe2, 0.84, 0.92],
    ];
    for (let i = 0; i < N; i++) {
      const y = i / (N - 1);
      let b = lin(0xd8c08a);
      for (const [c, from, to] of steps) b = b.map((v, k) => mix(v, lin(c)[k], sm(from, to, y)));
      const q = (SEA - y) / 0.2;
      for (let k = 0; k < 3; k++) {
        rock[i * 3 + k] = b[k];
        sea[i * 3 + k] = mix(tint.shallow[k], tint.deep[k], sm(0, 0.75, q));
      }
    }
    for (let i = 0; i < 4096; i++) {
      const v = i / 1024;
      tone[i] = 255 * (v / (1 + v * 0.18)) ** (1 / 2.2);
    }
    const sand = lin(0xe9e0c4),
      L = [-0.86, 0.5, -0.45].map((v) => v / Math.hypot(0.86, 0.5, 0.45));
    /* what never changes at each point: direct light, shade, shadow, distance to the edges */
    const sunny = new Float32Array(V),
      shade = new Float32Array(V),
      lit = new Float32Array(V),
      sideX = new Float32Array(V),
      back = new Float32Array(V),
      both = new Float32Array(V);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const p = j * NX + i,
          a = -data[p * ST + 3] * H,
          b = -data[p * ST + 4] * H;
        lit[p] = data[p * ST + 1];
        sunny[p] = (Math.max(0, a * L[0] + L[1] + b * L[2]) / Math.hypot(a, 1, b)) * lit[p];
        shade[p] = 1 - clamp(data[p * ST + 2] * 5, -0.25, 0.8);
        sideX[p] = 1 - sm(X * 0.86, X, Math.abs(gx(i)));
        back[p] = sm(-Z, -Z * 0.86, gz(j));
        both[p] = 1 - sm(Z * 0.86, Z, Math.abs(gz(j)));
      }
    const px = new Float32Array(V),
      py = new Float32Array(V),
      pw = new Float32Array(V),
      fog = new Float32Array(V),
      see = new Float32Array(V),
      wet = new Float32Array(V);
    let W = 0,
      HH = 0,
      img,
      out,
      deep;
    return ({ m, eye, c, n, radius, neg }) => {
      const cv = g.canvas;
      if (cv.width !== W || cv.height !== HH || !img) {
        W = cv.width;
        HH = cv.height;
        img = g.createImageData(W, HH);
        out = img.data;
        deep = new Float32Array(W * HH);
      }
      out.fill(0);
      deep.fill(0);
      const d = W / cv.clientWidth,
        ir = (radius * d) ** 2,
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
          fog[p] = sm(1.5, 3.6, r) * 0.75 * (1 - c);
          see[p] = sideX[p] * mix(back[p], both[p], c);
          wet[p] = see[p] * (1 - n * sm(0.9, 2.1, r));
        }
      const { sun, amb, haze, shallow } = tint;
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
            if ((X0 - W / 2) ** 2 + (Y0 - HH / 2) ** 2 < ir) {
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
              ink *= 1 - (u * fog[a] + v * fog[b] + w * fog[e]);
              if (under) ink *= u * see[a] + v * see[b] + w * see[e];
              out[k] = out[k + 1] = out[k + 2] = 255 * (neg ? ink : 1 - ink);
              out[k + 3] = 255;
              continue;
            }
            const line = (1 - sm(0, 1.3, edge)) * soft,
              q = ((clamp(t, 0, 1) * (N - 1)) | 0) * 3,
              D = u * shade[a] + v * shade[b] + w * shade[e],
              F = u * fog[a] + v * fog[b] + w * fog[e],
              K = under ? 0.45 + 0.55 * (u * lit[a] + v * lit[b] + w * lit[e]) : 1 - 0.32 * line,
              foam = under ? 0.55 * (1 - sm(0, 0.03, (SEA - t) / 0.2)) : 0;
            for (let i = 0; i < 3; i++) {
              let col = under
                ? mix(sea[q + i] * K + line * shallow[i] * 0.3 * c, sand[i], foam)
                : rock[q + i] * (sun[i] * S + amb[i] * D) * K;
              col += (haze[i] - col) * F;
              out[k + i] = tone[Math.min(4095, (col * 1024) | 0)];
            }
            out[k + 3] = 255 * (under ? u * wet[a] + v * wet[b] + w * wet[e] : u * see[a] + v * see[b] + w * see[e]);
          }
      };
      for (let j = 0; j + step < NZ; j += step)
        for (let i = 0; i + step < NX; i += step) {
          const a = j * NX + i,
            b = a + step * NX;
          triangle(a, b, a + step);
          triangle(a + step, b, b + step);
        }
      g.putImageData(img, 0, 0);
    };
  }

  function start({ canvas, overlay, labels: box, projects, fields, onPick, onView }) {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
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
      h = new Float32Array(V);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x = gx(i),
          z = gz(j),
          wx = x + noise(x * 2.6 + 9, z * 2.6, 3) * 0.16,
          wz = z + noise(x * 2.6, z * 2.6 + 31, 3) * 0.16;
        let m = 0,
          peak = 0;
        projects.forEach((p, k) => {
          const [a, b] = place[k],
            d = (wx - a) ** 2 + (wz - b) ** 2,
            e = (x - a) ** 2 + (z - b) ** 2;
          m += (0.35 + p.size) * Math.exp(-d / 0.036);
          peak = Math.max(peak, p.size ** 1.4 * Math.exp(-e / 0.0105));
        });
        const n = noise(x * 3 + 4, z * 3 + 7, 6) * 0.5 + 0.5,
          land = 1 - Math.exp(-1.5 * m);
        h[j * NX + i] = clamp(0.08 + land * (0.2 + 0.42 * n) + peak * (0.34 + 0.24 * n), 0, 1);
      }
    const top = (i, j) => Math.max(SEA, h[clamp(j, 0, NZ - 1) * NX + clamp(i, 0, NX - 1)]);
    const cell = (2 * X) / (NX - 1),
      data = new Float32Array(V * ST);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const c = top(i, j);
        let lit = 1,
          near = 0;
        for (let k = 1; k * cell < 0.55; k++) {
          const over = top(Math.round(i - k * 0.88), Math.round(j - k * 0.47)) - (c + k * cell * 1.15);
          if (over > 0) {
            lit = Math.min(lit, Math.max(0, 1 - over * 34));
            if (!lit) break;
          }
        }
        for (const [a, b] of [
          [4, 0],
          [-4, 0],
          [0, 4],
          [0, -4],
          [3, 3],
          [-3, 3],
          [3, -3],
          [-3, -3],
        ])
          near += top(i + a, j + b);
        data.set(
          [
            h[j * NX + i],
            lit,
            near / 8 - c,
            (top(i + 1, j) - top(i - 1, j)) / (2 * cell),
            (top(i, j + 1) - top(i, j - 1)) / (2 * cell),
          ],
          (j * NX + i) * ST,
        );
      }
    const ground = (x, z) => {
      const u = clamp(((x / X + 1) / 2) * (NX - 1), 0, NX - 1.01),
        v = clamp(((z / Z + 1) / 2) * (NZ - 1), 0, NZ - 1.01),
        i = u | 0,
        j = v | 0,
        a = u - i,
        b = v - j;
      return mix(mix(top(i, j), top(i + 1, j), a), mix(top(i, j + 1), top(i + 1, j + 1), a), b) * H;
    };

    const hex = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => (x / 255) ** 2.2);
    const tint = {
      deep: hex(0x22396a),
      shallow: hex(0x5b93b5),
      haze: hex(0xb9728a),
      sun: [1.7, 1.32, 1],
      amb: [0.24, 0.3, 0.42],
    };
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
      const land = program(VS, FS);
      if (!land) return null;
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
      buf(data, gl.ARRAY_BUFFER, gl.STATIC_DRAW);
      attr(1, 3, 20, 0);
      attr(2, 2, 20, 12);
      buf(idx, gl.ELEMENT_ARRAY_BUFFER, gl.STATIC_DRAW);
      return (v) => {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.useProgram(land.p);
        gl.uniformMatrix4fv(land.u("m"), false, v.m);
        gl.uniform1f(land.u("t"), v.now / 1000);
        gl.uniform1f(land.u("c"), v.c);
        gl.uniform3fv(land.u("eye"), v.eye);
        gl.uniform2f(land.u("ext"), X, Z);
        for (const k of ["deep", "shallow", "haze", "sun", "amb"]) gl.uniform3fv(land.u(k), tint[k]);
        gl.uniform1f(land.u("nr"), v.n);
        const d = canvas.width / canvas.clientWidth;
        gl.uniform1f(land.u("ir"), v.radius * d);
        gl.uniform1f(land.u("neg"), v.neg);
        gl.uniform1f(land.u("px"), d);
        gl.uniform2f(land.u("res"), canvas.width, canvas.height);
        gl.bindVertexArray(vao);
        gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      };
    };
    const withoutCard = (g) => flat(g, { NX, NZ, X, Z, h, data, ST, gx, gz, tint });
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
      };
      b.onpointerleave = () => {
        hover = -1;
      };
      b.onfocus = () => {
        hover = i;
        aim(i);
      };
      b.onblur = () => {
        hover = -1;
      };
      box.append(b);
      return b;
    });
    const names = fields.map((f, k) => {
      const mine = place.filter((_, i) => projects[i].field === k),
        e = document.createElement("em");
      e.textContent = f;
      box.append(e);
      const mx = mine.reduce((s, p) => s + p[0], 0) / mine.length,
        mz = slim ? Math.min(...mine.map((p) => p[1])) - 0.3 : Math.min(...mine.map((p) => p[1])) - 0.27;
      return { e, x: clamp(mx, -X * 0.7, X * 0.7), z: Math.max(-Z * (slim ? 1.04 : 0.95), mz) };
    });

    /* swarm: update rule of Particle.java, w 0.5, c1 = c2 = 1.5 */
    let target = 0,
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
    const fit = (p) => -Math.hypot(p[0] - place[target][0], p[1] - place[target][1]);
    function aim(i) {
      if (i === target && gb) return;
      target = i;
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
    if (still) for (let i = 0; i < 30; i++) iterate();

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
      },
      live = { pan: 0, lift: want.lift, shift: 0.36, drop: 0, ink: 0 };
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
        }
      },
      { passive: true },
    );

    const HOT = getComputedStyle(document.documentElement).getPropertyValue("--hot").trim();

    let snap = false,
      inkWas = -1,
      negWas = 0,
      last = 0,
      before = 0,
      slow = 0,
      count = 0,
      tired = 0,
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
      side += ((chosen >= 0 ? 0.42 : want.stop >= 0 ? -0.4 : side) - side) * go * 0.6;
      turn += (want.turn - turn) * slowGo;
      for (const k in live) live[k] += (want[k] - live[k]) * slowGo;
      look += (mouse - look) * go * 0.5;
      if (now - awake < 6000) sway += dt;
      if (snap) {
        snap = false;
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
      const swing = still || plain ? 0 : Math.sin(sway * 0.00006) * 0.12 + look * 0.22;
      const far = Math.max((Z * (slim ? 1.13 : 1.16)) / tan, (X * 1.02) / (tan * asp));
      const low = slim
        ? [swing * 1.4 + live.pan * 0.4, live.lift, Z + 0.42]
        : [-0.12 + swing * 2.2 + live.pan, live.lift, Z + 0.5];
      const eyeA = [mix(low[0], 0, c), mix(low[1], far, c * c * 0.35 + c * 0.65), mix(low[2], far * 0.2, c)],
        atA = [
          slim ? 0 : mix(-0.06 + live.pan * 0.45, 0, c),
          mix(0.12, 0.1, c),
          mix(slim ? 0.35 : 0.05, slim ? 0.05 : 0.04, c),
        ];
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
        fr = 14,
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

      /* the land is drawn only when the camera moves; once it rests it is drawn one last time at full sharpness */
      const moving = m.some((v, i) => Math.abs(v - old[i]) > (plain ? 1e-3 : 1e-5));
      if (moving) {
        old = m;
        moved = now;
        if (!settled()) sharpness(moveQuality);
      } else if (now - moved > 200) sharpness(1);
      const scene = moving || redraw;
      redraw = false;
      if (scene) {
        painter?.({ m, eye, c: up, n, radius, neg: want.neg, now });
      }

      if (!still && now - last > 420) {
        last = now;
        iterate();
      }
      if (hover < 0 && f0 < 0 && now > rest) aim((target + 1) % projects.length);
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

      const now2 = [on, want.quiet, lights ? [...lights].join(" ") : "", c < 0.5 ? target : -1].join();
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
          pole = mix(slim ? 30 : 44, 9, c),
          w = widths[i],
          th = tall;
        let show =
          r[2] > 0.1 &&
          r[0] > 4 &&
          r[0] < W - 4 &&
          r[1] > 56 &&
          r[1] < HH - 4 &&
          !want.quiet &&
          !(n > 0.3 && i !== f0) &&
          !(c < 0.4 && n < 0.3 && (slim ? r[1] < HH * 0.68 : r[0] < W * 0.45));
        if (show && c < 0.6 && i !== on)
          for (let s = 1; s < 14 && show; s++) {
            const u = s / 14;
            if (ground(mix(a, eye[0], u), mix(b, eye[2], u)) > mix(g + 0.05, eye[1], u)) show = false;
          }
        let left = clamp(r[0] - w / 2, 8, Math.max(8, W - w - 8)),
          y = r[1] - pole - th;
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
      }
      names.forEach((d) => {
        const r = project(d.x, SEA * H, d.z);
        d.e.style.opacity = Math.max(0, up * 1.6 - 0.6);
        d.e.style.transform = `translate(-50%,-50%) translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`;
      });
      const v = [up, n, live.ink].map((x) => x.toFixed(3)).join();
      if (v !== viewWas) {
        viewWas = v;
        onView?.(up, n, radius);
      }
    }
    const settled = () => {
      const f = focus();
      return (
        Math.abs(want.rise - rise) < 0.002 &&
        Math.abs((f >= 0 ? 1 : 0) - near) < 0.01 &&
        Math.abs(mouse - look) < 0.02 &&
        Math.abs(want.turn - turn) < 0.004 &&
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
          if (slow / 12 > 21 && moveQuality > (plain ? 0.3 : 0.5)) moveQuality *= 0.8;
          else if (slow / 12 > 30 && !plain && ++tired === 2) {
            /* a graphics card this slow is no help */
            goPlain();
            moveQuality = 0.5;
            resize = redraw = true;
          }
          slow = count = 0;
        }
      } else slow = count = 0;
      frame(now);
    };
    const run = () => {
      if (still) requestAnimationFrame(frame);
      else if (!raf && seen) raf = requestAnimationFrame(loop);
    };
    begin();
    if (plain) moveQuality = 0.5;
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
        if (still) run();
      },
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
