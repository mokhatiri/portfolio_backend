// The map. Projects raise the land, shared tools become routes.
// The particle swarm is ported from the Java terrain project.
"use strict";

const Land = (() => {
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

  /* the cameras were set up with the sea at this height; the painter has it at zero */
  const SEA = 0.126,
    HERE = document.currentScript?.src;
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

  /* The same land painted without a graphics card, one pixel at a time. It uses every second point of the
     land, and while something moves it draws fewer pixels and fewer points. */
  function flat(g) {
    const N = 1024,
      { sm, fbm, blur, sample, sunk } = Terrain,
      lin = (v) => [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x) => (x / 255) ** 2.2),
      tone = new Uint8ClampedArray(4096),
      sea = new Float32Array(N * 3);
    let o = null,
      gain = 0,
      W = 0,
      HH = 0,
      img,
      out,
      deep;
    const [SAND, GRASS, WOOD, STONE, SCREE, SNOW] = [0xdcc48c, 0x687e36, 0x35522a, 0x8f7768, 0x988373, 0xf7f3f6].map(lin);
    const add = (F, lit) => {
      const NX = ((F.NX - 1) >> 1) + 1,
        NZ = ((F.NZ - 1) >> 1) + 1,
        V = NX * NZ;
      o = { F, NX, NZ, lit, low: { w: 1, h: 1, d: [255] }, seen: -1 };
      for (const k of ["y", "h", "x", "z", "sx", "sz", "open", "see", "px", "py", "pw", "far", "gloss", "shine", "even", "dim"]) o[k] = new Float32Array(V);
      for (const k of ["rock", "tint"]) o[k] = new Float32Array(V * 3);
      for (let j = 0, v = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++, v++) {
          const f = j * 2 * F.NX + i * 2,
            a = f + (i ? -1 : 0),
            b = f + (i < NX - 1 ? 1 : 0),
            c = f - (j ? F.NX : 0),
            d = f + (j < NZ - 1 ? F.NX : 0),
            x = ((i / (NX - 1)) * 2 - 1) * F.X,
            z = ((j / (NZ - 1)) * 2 - 1) * F.Z,
            y = F.y[f],
            h = Math.max(y, 0) + (fbm(x * 9, z * 9, 3, 5) - 0.5) * 0.05;
          o.x[v] = x;
          o.z[v] = z;
          o.y[v] = y;
          o.sx[v] = (F.y[b] - F.y[a]) / ((b - a) * F.cell);
          o.sz[v] = (F.y[d] - F.y[c]) / (((d - c) / F.NX) * F.cell);
          o.open[v] = F.cover[f * 4 + 2] / 255;
          o.see[v] = (1 - sm(F.X * 0.86, F.X, Math.abs(x))) * (1 - sm(F.Z * 0.86, F.Z, Math.abs(z)));
          /* the same ground as on the graphics card: grass and woods, stone where it is steep, snow on top */
          const steep = 1 - 1 / Math.hypot(1, o.sx[v], o.sz[v]),
            wood = (F.cover[f * 4] / 255) * 0.88,
            bare = sm(0.31, 0.48, steep + (fbm(x * 22, z * 22, 2, 6) - 0.5) * 0.2),
            high = sm(F.snow * 0.62, F.snow * 0.95, h) * 0.85,
            ice = sm(F.snow, F.snow + 0.035, h) * (1 - sm(0.36, 0.56, steep - sm(F.snow, F.snow * 1.7, h) * 0.14)),
            beach = (1 - sm(0.008, 0.02, y)) * (1 - sm(0.22, 0.4, steep)),
            grit = (0.8 + 0.4 * fbm(x * 60, z * 60, 2, 7)) * mix(0.72, 1.12, F.cover[f * 4 + 1] / 255);
          for (let k = 0; k < 3; k++) {
            let q = mix(GRASS[k], WOOD[k], wood);
            q = mix(q, SCREE[k], sm(0.2, 0.33, steep) * (1 - wood) * 0.6);
            q = mix(q, STONE[k], Math.max(bare, high));
            q = mix(mix(q, SNOW[k], ice), SAND[k], beach);
            o.rock[v * 3 + k] = q * grit;
          }
        }
      /* the pen drawing of the map follows a smoother land, or small bumps would fill the paper */
      o.soft = blur(o.y, NX, NZ, 3);
    };
    /* light and height at each point: worked out again when the hour changes or mountains move */
    const refresh = (tint) => {
      const { L, sun, amb } = tint,
        { F, NX, NZ } = o;
      if (gain !== tint.gain) {
        gain = tint.gain;
        for (let i = 0; i < 4096; i++) {
          const x = (i / 1024) * gain;
          tone[i] = 255 * clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0, 1) ** (1 / 2.2);
        }
      }
      for (let i = 0; i < N; i++) {
        const d = (i / N) * 0.5;
        for (let k = 0; k < 3; k++) {
          const path = Math.exp(-d * [30, 9, 7.5][k] * 1.7) * 0.92;
          sea[i * 3 + k] = mix(mix(tint.shallow[k], tint.deep[k], sm(0, 0.16, d)), SAND[k] * (sun[k] * 0.62 + amb[k]), path);
        }
      }
      for (let j = 0, v = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++, v++) {
          const s = sample(o.low, i / (NX - 1), j / (NZ - 1)),
            a = -o.sx[v] * s,
            b = -o.sz[v] * s,
            lit = mix(1, o.lit[v] / 255, s),
            n = (Math.max(0, a * L[0] + L[1] + b * L[2]) / Math.hypot(a, 1, b)) * lit;
          o.h[v] = sunk(o.y[v], s);
          o.shine[v] = n;
          const p = o.soft[Math.min(v + 2, NX * NZ - 1)] - o.soft[Math.max(v - 2, 0)],
            q = o.soft[Math.min(v + 2 * NX, NX * NZ - 1)] - o.soft[Math.max(v - 2 * NX, 0)],
            c = -s / (8 * F.cell);
          o.even[v] = sunk(o.soft[v], s);
          o.dim[v] = Math.max(0, p * c * L[0] + L[1] + q * c * L[2]) / Math.hypot(p * c, 1, q * c);
          for (let k = 0; k < 3; k++) o.tint[v * 3 + k] = o.rock[v * 3 + k] * (sun[k] * n + amb[k] * 1.1 * o.open[v]);
        }
    };
    const draw = ({ m, eye, top, radius, neg, lens, tint, version, rays }) => {
      const cv = g.canvas;
      if (cv.width !== W || cv.height !== HH || !img) {
        W = cv.width;
        HH = cv.height;
        img = g.createImageData(W, HH);
        out = img.data;
        deep = new Float32Array(W * HH);
      }
      if (!o) return g.clearRect(0, 0, W, HH);
      if (o.seen !== version) {
        o.seen = version;
        refresh(tint);
      }
      deep.fill(0);
      const { NX, NZ, h, x: gx, z: gz, px, py, pw, far, gloss, see, tint: hue } = o,
        fine = top < 0.5,
        shape = fine ? h : o.even,
        shine = fine ? o.shine : o.dim,
        GAP = fine ? 0.021 : 0.03,
        d = W / cv.clientWidth,
        ir = (radius * d) ** 2,
        [lx, ly, lr] = [lens[0] * d, lens[1] * d, (lens[2] * d) ** 2],
        inked = (x, y) => (x - W / 2) ** 2 + (y - HH / 2) ** 2 < ir && (x - lx) ** 2 + (y - ly) ** 2 >= lr,
        step = W * HH < 45e4 ? 2 : 1,
        lowest = -0.05;
      for (let j = 0; j < NZ; j += step)
        for (let i = 0; i < NX; i += step) {
          const p = j * NX + i,
            x = gx[p],
            z = gz[p],
            y = Math.max(h[p], 0),
            w = m[3] * x + m[7] * y + m[11] * z + m[15],
            r = Math.hypot(x - eye[0], y - eye[1], z - eye[2]);
          pw[p] = w > 0.05 ? 1 / w : 0;
          px[p] = (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2) * W;
          py[p] = ((1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2) * HH;
          far[p] = sm(1.6, 3.6, r) * 0.75 * (1 - top);
          gloss[p] = 0.02 + 0.93 * (1 - clamp((eye[1] - y) / r, 0, 1)) ** 4;
        }
      const { sun, amb, s1, s2, s3, shallow } = tint,
        sky = [0, 1, 2].map((i) => [s1[i] * 0.6 + s2[i] * 0.4, (s2[i] + s3[i]) / 2]),
        STEP = 0.021;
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
          fh = Math.abs(hx) + Math.abs(hy) + 1e-6,
          f = fh / STEP,
          slope = fine
            ? f
            : (Math.abs(((shape[b] - shape[a]) * (ey - ay) - (shape[e] - shape[a]) * (by - ay)) * s) + Math.abs(((shape[e] - shape[a]) * (bx - ax) - (shape[b] - shape[a]) * (ex - ax)) * s) + 1e-6) / GAP,
          soft = 1 - sm(0.25, 0.7, f);
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const X0 = x + 0.5,
              Y0 = y + 0.5,
              v = ((X0 - ax) * (ey - ay) - (ex - ax) * (Y0 - ay)) * s,
              w = ((bx - ax) * (Y0 - ay) - (X0 - ax) * (by - ay)) * s,
              u = 1 - v - w;
            if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
            const q = y * W + x,
              near = u * pw[a] + v * pw[b] + w * pw[e];
            if (near <= deep[q]) continue;
            deep[q] = near;
            const t = u * h[a] + v * h[b] + w * h[e],
              under = t < 0,
              k = q * 4,
              cut = t / STEP,
              part = cut - Math.floor(cut),
              edge = Math.min(part, 1 - part) / f;
            if (inked(X0, Y0)) {
              const e0 = Math.max(0, u * shape[a] + v * shape[b] + w * shape[e]) / GAP,
                p0 = e0 - Math.floor(e0),
                line = under || fine ? (1 - sm(d * 0.55, d * 1.25, edge)) * (1 - sm(0.4, 0.9, f)) : (1 - sm(d * 0.55, d * 1.25, Math.min(p0, 1 - p0) / slope)) * (1 - sm(0.4, 0.9, slope));
              let ink;
              if (under) ink = line * 0.28 * sm(-0.24, -0.11, t);
              else {
                const dark = clamp(0.88 - (u * shine[a] + v * shine[b] + w * shine[e]) * (fine ? 1.25 : 1.6), 0, 1),
                  r = (X0 + HH - Y0) / (5 * d),
                  hatch = Math.abs(r - Math.floor(r) - 0.5) * 2;
                ink = dark < 0.08 ? line : Math.max(line, (1 - sm(dark * 0.62 - 0.12, dark * 0.62 + 0.12, hatch)) * 0.8);
              }
              ink = Math.max(ink, 1 - sm(d * 0.9, d * 1.8, Math.abs(t) / fh));
              ink *= 1 - (u * far[a] + v * far[b] + w * far[e]);
              if (under) ink *= u * see[a] + v * see[b] + w * see[e];
              out[k] = out[k + 1] = out[k + 2] = 255 * (neg ? ink : 1 - ink);
              out[k + 3] = 255;
              continue;
            }
            const line = (1 - sm(0, 1.3, edge)) * soft * top * (under ? sm(-0.17, -0.06, t) : 1);
            if (under) {
              const n = Math.min(N - 1, (-t * 2 * N) | 0) * 3,
                G = u * gloss[a] + v * gloss[b] + w * gloss[e],
                foam = t > lowest ? 0.6 * (1 - sm(0, 0.005, -t)) : 0;
              for (let i = 0; i < 3; i++) {
                const col = mix(sea[n + i] + line * shallow[i] * 0.2, mix(sky[i][0], sky[i][1], G), G);
                out[k + i] = tone[Math.min(4095, (mix(col, sun[i] * 0.5 + amb[i] * 1.6, foam) * 1024) | 0)];
              }
            } else {
              const K = 1 - 0.16 * line;
              for (let i = 0; i < 3; i++) out[k + i] = tone[Math.min(4095, ((u * hue[a * 3 + i] + v * hue[b * 3 + i] + w * hue[e * 3 + i]) * K * 1024) | 0)];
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
      /* whatever the land left open is sea below the horizon and sky above it; the steeper you look down,
         the less sky the water mirrors */
      const paper = neg ? 0 : 255,
        water = new Uint8Array(256 * 3);
      for (let n = 0; n < 256; n++) {
        const G = 0.02 + 0.93 * (1 - n / 255) ** 4;
        for (let i = 0; i < 3; i++) water[n * 3 + i] = tone[Math.min(4095, (mix(sea[(N - 1) * 3 + i], mix(sky[i][0], sky[i][1], G), G) * 1024) | 0)];
      }
      for (let y = 0, q = 0; y < HH; y++) {
        const { down, len, left, step } = rays(((y + 0.5) / HH) * cv.clientHeight, cv.clientWidth / W);
        for (let x = 0; x < W; x++, q++) {
          if (deep[q]) continue;
          const k = q * 4;
          if (down <= 0) out[k + 3] = 0;
          else {
            const flat = inked(x + 0.5, y + 0.5),
              n = ((down / Math.sqrt(len + (left + x * step) ** 2)) * 255 | 0) * 3;
            out[k] = flat ? paper : water[n];
            out[k + 1] = flat ? paper : water[n + 1];
            out[k + 2] = flat ? paper : water[n + 2];
            out[k + 3] = 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
    };
    return {
      add,
      ready: true,
      light(lit) {
        o.lit = lit;
        o.seen = -1;
      },
      low(w, h, d) {
        if (!o) return;
        o.low = { w, h, d };
        o.seen = -1;
      },
      stars() {},
      draw,
    };
  }

  /* The hours of the day on the map: where the sun stands, its colour, the shade, the sea and the sky. */
  const DAY = [
    [0, [0.78, 0.38, 0.06], [3.0, 1.95, 1.55], [0.42, 0.42, 0.62], 0x17406a, 0x4fa6b0, [0x3d5fa6, 0x8f8fcf, 0xf0a3ac, 0xffd3a6], 0, [0.34, 0.08], 0.58],
    [0.36, [-0.7, 0.58, 0.3], [3.1, 2.55, 1.95], [0.62, 0.68, 0.84], 0x0f4f7d, 0x3fc0bd, [0x2a6fb8, 0x64a2dc, 0xa9d0ee, 0xe8f2f4], 0, [-0.55, 0.62], 0.55],
    [0.7, [-0.8, 0.4, 0.02], [3.4, 1.95, 1.12], [0.38, 0.4, 0.62], 0x0d3358, 0x36a3aa, [0x24508f, 0x6f86c4, 0xe9ab9c, 0xffcf8e], 0, [-0.42, 0.13], 0.6],
    [0.86, [-0.85, 0.3, -0.06], [2.0, 1.02, 0.78], [0.32, 0.36, 0.66], 0x0a2146, 0x2f8f9e, [0x050a26, 0x14255c, 0x5d5a96, 0xf59a68], 0.6, [-0.42, -0.02], 0.68],
    [1, [-0.55, 0.62, 0.25], [0.5, 0.66, 1.12], [0.075, 0.1, 0.23], 0x061430, 0x1d5a78, [0x03061a, 0x0a1538, 0x1c2f62, 0x3f5a92], 1, [0.25, 0.058], 0.8],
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
      s0: light(sky[0]),
      s1: light(sky[1]),
      s2: light(sky[2]),
      s3: light(sky[3]),
      gain: mix(a[9], b[9], u),
      night: mix(a[7], b[7], u),
      disc: unit([mix(a[8][0], b[8][0], u), mix(a[8][1], b[8][1], u), -1]),
      css: [...sky, deep].map((c) => `rgb(${c.map(Math.round)})`),
    };
  }

  /* The opening: in through the strait between two islands, out towards the third, and back until all of
     them lie under the evening sky. Times in seconds; e is the eye, a what it looks at, f how wide it sees. */
  const FLIGHT = 7.8,
    DUSK = 0.9,
    STARS = 4.2;
  function opening(t, asp) {
    const slim = asp < 0.8,
      last = slim ? { e: [0, 0.34, 2.35], a: [0, 0.26, 0], f: 48, sy: -0.02 } : { e: [-0.1, 0.3, 1.86], a: [0, 0.25, 0], f: 40, sy: -0.22 },
      keys = slim
        ? [
            { e: [-0.42, 0.055, 1.08], a: [0.2, 0.1, 0.4], f: 60, sy: 0 },
            { e: [0.09, 0.11, 0.5], a: [0.1, 0.13, -0.4], f: 62, sy: 0 },
            { e: [0.03, 0.17, 0.08], a: [0.1, 0.16, -0.8], f: 60, sy: 0 },
            { e: [0.04, 0.62, 0.85], a: [0, 0.12, -0.5], f: 54, sy: 0 },
            last,
          ]
        : [
            { e: [1.12, 0.06, 0.2], a: [0.3, 0.1, -0.03], f: 58, sy: 0 },
            { e: [0.62, 0.08, -0.035], a: [-0.4, 0.12, 0.03], f: 60, sy: 0 },
            { e: [-0.02, 0.1, 0.05], a: [-0.95, 0.13, -0.02], f: 58, sy: 0 },
            { e: [-0.32, 0.27, 0.86], a: [-0.2, 0.18, -0.2], f: 50, sy: -0.06 },
            last,
          ];
    if (t >= FLIGHT) return { ...last, free: 1 };
    const T = [0, 2.1, 3.7, 5.6, FLIGHT];
    let i = 0;
    while (i < 3 && t > T[i + 1]) i++;
    const h = T[i + 1] - T[i],
      u = (t - T[i]) / h,
      all = (k) => [...k.e, ...k.a, k.f, k.sy],
      /* one smooth path through all five places */
      slope = (n) =>
        n === 0
          ? all(keys[1]).map((v, q) => ((v - all(keys[0])[q]) / T[1]) * 0.9)
          : n === 4
            ? all(last).map(() => 0)
            : all(keys[n + 1]).map((v, q) => (v - all(keys[n - 1])[q]) / (T[n + 1] - T[n - 1])),
      [a, b, p, r] = [all(keys[i]), all(keys[i + 1]), slope(i), slope(i + 1)],
      v = a.map((v, q) => (2 * u ** 3 - 3 * u * u + 1) * v + (u ** 3 - 2 * u * u + u) * h * p[q] + (3 * u * u - 2 * u ** 3) * b[q] + (u ** 3 - u * u) * h * r[q]);
    return { e: v.slice(0, 3), a: v.slice(3, 6), f: v[6], sy: v[7], free: ease(clamp((t - T[3]) / (FLIGHT - T[3]), 0, 1)) };
  }

  /* where each star of the name belongs: the name is written once, unseen, and the stars fill the letters */
  function constellation(name, W, H, slim) {
    const c = document.createElement("canvas"),
      g = c.getContext("2d", { willReadFrequently: true }),
      font = (p) => `760 ${p}px "Hanken Grotesk",sans-serif`,
      rows = slim ? name.split(" ") : [name],
      step = clamp(W / 590, 1.8, 3.6),
      out = [];
    c.width = W;
    c.height = H;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = font(100);
    const p = Math.min(...rows.map((r) => (W * (slim ? 0.88 : 0.9) * 100) / g.measureText(r).width), H * (H < 500 ? 0.24 : 0.26));
    g.font = font(p);
    let y = Math.max(52 + p * 0.5, H * (slim ? 0.13 : 0.19));
    for (const r of rows) {
      g.fillText(r, W / 2, y);
      y += p * 0.92;
    }
    const px = g.getImageData(0, 0, W, H).data,
      rnd = Math.random;
    for (let j = 0; j < H * 0.7; j += step)
      for (let i = 0; i < W; i += step) {
        const x = i + (rnd() - 0.5) * step,
          y = j + (rnd() - 0.5) * step;
        if (px[(Math.round(y) * W + Math.round(x)) * 4 + 3] > 120)
          out.push(x, y, rnd() * W * 1.2 - W * 0.1, rnd() * H * 0.55, rnd(), (x / W) * 1.1 + rnd() * 0.6, rnd(), rnd());
      }
    return new Float32Array(out);
  }

  function start({ canvas, overlay, labels: box, projects, fields, ids, calm, name, onPick, onView, onHover, onHour, onLand, onName }) {
    let still = calm;
    const phone = innerWidth < 760 && innerHeight > 480,
      slim = phone || innerWidth < innerHeight * 0.8,
      X = slim ? 0.86 : 1.75,
      Z = slim ? 1.5 : 1;
    const place = layout(projects, X, Z, slim),
      edges = links(projects),
      K = projects.length,
      dense = Math.min(innerWidth, innerHeight) < 500 ? 0.75 : 1;
    let hour = 0.36,
      shone = -1,
      drawn = -1,
      tint = hourOf(hour),
      version = 0,
      painter = null,
      plain = false,
      stars = null;

    /* the land, and how far each part of it stands out of the water: mountains can sink */
    const grow = projects.map(() => 1),
      grown = projects.map(() => 1),
      low = { w: 48, h: Math.round((48 * Z) / X) };
    low.d = new Uint8Array(low.w * low.h).fill(255);
    let world = null,
      sunlight = null;
    /* each place belongs to the mountains around it: when they sink, it sinks with them */
    const pull = (() => {
      const all = [];
      for (let j = 0; j < low.h; j++)
        for (let i = 0; i < low.w; i++) {
          const x = (((i + 0.5) / low.w) * 2 - 1) * X,
            z = (((j + 0.5) / low.h) * 2 - 1) * Z,
            w = place.map(([a, b]) => Math.exp(-((x - a) ** 2 + (z - b) ** 2) / 0.012) + 1e-9 / ((x - a) ** 2 + (z - b) ** 2 + 0.01) ** 3),
            sum = w.reduce((a, b) => a + b);
          all.push(w.map((v) => v / sum));
        }
      return all;
    })();
    const settle = () => {
      pull.forEach((w, v) => (low.d[v] = 255 * clamp(w.reduce((s, x, k) => s + x * grow[k], 0), 0, 1)));
      painter?.low(low.w, low.h, low.d);
      version++;
      redraw = true;
    };

    /* The heavy work happens beside the page, in a worker. Where that isn't allowed, the page does it itself. */
    let worker = null,
      busy = true,
      late = false;
    const answer = ({ data: { land, lit } }) => {
      sunlight = lit;
      if (land) {
        world = land;
        painter?.add(land, lit);
        onLand?.();
      } else painter?.light(lit);
      busy = false;
      if (late) shadow();
      version++;
      redraw = true;
      run();
    };
    const work = (job) => {
      if (worker) return worker.postMessage(job);
      setTimeout(async () => {
        const kept = job.make && (await Terrain.load(job.make, HERE)),
          W = kept?.land || (job.make ? Terrain.make(job.make) : world);
        answer({ data: { land: job.make && W, lit: kept?.lit || Terrain.shade(W, job.L, job.low) } });
      }, 30);
    };
    /* shadows follow the hour and the mountains; while one request is out, only the newest waits */
    const shadow = () => {
      if (busy) return void (late = true);
      busy = true;
      late = false;
      work({ L: tint.L, low: { ...low, d: low.d.slice() } });
    };
    const hire = () => {
      const job = { make: plan(projects, slim, dense), L: tint.L };
      try {
        worker = new Worker(new URL("terrain.js", HERE));
        worker.onmessage = answer;
        worker.onerror = (e) => {
          e.preventDefault?.();
          worker.terminate();
          worker = null;
          if (!world) work(job);
          else busy = false;
        };
      } catch {
        worker = null;
      }
      work(job);
    };

    /* the land under a point, as high as it stands right now */
    const ground = (x, z) => {
      if (!world) return SEA;
      const { NX, NZ, y } = world,
        u = clamp((x / X + 1) / 2, 0, 1),
        v = clamp((z / Z + 1) / 2, 0, 1),
        a = Math.min(u * (NX - 1), NX - 1.01),
        b = Math.min(v * (NZ - 1), NZ - 1.01),
        i = a | 0,
        j = b | 0,
        o = j * NX + i,
        h = mix(mix(y[o], y[o + 1], a - i), mix(y[o + NX], y[o + NX + 1], a - i), b - j);
      return Math.max(0, Terrain.sunk(h, Terrain.sample(low, u, v))) + SEA;
    };

    /* two ways to paint the same land: the graphics card, or plain JavaScript where there is no 3D */
    const furnish = () => {
      if (world) {
        painter.add(world, sunlight);
        painter.low(low.w, low.h, low.d);
      }
      if (stars) painter.stars(stars);
    };
    const goPlain = () => {
      const fresh = canvas.cloneNode();
      canvas.replaceWith(fresh);
      canvas = fresh;
      plain = true;
      quality = 1;
      moveQuality = 0.5;
      restQuality = 1;
      painter = flat(canvas.getContext("2d", { willReadFrequently: true }));
      furnish();
    };
    /* smoothing every edge costs the graphics inside a processor a third of their speed, so only real cards do it */
    const strong = (() => {
      try {
        const gl = document.createElement("canvas").getContext("webgl"),
          name = gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL || gl.RENDERER);
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        return /nvidia|geforce|rtx|radeon (rx|pro)|apple m\d/i.test(name);
      } catch {
        return false;
      }
    })();
    const begin = () => {
      const gl = canvas.getContext("webgl2", {
        alpha: true,
        antialias: strong && (devicePixelRatio || 1) < 1.5,
        powerPreference: "high-performance",
        /* a computer that only pretends to have a graphics card is faster without it */
        failIfMajorPerformanceCaveat: true,
      });
      painter =
        gl && !gl.isContextLost()
          ? Paint.start(gl, (works) => {
              if (!works) goPlain();
              resize = redraw = true;
              run();
            })
          : null;
      if (painter) furnish();
      else goPlain();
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
        /* 1 is close enough for the name to fill the screen */
        lift: 1,
        shift: 0,
        drop: 0,
        ink: 0,
        neg: 0,
        quiet: false,
        /* the island this part of the page stands in front of, or -1 */
        isle: -1,
        round: 0,
        /* how much of the window the words under the map take */
        foot: 130,
      },
      live = { pan: 0, lift: want.lift, shift: 0, drop: 0, ink: 0, round: 0 },
      /* the stars that write the name: how long they have been at it, and how far scrolling has blown them away */
      swarm = { T: 0, out: 0, mouse: [0, 0, 0], size: 1 };
    let fly = -1,
      told = 0,
      written = false,
      shown = 0,
      allOff = false,
      wasBlank = false,
      stirred = 0;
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
    let starsFor = "",
      tall = 30,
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
          : Math.min(devicePixelRatio || 1, 1.5, Math.max(1, Math.sqrt(2.2e6 / (r.width * r.height)))) * quality;
      W = r.width;
      HH = r.height;
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(HH * d);
      const o = Math.min(devicePixelRatio || 1, 1.5);
      overlay.width = Math.round(W * o);
      overlay.height = Math.round(HH * o);
      ctx.setTransform(o, 0, 0, o, 0, 0);
      measure();
      if (name && starsFor !== W + "x" + HH) {
        starsFor = W + "x" + HH;
        document.fonts.load('760 100px "Hanken Grotesk"').finally(() => {
          swarm.size = Math.max(1, W / 1500);
          stars = constellation(name, Math.round(W), Math.round(HH), slim);
          painter?.stars(stars);
          redraw = true;
          run();
        });
      }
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
      /* how sharp the land is while it moves and while only the sea does: found out along the way */
      moveQuality = plain ? 1 : 0.75,
      restQuality = plain ? 1 : 0.85,
      best = 1,
      quick = 0,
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
    /* the sea keeps moving while nothing else does, as long as the graphics card finds that easy */
    let lensMoves = false,
      breath = !still,
      lazy = 0;
    const settledInk = () => live.ink > 0.98 || plain || still;
    const spin = (from, about, a) => {
      const [p, q] = [from[0] - about[0], from[2] - about[2]];
      return [about[0] + p * Math.cos(a) + q * Math.sin(a), from[1], about[2] + q * Math.cos(a) - p * Math.sin(a)];
    };
    /* the name of an island stays on its far side when the map is turned */
    const namedAt = (d) => {
      const m = [d.mid[0], 0, d.mid[1]],
        p = spin([d.x, 0, d.z], m, hand.yaw * ease(rise));
      return [p[0], SEA, p[2]];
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
      hand.yaw += (hand.toYaw - hand.yaw) * Math.min(1, go * 1.6);
      hand.tip += (hand.toTip - hand.tip) * Math.min(1, go * 1.6);
      /* mountains rise or sink towards the height they should have */
      if (grow.some((g, k) => Math.abs(grown[k] - g) > 0.004)) {
        stirred = now;
        for (let k = 0; k < K; k++) grow[k] = Math.abs(grown[k] - grow[k]) < 0.006 ? grown[k] : mix(grow[k], grown[k], still ? 1 : go * 0.8);
        settle();
        shadow();
      }
      side += ((chosen >= 0 ? 0.42 : want.stop >= 0 ? -0.4 : side) - side) * go * 0.6;
      turn += (want.turn - turn) * slowGo;
      for (const k in live) live[k] += (want[k] - live[k]) * slowGo;
      look += (mouse - look) * go * 0.5;
      if (now - awake < 6000 && breath) sway += dt;
      const there = world && painter?.ready;
      if (there && !shown) {
        shown = now;
        canvas.classList.add("on");
      }
      if (fly < 0 && there) fly = still || plain || rise > 0.02 || want.rise > 0.02 || want.isle >= 0 ? FLIGHT : 0;
      if (want.ink > 0.5) fly = FLIGHT;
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
      if (fly >= 0 && fly < FLIGHT) {
        /* scrolling on doesn't wait for the flight to end, and the flight catches up */
        fly = Math.min(FLIGHT, fly + (Math.min(250, raw) / 1000) * (rise > 0.004 ? 5 : 1));
        redraw = true;
      }

      /* evening falls during the flight; on the way to the map the day comes back */
      const evening = want.isle >= 0 || want.ink > 0.5 ? 0 : 1 - ease(clamp(rise / 0.85, 0, 1)),
        fallen = fly < 0 ? 0 : ease(clamp((fly - 2.6) / (FLIGHT - 3), 0, 1));
      shone = mix(hour, mix(0.36, DUSK, fallen), n > 0.5 ? 0 : evening);
      if (Math.abs(shone - drawn) > (still ? 1e-4 : 0.0035)) {
        drawn = shone;
        tint = hourOf(shone);
        version++;
        redraw = true;
        shadow();
        if (plain || still || Math.abs(shone - hour) < 0.004 || now - told > 240) {
          told = now;
          onHour?.(tint);
        }
      }
      if (rise < 0.5 && want.isle < 0) {
        if (still) swarm.T = 99;
        else if (fly > STARS || fly >= FLIGHT) swarm.T += Math.min(250, raw) / 1000;
      }
      swarm.out = want.isle >= 0 || want.ink > 0.5 ? 1 : clamp(rise / 0.3, 0, 1);
      swarm.mouse = pointer && !still ? [pointer.x, pointer.y, clamp(1 - (now - pointer.t - 1500) / 1500, 0, 1)] : [0, 0, 0];

      const asp = W / HH,
        air = opening(fly < 0 ? FLIGHT : fly, asp),
        wide0 = slim ? 50 : 40,
        fov = (mix(want.isle >= 0 ? wide0 : mix(air.f, wide0, c), wide0, n) * Math.PI) / 180,
        tan = Math.tan(fov / 2);
      const swing = still || plain ? 0 : Math.sin(sway * 0.00006) * 0.12 + look * 0.22,
        isle = want.isle >= 0 ? names[want.isle] : null;
      /* turned to one side, the islands need more room */
      const [ya, yb] = [Math.cos(hand.yaw), Math.sin(hand.yaw)],
        tan1 = Math.tan((wide0 * Math.PI) / 360),
        far = Math.max((Math.hypot(Z * ya, X * yb) * (slim ? (1.02 * HH) / (HH - 176) : Math.max(1.12, (0.96 * HH) / (HH - 60 - want.foot)))) / tan1, (Math.hypot(X * ya, Z * yb) * 1.02) / (tan1 * asp));
      /* the low view: the opening shore, or a flight around one island */
      let low = [air.e[0], air.e[1] + SEA, air.e[2]],
        lowAt = [air.a[0], air.a[1] + SEA, air.a[2]];
      if (!isle) low = spin(low.map((v, i) => lowAt[i] + (v - lowAt[i]) * live.lift), lowAt, (swing * 1.3 + live.pan) * air.free);
      if (isle) {
        const a = live.round + swing * 0.5,
          d = isle.reach + (slim ? 1.02 : 0.86);
        lowAt = [isle.mid[0], 0.1, isle.mid[1]];
        low = [lowAt[0] + Math.sin(a) * d, slim ? 0.42 : 0.3, lowAt[2] + Math.cos(a) * d];
      }
      const follow = snap || fly < FLIGHT ? 1 : Math.min(1, slowGo * 1.4);
      for (let i = 0; i < 3; i++) {
        low0[i] += (low[i] - low0[i]) * follow;
        at0[i] += (lowAt[i] - at0[i]) * follow;
      }
      snap = false;
      const lean = 1.37 - hand.tip,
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
        nr = fly < FLIGHT ? 0.015 : 0.05,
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
        sy = mix(isle ? (slim ? 0.62 : 0.24) : air.sy, slim ? -54 / HH : (56 - want.foot) / HH, c) * (1 - n) - (slim ? 0.5 * n : 0) + live.drop;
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
      if (moving || stirred === now) {
        old = m;
        moved = now;
        sharpness(breath && settled() ? restQuality : moveQuality);
      } else if (now - moved > 200) sharpness(breath && !settledInk() ? restQuality : 1);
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
      if (painter?.fading || (swarm.T > 0 && swarm.T < 5 && swarm.out < 1)) redraw = true;
      const scene = moving || redraw || lensMoves || (breath && !settledInk());
      redraw = false;
      if (scene) {
        /* the painter has the sea at zero */
        const g = m.slice();
        for (let i = 0; i < 4; i++) g[12 + i] += SEA * m[4 + i];
        painter?.draw({
          m: g,
          eye: [eye[0], eye[1] - SEA, eye[2]],
          ray: [...x.map((v) => (v * asp) / f), ...y.map((v) => v / f), ...z.map((v, i) => (x[i] * sx * asp) / f + (y[i] * sy) / f - v)],
          top: up,
          swarm,
          radius,
          neg: want.neg,
          t: (now / 1000) % 3600,
          lens,
          tint,
          version,
          /* one row of the screen as lines of sight: how far they go down, how long they are, and how they spread */
          rays(py, wide) {
            const k = (1 - (2 * py) / HH + sy) / f,
              d = [0, 1, 2].map((i) => y[i] * k - z[i]);
            return { down: -d[1], len: dot(d, d), left: ((wide / W - 1 + sx) * asp) / f, step: (2 * wide * asp) / (W * f) };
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

      /* labels belong to the map; the opening has only the one name */
      const named = isle ? 1 : Math.max(clamp(up * 4 - 2, 0, 1), clamp(near * 3, 0, 1));

      /* routes */
      const on = hover >= 0 ? hover : f0,
        lit = (i) =>
          lights
            ? lights.has(i)
            : on < 0 || i === on || edges.some((e) => (e.a === on && e.b === i) || (e.b === on && e.a === i));
      /* an empty layer still costs time, so it leaves while there is nothing on it: the opening and the flight */
      const blank = !plain && named <= 0 && up < 0.02 && n < 0.02 && lens[2] === 0;
      if (blank !== wasBlank) {
        wasBlank = blank;
        overlay.style.visibility = blank ? "hidden" : "";
      }
      if (!blank) ctx.clearRect(0, 0, W, HH);
      if (shown && now - shown > 600) canvas.parentElement.classList.toggle("solid", !plain);
      if (plain && stars && swarm.out < 1) {
        const go = ease(clamp(swarm.T / 1.6, 0, 1)),
          fly2 = swarm.out ** 2;
        for (let i = 0; i < stars.length; i += 8) {
          const big = stars[i + 4] ** 3,
            r = (1.2 + big * 1.5) * swarm.size;
          ctx.globalAlpha = (0.6 + 0.4 * stars[i + 7]) * go * (1 - swarm.out);
          ctx.fillStyle = stars[i + 7] > 0.5 ? "#fff0d0" : "#dfe8ff";
          ctx.fillRect(mix(stars[i + 2], stars[i], go) + (stars[i + 6] - 0.5) * 900 * fly2, mix(stars[i + 3], stars[i + 1], go) + (stars[i + 7] - 0.7) * 900 * fly2, r, r);
        }
        ctx.globalAlpha = 1;
      }
      ctx.lineCap = "round";
      for (const e of up > 0.02 || n > 0.02 || isle ? edges : []) {
        const hot = lights ? lights.has(e.a) && lights.has(e.b) : on >= 0 && (e.a === on || e.b === on);
        if (!hot && !e.main) continue;
        let alpha = hot ? 0.95 * Math.max(up, n, isle ? 1 : 0) : (lights || on >= 0 ? 0.16 : 0.62) * up;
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
      for (const s of named > 0.5 ? bees : [])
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
                const r = project(...namedAt(d)),
                  w = nameWidths[names.indexOf(d)];
                return [r[0] - w / 2, r[1] - 16, w];
              })
            : [],
        order = projects
          .map((_, i) => i)
          .sort((a, b) => (b === on) - (a === on) || projects[b].size - projects[a].size);
      const off = named <= 0;
      for (const i of off && allOff ? [] : order) {
        const [a, b] = place[i],
          g = ground(a, b),
          r = project(a, g, b),
          t = tags[i],
          pole = isle && chosen < 0 ? 14 : mix(slim ? 30 : 44, 9, c),
          w = widths[i],
          th = tall;
        let show =
          named > 0 &&
          r[2] > 0.1 &&
          r[0] > 4 &&
          r[0] < W - 4 &&
          r[1] > 56 &&
          r[1] < HH - (up > 0.9 ? want.foot : 4) &&
          !want.quiet &&
          !(lights && !lights.has(i)) &&
          !(isle && chosen < 0 && (projects[i].field !== want.isle || r[1] > HH * 0.72)) &&
          !(n > 0.3 && i !== f0);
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
        /* on the map the keyboard reaches every project, elsewhere only the ones in sight */
        t.style.visibility = show || (up > 0.9 && !(lights && !lights.has(i))) ? "" : "hidden";
        t.classList.toggle("on", i === on || (on < 0 && i === target && c < 0.5));
        t.style.transform = `translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`;
        t.lastChild.style.transform = `translate(${(left - r[0]).toFixed(1)}px,${(y - r[1]).toFixed(1)}px)`;
        t.firstChild.style.height = Math.max(0, r[1] - y - th) + "px";
        if (i === hover && show && chosen < 0) onHover?.(i, left, y, w, th);
      }
      (off && allOff ? [] : names).forEach((d) => {
        const r = project(...namedAt(d));
        const o = r[1] < 62 ? 0 : Math.max(0, up * 1.6 - 0.6) * clamp(1 - live.ink * 5, 0, 1);
        d.e.style.opacity = lights && ![...lights].some((i) => projects[i].field === names.indexOf(d)) ? o * 0.3 : o;
        d.e.style.visibility = o > 0.02 ? "" : "hidden";
        d.e.style.pointerEvents = o > 0.5 && chosen < 0 && want.ink < 0.5 ? "" : "none";
        d.e.style.transform = `translate(-50%,-50%) translate(${r[0].toFixed(1)}px,${r[1].toFixed(1)}px)`;
      });
      allOff = off;
      if (swarm.T > 3.1 && !written) {
        written = true;
        onName?.();
      }
      const v = [up, n, live.ink, ...(there && live.ink < 0.001 && now - shown > 1200 ? [0, 0] : [hz / HH, sunX / W]), lens[2] && lens[0], lens[2] && lens[1], lens[2], want.isle, tint.night, named].map((x) => (+x).toFixed(3)).join();
      if (v !== viewWas) {
        viewWas = v;
        onView?.(up, n, radius, { hz, sunX, sunY: ahead < -0.1 ? ((1 - (f * dirY) / -ahead + sy) / 2) * HH : -9999, lens, isle: want.isle, named });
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
        fly >= FLIGHT &&
        !painter?.fading &&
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
        if (++count === 8) {
          const mean = slow / 8;
          if (mean > 24 && moveQuality > (plain ? 0.3 : 0.42)) {
            best = moveQuality;
            moveQuality = Math.max(plain ? 0.3 : 0.42, moveQuality * (mean > 45 ? 0.65 : 0.8));
            if (!plain) restQuality = Math.min(restQuality, Math.max(0.6, moveQuality * 1.25));
          } else if (mean < 17.5 && !plain && ++quick > 2 && moveQuality < 1) {
            /* fast enough: sharper again, but not up to where it was too slow before */
            quick = 0;
            moveQuality = Math.min(moveQuality * 1.15, best < 1 ? best * 0.92 : 1);
          }
          slow = count = 0;
        }
      } else if (breath && gap < 400) {
        slow += gap;
        if (++count === 8) {
          const mean = slow / 8;
          if (mean > 38 && restQuality > 0.6) restQuality = Math.max(0.6, restQuality * 0.85);
          else if (mean < 34 && restQuality < 1 && ++quick > 3 && restQuality < best) restQuality = Math.min(1, restQuality * 1.06);
          /* still too much work: the sea holds its breath, and one last sharp picture stays */
          lazy = mean > 50 && restQuality <= 0.6 ? lazy + 1 : 0;
          if (lazy > 3) breath = false;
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
    hire();
    onHour?.(tint);
    /* turn the land by hand; a short press sends the swarm there */
    {
      const world = overlay.parentElement,
        loose = () => chosen < 0 && ((want.rise > 0.98 && want.ink < 0.02) || want.isle >= 0 || (want.rise < 0.02 && fly >= FLIGHT));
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
        const most = want.rise < 0.02 && want.isle < 0 ? 0.6 : 1.4;
        hand.toYaw = clamp(from.yaw - (dx / innerWidth) * 2.6, -most, most);
        if (want.isle < 0 && want.rise > 0.98 && e.pointerType === "mouse") hand.toTip = clamp(from.tip - (dy / innerHeight) * 1.3, 0, 0.72);
        if (still) run();
      });
      const drop = (e) => {
        world.classList.remove("held");
        if (from && !from.far && e.type === "pointerup" && want.isle < 0 && want.rise > 0.98) press(e.clientX, e.clientY);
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
        /* a mountain opens its project; anywhere else, the swarm comes to have a look */
        if (p[1] > SEA + 0.012) {
          const near = place.map(([a, b]) => Math.hypot(a - p[0], b - p[2])),
            i = near.indexOf(Math.min(...near));
          if (near[i] < 0.13 && !(lights && !lights.has(i))) return onPick(i);
        }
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
        for (let k = 0; k < K; k++) grown[k] = !lights || lights.has(k) ? 1 : 0;
        if (lights && !lights.has(target)) aim([...lights][0]);
        run();
      },
      time(k) {
        hour = clamp(k, 0, 1);
        redraw = true;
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
        /* turned on at the start of the page, the flight begins again */
        if (!v && !plain && want.rise < 0.02 && want.isle < 0 && want.ink < 0.5) {
          fly = swarm.T = 0;
          written = false;
          snap = true;
        } else if (!v && written) onName?.();
        redraw = true;
        resize = true;
        run();
      },
      isles: names.map((d) => d.mid),
      /* the coast as seen from above, for the small map in the corner */
      get coast() {
        return world && { ...world, place };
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
  /* the shape of the land for one kind of window, and all of them, built ahead of time */
  function plan(projects, slim, dense) {
    const [X, Z] = slim ? [0.86, 1.5] : [1.75, 1];
    return { NX: Math.round((slim ? 500 : 1000) * dense), NZ: Math.round((slim ? 872 : 571) * dense), X, Z, place: layout(projects, X, Z, slim), sizes: projects.map((p) => p.size) };
  }
  const kept = (projects) =>
    [false, true].flatMap((slim) =>
      [1, 0.75].map((dense) => {
        const o = plan(projects, slim, dense),
          W = Terrain.make(o);
        return { name: `${o.NX}x${o.NZ}.bin`, bytes: Terrain.pack(W, o, Terrain.shade(W, hourOf(0.36).L)) };
      }),
    );

  return { start, layout, links, kept };
})();
