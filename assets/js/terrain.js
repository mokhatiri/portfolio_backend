/* The land, from bare noise to finished mountains: heights, running water that cuts gullies, light and
   shade, woods and villages. Heavy work, so the page runs this file beside itself as a worker. */
"use strict";
const Terrain = (() => {
  const mix = (a, b, k) => a + (b - a) * k,
    clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
    sm = (a, b, v) => {
      const k = clamp((v - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    },
    unit = (v) => {
      const l = Math.hypot(...v);
      return v.map((x) => x / l);
    };
  /* repeatable random numbers */
  const RND = new Float32Array(65536);
  {
    let s = 1234567;
    for (let i = 0; i < 65536; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) | 0;
      RND[i] = (s >>> 8) / 16777216;
    }
  }
  const rnd = (i, j, k = 0) => RND[(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & 65535];
  const value = (x, y, k) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    let u = x - i,
      v = y - j;
    u = u * u * u * (u * (u * 6 - 15) + 10);
    v = v * v * v * (v * (v * 6 - 15) + 10);
    return mix(mix(rnd(i, j, k), rnd(i + 1, j, k), u), mix(rnd(i, j + 1, k), rnd(i + 1, j + 1, k), u), v);
  };
  const fbm = (x, y, o, k = 0) => {
    let s = 0,
      a = 0.5,
      m = 0;
    for (let i = 0; i < o; i++) {
      s += value(x, y, k + i) * a;
      m += a;
      a *= 0.5;
      [x, y] = [x * 1.6 - y * 1.2, x * 1.2 + y * 1.6];
    }
    return s / m;
  };

  /* water running down a slope cuts gullies along it; small ones branch off the big ones */
  function erode(y, NX, NZ, cell, { sizes, depth }) {
    const gx = new Float32Array(NX * NZ),
      gz = new Float32Array(NX * NZ),
      sinT = new Float32Array(1024).map((_, i) => Math.cos((i / 1024) * Math.PI * 2));
    for (const [n, size] of sizes.entries()) {
      const r = Math.max(1, Math.round((size / cell) * 0.22));
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const v = j * NX + i;
          gx[v] = (y[j * NX + Math.min(NX - 1, i + r)] - y[j * NX + Math.max(0, i - r)]) / (2 * r * cell);
          gz[v] = (y[Math.min(NZ - 1, j + r) * NX + i] - y[Math.max(0, j - r) * NX + i]) / (2 * r * cell);
        }
      const k = cell / size,
        amp = depth * size;
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const v = j * NX + i;
          if (y[v] < -0.012) continue;
          const s = Math.hypot(gx[v], gz[v]);
          if (s < 0.06) continue;
          const pull = Math.min(1, s * 1.7) / s,
            dx = -gz[v] * pull * 1024,
            dz = gx[v] * pull * 1024,
            px = i * k,
            pz = j * k,
            ci = Math.floor(px),
            cj = Math.floor(pz);
          let sum = 0,
            w = 0;
          for (let b = -1; b <= 1; b++)
            for (let a = -1; a <= 1; a++) {
              const ox = px - ci - a - rnd(ci + a, cj + b, 40 + n),
                oz = pz - cj - b - rnd(ci + a, cj + b, 60 + n);
              let q = 1.4 - ox * ox - oz * oz;
              if (q <= 0) continue;
              q *= q;
              sum += sinT[(ox * dx + oz * dz) & 1023] * q;
              w += q;
            }
          if (w) y[v] += (sum / w - 0.55) * amp * Math.min(1, s * 1.5) * sm(-0.012, 0.03, y[v]);
        }
    }
  }
  function blur(src, NX, NZ, r) {
    const a = new Float32Array(src.length),
      b = new Float32Array(src.length);
    for (let j = 0; j < NZ; j++) {
      let s = 0;
      const o = j * NX;
      for (let i = -r; i <= r; i++) s += src[o + clamp(i, 0, NX - 1)];
      for (let i = 0; i < NX; i++) {
        a[o + i] = s / (2 * r + 1);
        s += src[o + Math.min(NX - 1, i + r + 1)] - src[o + Math.max(0, i - r)];
      }
    }
    for (let i = 0; i < NX; i++) {
      let s = 0;
      for (let j = -r; j <= r; j++) s += a[clamp(j, 0, NZ - 1) * NX + i];
      for (let j = 0; j < NZ; j++) {
        b[j * NX + i] = s / (2 * r + 1);
        s += a[Math.min(NZ - 1, j + r + 1) * NX + i] - a[Math.max(0, j - r) * NX + i];
      }
    }
    return b;
  }
  const grid = (NX, NZ, X, Z) => ({ NX, NZ, X, Z, y: new Float32Array(NX * NZ), cell: (2 * X) / (NX - 1) });

  /* how far a point is from the end of the picture, against its shorter side */
  const edge = ({ NX, NZ }, i, j) => Math.min(i, NX - 1 - i, j, NZ - 1 - j) / Math.min(NX, NZ);

  /* the islands: every project is a mountain, projects of one field share an island */
  function islands({ NX, NZ, X, Z, place, sizes }) {
    const W = grid(NX, NZ, X, Z),
      { y, cell } = W;
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const x = ((i / (NX - 1)) * 2 - 1) * X,
          z = ((j / (NZ - 1)) * 2 - 1) * Z,
          wx = x + (fbm(x * 2.6 + 9, z * 2.6, 4, 1) - 0.5) * 0.42,
          wz = z + (fbm(x * 2.6, z * 2.6 + 31, 4, 2) - 0.5) * 0.42;
        let m = 0;
        for (let k = 0; k < sizes.length; k++) {
          const e = ((wx - place[k][0]) ** 2 + (wz - place[k][1]) ** 2) / 0.036;
          if (e < 7) m += (0.35 + sizes[k]) * Math.exp(-e);
        }
        const land = 1 - Math.exp(-1.5 * m);
        let base = land * (0.62 + 0.95 * fbm(x * 3 + 4, z * 3 + 7, 5, 3)) - 0.42;
        /* no project may end up under water */
        for (let k = 0; k < sizes.length; k++) {
          const e = ((x - place[k][0]) ** 2 + (z - place[k][1]) ** 2) / 0.009;
          if (e < 4) base = Math.max(base, 0.34 * Math.exp(-e) - 0.02);
        }
        /* the shore turns back before the end of the picture */
        base -= 0.7 * (1 - sm(0.006, 0.055, edge(W, i, j)));
        if (base < 0) {
          y[j * NX + i] = -0.4 * (1 - Math.exp(base * 2.4)) * (0.55 + 0.9 * fbm(x * 2.2, z * 2.2 + 5, 3, 12)) - 0.0004;
          continue;
        }
        const vx = x + (fbm(x * 7, z * 7, 3, 5) - 0.5) * 0.09,
          vz = z + (fbm(x * 7 + 4, z * 7 + 4, 3, 6) - 0.5) * 0.09,
          ridge = 1 - Math.abs(fbm(x * 6.5, z * 6.5 + 3, 4, 7) * 2 - 1);
        let peak = 0;
        for (let k = 0; k < sizes.length; k++) {
          const r = Math.hypot(vx - place[k][0], vz - place[k][1]) / 0.19;
          /* a sharp top on a wide foot */
          if (r < 1.7) peak = Math.max(peak, sizes[k] ** 1.25 * (0.5 * Math.exp(-r * 2.2) + 0.5 * Math.exp(-r * r * 2.4) - 0.015));
        }
        y[j * NX + i] = base * 0.075 + base * base * 0.18 * ridge + peak * 0.235 * sm(0, 0.3, base) * (0.72 + 0.5 * ridge);
      }
    erode(y, NX, NZ, cell, { sizes: [0.085, 0.042, 0.021, 0.011], depth: 0.21 });
    return Object.assign(W, { snow: 0.155, dry: 0.012, steep: 0.28, tree: 0.11, size: 0.0075, grove: 6, lamps: 700 });
  }
  /* a small picture stretched over the whole land: 0 is sunk, 255 is up */
  const sample = ({ w, h, d }, u, v) => {
    if (w < 2) return d[0] / 255;
    const x = clamp(u * w - 0.5, 0, w - 1.001),
      y = clamp(v * h - 0.5, 0, h - 1.001),
      i = x | 0,
      j = y | 0,
      o = j * w + i;
    return mix(mix(d[o], d[o + 1], x - i), mix(d[o + w], d[o + w + 1], x - i), y - j) / 255;
  };
  const sunk = (y, g) => y * g - (1 - g) * 0.22;

  /* how much sun reaches each point: walk towards the sun and see what stands in the way.
     low says how far each part stands out of the water, for mountains that have gone under */
  function shade({ NX, NZ, X, y }, L, low) {
    const cell = (2 * X) / (NX - 1),
      V = NX * NZ,
      solid = new Float32Array(V),
      out = new Uint8Array(V);
    let top = 0;
    for (let j = 0, v = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++, v++) {
        const h = low ? sunk(y[v], sample(low, i / (NX - 1), j / (NZ - 1))) : y[v];
        solid[v] = h > 0 ? h : 0;
        if (h > top) top = h;
      }
    const flat = Math.hypot(L[0], L[2]) || 1e-6,
      climb = (L[1] / flat) * cell,
      far = Math.min(260, Math.ceil(top / climb)),
      ks = [],
      di = [],
      dj = [];
    for (let k = 1.5; k < far; k += k < 24 ? 1 : 2) {
      ks.push(k);
      di.push(Math.round((L[0] / flat) * k));
      dj.push(Math.round((L[2] / flat) * k));
    }
    const lit = new Float32Array(V);
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const v = j * NX + i,
          h = solid[v] + 0.0008;
        let l = 1;
        for (let n = 0; n < ks.length; n++) {
          const u = i + di[n],
            w = j + dj[n];
          if (u < 0 || w < 0 || u >= NX || w >= NZ) break;
          const k = ks[n],
            ray = h + k * climb;
          if (ray > top) break;
          const over = solid[w * NX + u] - ray;
          if (over > -0.004) {
            l = Math.min(l, 0.5 - over / (0.004 + k * cell * 0.06));
            if (l <= 0) {
              l = 0;
              break;
            }
          }
        }
        lit[v] = l;
      }
    const soft = blur(lit, NX, NZ, 1);
    for (let v = 0; v < V; v++) out[v] = soft[v] * 255;
    return out;
  }

  /* a number in 16 bits, the way the graphics card keeps it */
  const F = new Float32Array(1),
    B = new Int32Array(F.buffer);
  const half = (v) => {
    F[0] = v;
    const b = B[0],
      e = ((b >> 23) & 255) - 112;
    return e <= 0 ? 0 : ((b >> 16) & 32768) | (Math.min(e, 30) << 10) | ((b >> 13) & 1023);
  };

  /* slopes, corners, crests, woods and villages: everything about the land that never changes */
  function finish(W) {
    const { NX, NZ, X, Z, y, cell } = W,
      V = NX * NZ;
    /* the sea floor falls away towards the edge, so the open sea can take over unseen */
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const v = j * NX + i;
        if (y[v] >= 0) continue;
        const e = edge(W, i, j);
        /* gently near a shore, so that a beach never becomes a wall */
        y[v] = mix(y[v], -0.5, Math.max((1 - sm(0.02, 0.24, e)) * sm(0.015, 0.11, -y[v]), 1 - sm(0, 0.03, e)));
      }
    const solid = y.map((v) => Math.max(v, 0)),
      form = new Uint16Array(V * 4),
      idx = new Uint32Array(((NX - 1) >> 1) * ((NZ - 1) >> 1) * 6),
      cover = new Uint8Array(V * 4),
      b1 = blur(solid, NX, NZ, 3),
      b2 = blur(solid, NX, NZ, 10),
      b3 = blur(solid, NX, NZ, 32),
      trees = [],
      lamps = [];
    for (let j = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        const v = j * NX + i,
          h = y[v],
          gx = (y[j * NX + Math.min(NX - 1, i + 1)] - y[j * NX + Math.max(0, i - 1)]) / (2 * cell),
          gz = (y[Math.min(NZ - 1, j + 1) * NX + i] - y[Math.max(0, j - 1) * NX + i]) / (2 * cell),
          open = clamp(1 - Math.max(0, b1[v] - solid[v]) * 26 - Math.max(0, b2[v] - solid[v]) * 8 - Math.max(0, b3[v] - solid[v]) * 2.4, 0.22, 1),
          crest = clamp(0.5 + (solid[v] - b1[v]) * 60 + (solid[v] - b2[v]) * 9, 0, 1);
        let wood = 0;
        if (h > W.dry && h < W.tree) {
          const x = ((i / (NX - 1)) * 2 - 1) * X,
            z = ((j / (NZ - 1)) * 2 - 1) * Z,
            steep = 1 - 1 / Math.hypot(1, gx, gz);
          wood =
            sm(0.43, 0.56, fbm(x * W.grove + 7, z * W.grove + 3, 3, 9) + (1 - crest) * 0.12) *
            sm(W.dry, W.dry * 2, h) *
            (1 - sm(W.tree * 0.7, W.tree, h)) *
            (1 - sm(W.steep, W.steep + 0.16, steep));
          if (wood > 0.25 && rnd(i, j, 77) < (wood * cell * cell) / (W.size * W.size) / 0.62) {
            const s = W.size * (0.65 + 0.8 * rnd(i, j, 78));
            trees.push(x + (rnd(i, j, 79) - 0.5) * cell, h - s * 0.12, z + (rnd(i, j, 80) - 0.5) * cell, s, v, rnd(i, j, 81));
          }
        }
        form[v * 4] = half(h);
        form[v * 4 + 1] = half(gx);
        form[v * 4 + 2] = half(gz);
        form[v * 4 + 3] = half(open);
        cover[v * 4] = wood * 255;
        cover[v * 4 + 1] = crest * 255;
        cover[v * 4 + 2] = open * 255;
        cover[v * 4 + 3] = 255;
      }
    /* lamps stand together on flat ground near the water */
    for (let n = 0; n < 200000 && lamps.length < W.lamps * 4; n++) {
      const i = 2 + Math.floor(rnd(n, 1, 92) * (NX - 4)),
        j = 2 + Math.floor(rnd(n, 2, 92) * (NZ - 4)),
        v = j * NX + i,
        x = ((i / (NX - 1)) * 2 - 1) * X,
        z = ((j / (NZ - 1)) * 2 - 1) * Z;
      if (y[v] < 0.006 || y[v] > 0.06 || Math.hypot(y[v + 1] - y[v - 1], y[v + NX] - y[v - NX]) > 1.8 * cell) continue;
      if (fbm(x * 5 + 40, z * 5, 2, 13) < 0.5) continue;
      lamps.push(x, y[v] + 0.004, z, 0.6 + rnd(n, 3, 92) * 0.7);
    }
    /* the mesh uses every second point; the light on it still knows them all */
    for (let j = 0, q = 0; j + 2 < NZ; j += 2)
      for (let i = 0; i + 2 < NX; i += 2) {
        const a = j * NX + i,
          b = a + 2 * NX;
        idx[q++] = a;
        idx[q++] = b;
        idx[q++] = a + 2;
        idx[q++] = a + 2;
        idx[q++] = b;
        idx[q++] = b + 2;
      }
    return Object.assign(W, { idx, form, cover, trees: new Float32Array(trees), lamps: new Float32Array(lamps) });
  }
  const make = (o) => finish(islands(o));
  return { mix, clamp, sm, unit, fbm, rnd, blur, make, shade, sample, sunk };
})();

/* as a worker: make the land once, then work out its shadows again whenever the light or the land changes */
if (typeof document === "undefined") {
  let W;
  onmessage = ({ data: { make, L, low } }) => {
    if (make) {
      W = Terrain.make(make);
      const lit = Terrain.shade(W, L);
      /* the worker keeps the heights; everything else moves to the page */
      postMessage({ land: { ...W, y: W.y.slice() }, lit }, [W.idx.buffer, W.form.buffer, W.cover.buffer, W.trees.buffer, W.lamps.buffer, lit.buffer]);
    } else {
      const lit = Terrain.shade(W, L, low);
      postMessage({ lit }, [lit.buffer]);
    }
  };
}
