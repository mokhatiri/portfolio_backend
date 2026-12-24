"use strict";
/* five small 3D things behind the titles in "Nobody asked.": a tagine, headphones, a screen, a book and a pool.
   Each is drawn very small with real light and depth, then that little picture is printed in dots, like the photo.
   One hidden WebGL canvas serves them all; they only move while they are on the screen */
{
  const slots = [...document.querySelectorAll(".thing")],
    root = document.documentElement,
    TAU = Math.PI * 2,
    clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    soft = (k) => k * k * (3 - 2 * k),
    /* 0, up to 1 between a and b, back to 0 between c and d */
    pulse = (t, a, b, c, d) => soft(clamp((t - a) / (b - a))) * (1 - soft(clamp((t - c) / (d - c))));

  /* matrices, column by column */
  const mul = (a, b) => {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
      return o;
    },
    move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
    size = (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
    turnX = (a, c = Math.cos(a), s = Math.sin(a)) =>
      new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]),
    turnY = (a, c = Math.cos(a), s = Math.sin(a)) =>
      new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]),
    turnZ = (a, c = Math.cos(a), s = Math.sin(a)) =>
      new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]),
    all = (...m) => m.reduce(mul);

  /* shapes: position and normal of every corner, three corners to a triangle */
  const quad = (o, p) => {
      for (const i of [0, 1, 2, 0, 2, 3]) o.push(...p[i][0], ...p[i][1]);
    },
    /* an outline turned around the upright axis */
    lathe = (line, n = 44) => {
      const o = [];
      for (let i = 0; i + 1 < line.length; i++) {
        const [r0, y0] = line[i],
          [r1, y1] = line[i + 1],
          l = Math.hypot(r1 - r0, y1 - y0) || 1,
          nr = (y1 - y0) / l,
          ny = (r0 - r1) / l;
        for (let k = 0; k < n; k++) {
          const at = (r, y, a) => [
              [r * Math.cos(a), y, r * Math.sin(a)],
              [nr * Math.cos(a), ny, nr * Math.sin(a)],
            ],
            a = (k / n) * TAU,
            b = ((k + 1) / n) * TAU;
          quad(o, [at(r0, y0, a), at(r0, y0, b), at(r1, y1, b), at(r1, y1, a)]);
        }
      }
      return o;
    },
    ring = (R, r, from = 0, to = TAU, n = 56, m = 14) => {
      const o = [],
        at = (a, b) => [
          [(R + r * Math.cos(b)) * Math.cos(a), (R + r * Math.cos(b)) * Math.sin(a), r * Math.sin(b)],
          [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)],
        ];
      for (let i = 0; i < n; i++)
        for (let k = 0; k < m; k++) {
          const a = from + ((to - from) * i) / n,
            c = from + ((to - from) * (i + 1)) / n,
            b = (k / m) * TAU,
            d = ((k + 1) / m) * TAU;
          quad(o, [at(a, b), at(c, b), at(c, d), at(a, d)]);
        }
      return o;
    },
    box = () => {
      const o = [];
      for (let f = 0; f < 3; f++)
        for (const s of [-1, 1]) {
          const n = [0, 0, 0],
            at = (u, v) => {
              const p = [0, 0, 0];
              p[f] = s / 2;
              p[(f + 1) % 3] = u / 2;
              p[(f + 2) % 3] = v / 2;
              return [p, n];
            };
          n[f] = s;
          quad(o, [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)]);
        }
      return o;
    },
    /* a flat sheet, and the four sides under it; the waves are made while drawing */
    pool = (n = 44) => {
      const o = [],
        p = (i) => (i / n) * 2 - 1;
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < n; k++) {
          const at = (a, b) => [
            [p(a), 1, p(b)],
            [0, 1, 0],
          ];
          quad(o, [at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)]);
        }
        for (const s of [-1, 1]) {
          const x = (a, y) => [
              [p(a), y, s],
              [0, 0, s],
            ],
            z = (a, y) => [
              [s, y, p(a)],
              [s, 0, 0],
            ];
          quad(o, [x(i, 0), x(i + 1, 0), x(i + 1, 1), x(i, 1)]);
          quad(o, [z(i, 0), z(i + 1, 0), z(i + 1, 1), z(i, 1)]);
        }
      }
      return o;
    },
    /* one leaf of a book, flat; it is bent while drawing */
    leaf = (n = 18) => {
      const o = [],
        at = (u, v) => [
          [u, 0, v],
          [0, 1, 0],
        ];
      for (let i = 0; i < n; i++) quad(o, [at(i / n, -1), at(i / n, 1), at((i + 1) / n, 1), at((i + 1) / n, -1)]);
      return o;
    },
    arc = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n)),
    shapeList = () => ({
      ball: lathe(
        arc(18, (u) => [Math.sin(u * Math.PI), -Math.cos(u * Math.PI)]),
        30,
      ),
      box: box(),
      bowl: lathe([
        [0, -0.6],
        [0.72, -0.6],
        [0.8, -0.52],
        [1.2, -0.16],
        [1.3, -0.1],
        [1.3, 0],
        [1.16, 0],
        [0.7, -0.34],
        [0, -0.4],
      ]),
      lid: lathe([
        ...arc(14, (u) => [0.17 + 0.95 * (1 - u) ** 1.55, u * 1.42]),
        [0.27, 1.5],
        [0.3, 1.6],
        [0.22, 1.7],
        [0, 1.73],
      ]),
      band: ring(1.12, 0.085, -0.12, Math.PI + 0.12),
      pad: ring(1.02, 0.13, 0.75, Math.PI - 0.75, 30),
      cup: lathe(
        [
          [0, -0.2],
          [0.4, -0.2],
          [0.55, -0.12],
          [0.6, 0],
          [0.56, 0.14],
          [0, 0.14],
        ],
        36,
      ),
      soft: ring(0.4, 0.19, 0, TAU, 36),
      wave: ring(1, 0.045, 0, TAU, 48, 8),
      pool: pool(),
      leaf: leaf(),
    });

  const VERT = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec3 n;
  uniform mat4 view, model; uniform vec4 lens; uniform float kind, t, hit; uniform vec2 bend;
  out vec3 at, nn, eye; out float lean;
  /* the height of the water, and how it leans */
  vec3 sea(vec2 q){
    float a = q.x*3.1 + t*1.7, b = q.y*3.7 - t*1.3 + q.x*1.4, r = length(q), c = r*11. - t*9., e = hit*exp(-r*1.6);
    vec2 d = vec2(cos(a)*3.1*.045 + cos(b)*1.4*.04, cos(b)*3.7*.04) + (r > .01 ? q/r : vec2(0.))*cos(c)*11.*.05*e;
    return vec3(sin(a)*.045 + sin(b)*.04 + sin(c)*.05*e, d);
  }
  void main(){
    vec3 q = p, m = n; lean = -9.;
    if(kind > 2.5 && kind < 3.5){ vec3 s = sea(p.xz); if(p.y > .5) q.y += s.x*2.6; if(n.y > .5){ m = normalize(vec3(-s.y*1.5, 1., -s.z*1.5)); lean = s.y*.8 - s.z*.6; } }
    /* a leaf starts at the spine at one angle and curls on from there */
    if(kind > 5.5){ float c = bend.y, f = bend.x + c*p.x; q.x = (sin(f) - sin(bend.x))/c; q.y = (cos(bend.x) - cos(f))/c; m = vec3(-sin(f), cos(f), 0.); }
    at = p;
    mat4 k = view*model;
    vec4 e = k*vec4(q, 1.);
    nn = mat3(transpose(inverse(mat3(k))))*m;
    eye = e.xyz;
    gl_Position = vec4(e.x*lens.x, e.y*lens.y, e.z*lens.z + lens.w, -e.z);
  }`,
    FRAG = `#version 300 es
  precision highp float;
  in vec3 at, nn, eye; in float lean; uniform float kind, tone, fade; out vec4 o;
  void main(){
    vec3 n = normalize(nn), v = normalize(-eye);
    if(dot(n, v) < 0.) n = -n;
    float lit = max(dot(n, normalize(vec3(-.55, .75, .6))), 0.), d = .13 + .8*pow(1. - lit, 1.4);
    float glint = pow(max(dot(n, normalize(vec3(-.55, .75, .6) + v)), 0.), 40.);
    d = mix(d, .55 + .45*d, tone) + .4*pow(1. - max(dot(n, v), 0.), 3.);
    /* painted bands and a zigzag on the tagine */
    if(kind > .5 && kind < 1.5){
      float a = atan(at.z, at.x), z = abs(fract(a*2.2282)*2. - 1.), y = at.y;
      float k = step(abs(y - .4 - (z - .5)*.2), .045) + step(abs(y - .16), .028) + step(abs(y - .64), .028);
      d = mix(d, .95, min(k, 1.)*.85);
    }
    /* the seams of a volleyball */
    if(kind > 1.5 && kind < 2.5){
      vec3 q = abs(at); vec2 s; float b;
      if(q.x > q.y && q.x > q.z){ s = at.yz/q.x; b = q.x; } else if(q.y > q.z){ s = at.zx/q.y; b = q.y; } else { s = at.xy/q.z; b = q.z; }
      float line = min(min(abs(s.x - .34), abs(s.x + .34)), 1. - max(abs(s.x), abs(s.y)));
      d = mix(d, 1., 1. - smoothstep(.03, .1, line));
    }
    /* water: the waves show in how they lean, the sides are darker the deeper they go */
    if(kind > 2.5 && kind < 3.5) d = lean > -8. ? clamp(.24 - lean*1.15, .05, .9) : .3 + .4*(1. - at.y);
    /* blocks: light on top, dark at the side, so they read as blocks even when they are four dots wide */
    if(kind > 3.5 && kind < 4.5){ vec3 q = abs(at); d = q.y > .499 ? .1 : q.x > .499 ? .95 : .2 + tone*.5; }
    /* steam is thick in the middle and nothing at the edge */
    if(kind > 4.5 && kind < 5.5) d = pow(max(dot(n, v), 0.), 1.4);
    /* a drawn page: three rows of panels, some split in two, each with its own grey */
    if(kind > 5.5){
      float w = at.x, h = at.z*.5 + .5, row = floor(h*3.), cut = fract(sin(row*7.3 + tone*31.)*43.7)*.4 + .32;
      float one = step(.45, fract(sin(row*3.1 + tone*17.)*91.3)), col = one*step(cut, w);
      vec2 lo = vec2(mix(.08, cut + .03, col), row/3. + .035), hi = vec2(one > .5 && col < .5 ? cut - .03 : .93, (row + 1.)/3. - .035);
      vec2 in2 = min(vec2(w, h) - lo, hi - vec2(w, h)); float in1 = min(in2.x, in2.y*1.6);
      float grey = fract(sin(row*5.7 + col*9.1 + tone*23.)*57.3), slant = step(.5, fract((w*1.3 + h*(grey - .5)*4.)*3.));
      float ink = in1 < 0. ? 0. : in1 < .035 ? 1. : mix(grey*.75, .15 + slant*.6, step(.55, grey));
      d = .08 + .3*pow(1. - lit, 1.4) + ink*.72;
    }
    d -= glint*.3*tone*step(kind, 2.5);
    o = vec4(clamp(d, .05, 1.)*fade, 0., 0., 1.);
  }`,
    FLAT = `#version 300 es
  void main(){ gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1)*4. - 1., 0., 1.); }`,
    DOTS = `#version 300 es
  precision highp float;
  uniform sampler2D small; uniform vec2 full; uniform float step_, foot; out vec4 o;
  void main(){
    vec2 p = gl_FragCoord.xy/step_;
    float best = 0.;
    /* every second row is shifted by half a dot; a big dot can reach into the row next to it */
    for(float k = -1.; k < 1.5; k++){
      float row = floor(p.y) + k, shift = mod(row, 2.)*.5, col = floor(p.x - shift);
      vec2 c = vec2(col + .5 + shift, row + .5);
      float d = texture(small, c*step_/full).r;
      /* paler at the foot, where the title stands in front */
      d *= mix(.2, 1., smoothstep(foot*.7, foot*1.5, c.y*step_/full.y));
      float side = c.x*step_/full.x;
      d *= smoothstep(0., .09, min(side, 1. - side))*smoothstep(0., .07, 1. - c.y*step_/full.y);
      float r = .7*sqrt(d);
      best = max(best, d < .02 ? 0. : clamp((r - distance(p, c))*step_ + .5, 0., 1.));
    }
    o = vec4(0., 0., 0., best);
  }`;

  const pan = document.createElement("canvas");
  let gl = null,
    run = null,
    /* the two programs, handed to the graphics card early so nobody waits for them later */
    pair = null;

  const begin = () => {
      const later = gl.getExtension("KHR_parallel_shader_compile"),
        make = (v, f) => {
          const p = gl.createProgram();
          for (const [type, text] of [
            [gl.VERTEX_SHADER, v],
            [gl.FRAGMENT_SHADER, f],
          ]) {
            const s = gl.createShader(type);
            gl.shaderSource(s, text);
            gl.compileShader(s);
            gl.attachShader(p, s);
          }
          gl.linkProgram(p);
          return p;
        };
      pair = [make(VERT, FRAG), make(FLAT, DOTS)];
      pair.done = () => !later || pair.every((p) => gl.getProgramParameter(p, later.COMPLETION_STATUS_KHR));
    },
    start = () => {
      if (!pair) begin();
      const program = (p) => {
          if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null;
          const u = {};
          for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
            const { name } = gl.getActiveUniform(p, i);
            u[name] = gl.getUniformLocation(p, name);
          }
          return { p, u };
        },
        [solid, dots] = pair.map(program);
      if (!solid || !dots) return false;

      /* all the shapes in one buffer */
      const at = {},
        data = [];
      for (const [k, v] of Object.entries(shapeList())) {
        at[k] = [data.length / 6, v.length / 6];
        for (const x of v) data.push(x);
      }
      const shapes = gl.createVertexArray(),
        none = gl.createVertexArray();
      gl.bindVertexArray(shapes);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      for (const i of [0, 1]) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12);
      }
      const small = gl.createTexture(),
        depth = gl.createRenderbuffer(),
        sheet = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, small);
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, k, v);

      /* put one shape down: which, where, how dark, how present, which pattern */
      const put = (shape, model, tone = 0, fade = 1, kind = 0) => {
        gl.uniformMatrix4fv(solid.u.model, false, model);
        gl.uniform1f(solid.u.tone, tone);
        gl.uniform1f(solid.u.fade, fade);
        gl.uniform1f(solid.u.kind, kind);
        gl.drawArrays(gl.TRIANGLES, ...at[shape]);
      };
      /* steam and sound: they add their dots and hide nothing */
      const mist = (shape, model, tone, fade, kind) => {
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.MAX);
        gl.depthMask(false);
        put(shape, model, tone, fade, kind);
        gl.depthMask(true);
        gl.blendEquation(gl.FUNC_ADD);
        gl.disable(gl.BLEND);
      };

      const SCENES = {
        kitchen: {
          look: [0.34, -0.1, -0.5, 8.1],
          draw(s, t, on) {
            const up = Math.max(pulse(t % 6, 0.6, 1.8, 4, 5), on);
            put("bowl", size(1), 0.55);
            for (let i = 0; i < 7; i++) {
              const a = i * 0.9,
                r = i ? 0.55 : 0;
              put(
                "ball",
                all(move(r * Math.cos(a), -0.12 + (i ? 0 : 0.14), r * Math.sin(a)), size(0.27)),
                i % 2 ? 0.75 : 0,
              );
            }
            /* the lid lifts off to one side */
            put("lid", all(move(up * 0.42, up * 0.62, 0), turnZ(-up * 0.42), turnY(t * 0.25), size(1)), 0, 1, 1);
            for (let i = 0; i < 9; i++) {
              const k = (t * 0.32 + i / 9) % 1,
                w = Math.sin(k * 5 + i * 2.1) * 0.16;
              mist(
                "ball",
                all(
                  move(-0.62 + (i % 3) * 0.32 + w, 0.15 + k * 2.3, 0.35 - (i % 2) * 0.5),
                  size(0.12 + 0.3 * Math.sin(k * Math.PI)),
                ),
                0,
                up * 0.34 * Math.sin(k * Math.PI),
                5,
              );
            }
          },
        },
        headphones: {
          look: [0.16, 0, 0.02, 7.3],
          draw(s, t, on) {
            const beat = Math.exp(-((t * 1.55) % 1) * 5) * (0.6 + on * 0.7),
              sway = turnY(0.55 + Math.sin(t * 0.6) * 0.5);
            put("band", sway, 0.5);
            put("pad", sway, 0);
            for (const w of [-1, 1]) {
              const side = all(
                sway,
                move(w * 1.13, -0.32, 0),
                turnZ((-w * Math.PI) / 2),
                size(1 + beat * 0.06, 1, 1.12 + beat * 0.06),
              );
              put("cup", side, 0.1);
              put("soft", all(side, move(0, -0.26, 0), turnX(Math.PI / 2)), 0.9);
              for (let i = 0; i < 3; i++) {
                const k = (t * 0.52 + i / 3) % 1;
                mist(
                  "wave",
                  all(side, move(0, 0.3 + k * 0.7, 0), turnX(Math.PI / 2), size(0.34 + k * 0.5)),
                  0.6,
                  (1 - k) * (0.45 + on * 0.5) * clamp(k * 6),
                );
              }
            }
          },
        },
        screen: {
          look: [0.2, 0, 0.2, 7],
          draw(s, t, on) {
            const W = 8,
              H = 5,
              C = 0.32,
              way = turnY(-0.6 + Math.sin(t * 0.45) * 0.26),
              z = (s.z ||= new Float32Array(W * H));
            put("box", all(way, size(W * C + 0.26, H * C + 0.26, 0.16)), 0.9);
            put("box", all(way, move(0, 0, 0.082), size(W * C + 0.04, H * C + 0.04, 0.02)), 0, 0.3);
            put("box", all(way, move(0, -1.05, -0.04), size(0.24, 0.3, 0.1)), 0.9);
            put("box", all(way, move(0, -1.2, 0), size(1.15, 0.07, 0.55)), 0.9);
            /* hills go by, one column at a time, and stand out of the screen as blocks */
            const far = Math.floor(t * 1.2);
            for (let i = 0; i < W; i++) {
              const x = i + far,
                hill = Math.round(2 + 1.1 * Math.sin(x * 0.62) + 0.6 * Math.sin(x * 1.37 + 1));
              for (let j = 0; j < H; j++) {
                const c = i * H + j,
                  sun = i === 6 && j === 4,
                  want = j < hill ? 0.3 + (hill - j < 2 ? 0.34 : 0.16) + on * 0.35 : sun ? 0.3 : 0;
                z[c] += (want - z[c]) * s.ease;
                if (z[c] > 0.015)
                  put(
                    "box",
                    all(
                      way,
                      move((i - (W - 1) / 2) * C, (j - (H - 1) / 2) * C, 0.09 + z[c] / 2),
                      size(C * 0.94, C * 0.94, z[c]),
                    ),
                    sun ? 0 : j === hill - 1 ? 0.15 : 0.45 + ((x * 7 + j * 5) % 3) * 0.25,
                    1,
                    4,
                  );
              }
            }
          },
        },
        pages: {
          look: [0.72, 0, -0.12, 7.6],
          draw(s, t, on) {
            const way = all(turnY(-0.32 + Math.sin(t * 0.4) * 0.22), move(0, -0.3 + Math.sin(t * 0.9) * 0.05, 0), size(1.45, 1.45, 1.08)),
              sheet = (from, curl, page) => {
                gl.uniform2f(solid.u.bend, from, curl);
                put("leaf", way, page, 1, 6);
              };
            put("box", all(way, move(0, -0.06, 0), size(2.08, 0.05, 2.12)), 1);
            /* both halves, a few leaves thick */
            for (let i = 0; i < 4; i++) {
              const a = 0.1 + i * 0.09;
              sheet(a, -a * 1.7, 0.31);
              sheet(Math.PI - a, a * 1.7, 0.77);
            }
            /* one leaf after the other goes over; under the mouse they go faster and follow each other */
            const turns = (s.turns = (s.turns || []).map((k) => k + s.dt * (0.42 + on * 0.6)).filter((k) => k < 1));
            if (!turns.length || (on > 0.3 && turns.at(-1) > 0.36)) turns.push(0);
            for (const turn of turns) {
              const k = soft(clamp(turn * 1.35)),
                a = 0.4 + k * (Math.PI - 0.8),
                lift = Math.sin(k * Math.PI);
              sheet(a - lift * 0.1, -0.66 * Math.cos(k * Math.PI) - lift * 1.1 + 0.001, k < 0.5 ? 0.31 : 0.77);
            }
          },
        },
        water: {
          look: [0.46, 0, 0.12, 7.7],
          draw(s, t, on) {
            /* the ball floats, then jumps and lands with a ring */
            const lap = 4.4 - on * 2.2,
              k = (s.lap = ((s.lap || 0) + s.dt / lap) % 1),
              a = clamp((k - 0.62) / 0.3),
              up = 4 * a * (1 - a) * 1.05,
              hit = k > 0.92 ? 1 : Math.exp(-(k + 0.08) * lap * 1.1),
              way = turnY(0.6 + t * 0.12);
            gl.uniform1f(solid.u.hit, k > 0.9 ? (k - 0.9) * 10 : hit);
            put("pool", all(way, move(0, -1.05, 0), size(1.42, 0.82, 1.42)), 0, 1, 3);
            put(
              "ball",
              all(
                move(0, 0.12 + up + Math.sin(t * 1.7) * 0.05 * (1 - a), 0),
                turnZ(-t * 0.35 - soft(a) * TAU * 0.5),
                turnX(0.5 + t * 0.22),
                size(0.52),
              ),
              0,
              1,
              2,
            );
          },
        },
      };

      run = (s, t) => {
        const w = s.w,
          h = s.h,
          ratio = Math.min(devicePixelRatio || 1, 2),
          step = s.step * ratio,
          W = Math.round(w * ratio),
          H = Math.round(h * ratio),
          /* two samples each way for one dot */
          tw = Math.ceil((W / step) * 2),
          th = Math.ceil((H / step) * 2),
          c = SCENES[s.name],
          [tilt, x, y, away] = c.look,
          zoom = 3.9;
        if (pan.width < W || pan.height < H) {
          pan.width = Math.max(pan.width, W);
          pan.height = Math.max(pan.height, H);
        }
        gl.bindFramebuffer(gl.FRAMEBUFFER, sheet);
        gl.bindTexture(gl.TEXTURE_2D, small);
        if (run.tw !== tw || run.th !== th) {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
          gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
          gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, tw, th);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, small, 0);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
          run.tw = tw;
          run.th = th;
        }
        gl.viewport(0, 0, tw, th);
        gl.enable(gl.DEPTH_TEST);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.useProgram(solid.p);
        gl.bindVertexArray(shapes);
        gl.uniformMatrix4fv(solid.u.view, false, all(move(x, y, -away), turnX(tilt + s.my * 0.22), turnY(s.mx * 0.32)));
        gl.uniform4f(solid.u.lens, (zoom * h) / w, zoom, -1.4, -5);
        gl.uniform1f(solid.u.t, t);
        c.draw(s, t, s.on);

        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
        gl.disable(gl.DEPTH_TEST);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(dots.p);
        gl.bindVertexArray(none);
        gl.uniform2f(dots.u.full, W, H);
        gl.uniform1f(dots.u.step_, step);
        gl.uniform1f(dots.u.foot, s.foot);
        gl.drawArrays(gl.TRIANGLES, 0, 3);

        if (s.el.width !== W || s.el.height !== H) {
          s.el.width = W;
          s.el.height = H;
        }
        s.g.clearRect(0, 0, W, H);
        s.g.drawImage(pan, 0, pan.height - H, W, H, 0, 0, W, H);
      };
      return true;
    };

  const things = slots.map((el, i) => ({
    el,
    g: el.getContext("2d"),
    name: el.dataset.thing,
    title: el.nextElementSibling,
    /* they don't all do their trick at the same moment */
    t: 1.9 + i * 0.7,
    on: 0,
    over: false,
    mx: 0,
    my: 0,
    px: 0,
    py: 0,
    seen: false,
    ease: 0.16,
    dt: 0,
  }));
  let raf = 0,
    last = 0;
  const calm = () => root.classList.contains("calm"),
    measure = (s) => {
      s.w = s.el.clientWidth;
      s.h = s.el.clientHeight;
      s.step = clamp(s.h / 66, 3, 5);
      /* how much of the picture the title covers */
      s.foot = clamp((s.el.getBoundingClientRect().bottom - s.title.getBoundingClientRect().top) / s.h);
      return s.w > 0 && s.h > 0;
    },
    tick = (now) => {
      raf = 0;
      if (!run || document.hidden || calm()) return;
      const dt = Math.min(0.06, (now - last) / 1000);
      /* forty pictures a second are plenty for dots, and leave the computer alone */
      if (dt < 0.022) return ask();
      last = now;
      for (const s of things)
        if (s.seen && measure(s)) {
          const k = 1 - Math.exp(-dt * 6);
          s.on += ((s.over ? 1 : 0) - s.on) * k;
          s.mx += (s.px - s.mx) * k;
          s.my += (s.py - s.my) * k;
          s.dt = dt;
          s.t += dt;
          run(s, s.t);
        }
      if (things.some((s) => s.seen)) ask();
    },
    ask = () => {
      raf ||= requestAnimationFrame(tick);
    },
    /* no movement: one picture of each, at a good moment */
    still = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      for (const s of things)
        if (run && measure(s)) {
          s.ease = 1;
          s.on = s.mx = s.my = 0;
          s.dt = 0;
          s.lap = 0.2;
          s.turns = [0.3];
          run(s, { kitchen: 3, headphones: 1.4, screen: 2, pages: 1, water: 1 }[s.name]);
          s.ease = 0.16;
        }
    },
    /* the first picture is made ahead of time, or at once if somebody is already here */
    ready = () => {
      if (run || !gl || gl.isContextLost()) return !!run;
      if (!start()) {
        root.classList.remove("things");
        gl = null;
      }
      return !!run;
    },
    wake = () => {
      if (!things.some((s) => s.seen) || !ready()) return;
      if (calm()) still();
      else ask();
    },
    idle = window.requestIdleCallback || ((f) => setTimeout(f, 60)),
    /* once the opening has settled: the programs, then the shapes, then each thing once, a little at a time */
    ahead = () => {
      if (run || !gl || gl.isContextLost()) return;
      if (!pair) begin();
      if (!pair.done()) return void setTimeout(ahead, 120);
      idle(() => {
        if (run || !ready()) return;
        const rest = [...things],
          next = () => {
            const s = rest.shift();
            if (!s || !run) return;
            if (!s.seen && measure(s)) run(s, s.t);
            idle(next);
          };
        idle(next);
      });
    };

  gl = slots.length
    ? pan.getContext("webgl2", {
        antialias: false,
        alpha: true,
        premultipliedAlpha: true,
        powerPreference: "low-power",
      })
    : null;
  if (gl) {
    root.classList.add("things");
    if (document.readyState === "complete") setTimeout(ahead, 3500);
    else addEventListener("load", () => setTimeout(ahead, 3500));
    const eye = new IntersectionObserver(
      (l) => {
        for (const e of l) things.find((s) => s.el === e.target).seen = e.isIntersecting;
        wake();
      },
      { rootMargin: "80px" },
    );
    for (const s of things) {
      const place = s.el.parentNode;
      eye.observe(s.el);
      place.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = s.el.getBoundingClientRect();
        s.over = true;
        s.px = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1);
        s.py = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
      });
      place.addEventListener("pointerleave", () => {
        s.over = false;
        s.px = s.py = 0;
      });
      /* a finger sets it off for a moment, and scrolling stays free */
      place.addEventListener(
        "touchstart",
        () => {
          s.over = true;
          clearTimeout(s.rest);
          s.rest = setTimeout(() => (s.over = false), 1800);
        },
        { passive: true },
      );
    }
    new ResizeObserver(wake).observe(slots[0]);
    new MutationObserver(wake).observe(root, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", wake);
    pan.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      run = pair = null;
    });
    pan.addEventListener("webglcontextrestored", wake);
  }
}
