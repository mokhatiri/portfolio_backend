"use strict";
{
  const $ = (s, e = document) => e.querySelector(s),
    $$ = (s, e = document) => [...e.querySelectorAll(s)],
    P = window.PROJECTS,
    F = window.FIELDS,
    STATE = { done: "Finished", active: "In progress", planned: "Planned" },
    at = (id) => P.findIndex((p) => p.id === id);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches,
    clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    stage = $("#top"),
    me = $(".me"),
    name = $(".name"),
    foot = $(".foot"),
    after = $(".after"),
    world = $("#world"),
    nav = $("nav"),
    sheet = $("#sheet");
  const layer = (e, v) => {
    e.style.opacity = v;
    e.style.visibility = v > 0.01 ? "visible" : "hidden";
  };
  const land = Land.start({
    canvas: $("#gl"),
    overlay: $("#over"),
    labels: $("#tags"),
    projects: P,
    fields: F,
    onPick: (i) => open(i),
    onView(up, near, radius) {
      const ink = clamp(radius / (Math.hypot(innerWidth, innerHeight) * 0.5));
      $(".sky").style.opacity = 1 - up;
      $(".paper").style.clipPath = `circle(${radius}px)`;
      $("#tags").classList.toggle("ink", ink > 0.45);
      layer(me, clamp(1 - up * 3.4 - near * 3));
      layer(name, world.classList.contains("neg") ? 0 : clamp(1.5 - up * 2.4 - near * 4));
      name.style.transform = `translateY(${(up * 62).toFixed(2)}vh)`;
      /* the mountains get their names once mine has gone */
      const named = Math.max(clamp(up * 4 - 1.1), clamp(near * 3));
      $("#tags").style.setProperty("--named", named.toFixed(3));
      $("#tags").style.visibility = named > 0.01 ? "" : "hidden";
      layer(foot, clamp((up - 0.6) * 3) * clamp(1 - ink * 5));
      layer(after, world.classList.contains("neg") ? 0 : clamp(ink * 3 - 1.6));
    },
  });
  const edges = land ? land.edges : Land.links(P);
  if (!land) {
    document.body.classList.add("nomap");
    layer(me, 1);
  }
  const ticks = $("#ticks");

  /* sizes are read once per resize, so scrolling never forces a layout */
  const scenes = $$(".scene"),
    about = $("#about"),
    path = $("#path"),
    index = $("#index"),
    contact = $("#contact"),
    track = $(".track"),
    years = $$(".year"),
    grown = $$(".grown i"),
    tops = new Map();
  const small = () => innerWidth < 760 && innerHeight > 480;
  let unit = 1,
    vh = 1,
    vw = 1;
  const measure = () => {
    vh = innerHeight;
    vw = document.documentElement.clientWidth;
    unit = scenes[0].offsetHeight / 4.5;
    for (const e of [...scenes, about, path, index, contact, ...$$(".t")])
      tops.set(e, [e.getBoundingClientRect().top + scrollY, e.offsetHeight]);
    track.span = track.scrollWidth - vw;
    const pad = years[0].offsetLeft;
    years.forEach((y) => (y.at = Math.min(y.offsetLeft - pad, track.span)));
  };

  /* timing in screens of scrolling: the map rests, turns to ink, rests again; each scene arrives, acts, rests */
  const UP = 1.35,
    INK = [2.9, 3.9],
    COME = 0.8,
    ACT = 0.6,
    NEXT = 2.7,
    LAST = scenes.length - 1,
    PATH = years.length - 0.4 /* one step for each year, and the last one rests a little less */,
    soft = (k) => k * k * (3 - 2 * k);

  /* where the page is; shown follows the scroll with a short glide, so a mouse wheel doesn't make things jump */
  let live = null,
    seenY = 0;
  const start = (e) => tops.get(e)[0],
    base = {
      rise: 0,
      ink: 0,
      neg: 0,
      pan: 0,
      lift: small() ? 0.74 : 0.5,
      shift: 0.12,
      drop: small() ? -0.2 : 0.1,
      quiet: false,
    };
  let shown = 0;
  function onScroll() {
    const y = shown,
      s = y / unit,
      end = start(contact);
    const here =
      y >= end - vh * 0.5
        ? contact
        : y >= start(index) - vh * 0.5
          ? index
          : y >= start(path) - vh * 0.5
            ? path
            : y >= start(about) - vh * 0.5
              ? about
              : s > 5.85
                ? $("#work")
                : null;
    nav.classList.toggle("bw", s > 3.52);
    const plain =
      (here === about && y > start(about) - 60) || (here === index && y > start(index) - 60 && y < end - 60);
    nav.classList.toggle("solid", plain);
    nav.classList.toggle("w", plain);
    ticks.classList.toggle("on", s > 6 && y < start(about) - vh * 0.5);
    if (Math.abs(y - seenY) > 6) {
      nav.classList.toggle(
        "away",
        y > seenY &&
          ((y > start(about) - vh * 0.2 && y < start(path) - vh * 0.2) ||
            (y > start(index) + 10 && y < end - vh * 0.2)),
      );
      seenY = y;
    }
    $$("a", nav).forEach((a) => {
      if (here && a.hash === "#" + here.id) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    /* land: sunset, map, ink, and at the very end the same shore in white on black */
    const last = y > end - vh * 1.1;
    world.classList.toggle("neg", last);
    land?.pause(s > 6.25 && !last && !(current >= 0 && !sheet.classList.contains("wide")));
    if (last) {
      const p = clamp((y - end) / vh);
      land?.scene({
        ...base,
        ink: 1,
        neg: 1,
        pan: 0.5 - p * 0.6,
        shift: 0,
        lift: base.lift + 0.16 - p * 0.12,
        drop: small() ? 0.06 : 0.46,
        quiet: true,
      });
    } else land?.scene({ ...base, drop: base.drop * (1 - soft(clamp(s / UP))), rise: clamp(s / UP), ink: clamp((s - INK[0]) / (INK[1] - INK[0])) });
    /* scenes */
    let now = null;
    document.body.style.setProperty(
      "--map",
      clamp(1 - soft(clamp((y - start(scenes[0])) / unit / COME)) / 0.42).toFixed(3),
    );
    scenes.forEach((e, i) => {
      const t = (y - start(e)) / unit,
        r = soft(clamp(t / COME)),
        on = t > 0 && t < NEXT + (i === LAST ? 1.05 : COME + 0.03);
      e.classList.toggle("on", on);
      if (!on) return;
      e.style.setProperty("--r", r.toFixed(4));
      /* the words of the old scene leave before the words of the new one come, so two texts never meet */
      const after = i === LAST ? 0 : soft(clamp((t - NEXT) / COME));
      e.style.setProperty("--say", Math.min(clamp((r - 0.52) / 0.4), clamp(1 - after / 0.42)).toFixed(3));
      e.classList.toggle("full", r === 1);
      if (r > 0.5) now = e;
      stageOf[e.id]?.(clamp((t - COME) / ACT), r);
    });
    if (now !== live) {
      $$("button", ticks).forEach((b, i) =>
        scenes[i] === now ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"),
      );
      live?.classList.remove("live");
      live = now;
      live?.classList.add("live");
      play();
    }
    /* path: the years slide sideways and fill with ink; the last one has nothing in it yet */
    if (y > start(path) - vh && y < start(path) + tops.get(path)[1]) {
      const p = clamp((y - start(path)) / (tops.get(path)[1] - vh)) * PATH,
        k = Math.min(years.length - 2, Math.floor(p)),
        x = years[k].at + (years[k + 1].at - years[k].at) * soft(clamp((p - k - 0.5) / 0.5)),
        come = clamp((y - start(path) + vh) / vh);
      track.style.transform = `translateX(${-x}px)`;
      years.forEach(
        (e, i) =>
          i < years.length - 1 &&
          e.style.setProperty("--f", (i ? clamp(1.05 - (e.at - x) / (vw * 0.7) + 0.12) : come).toFixed(3)),
      );
      const reached = Math.floor(p + 0.25);
      grown.forEach((e) => {
        e.classList.toggle("has", +e.dataset.y <= reached);
        e.classList.toggle("new", +e.dataset.y === reached);
      });
    }
    /* about: words light up as they are read */
    if (y > start(about) - vh && y < start(path)) {
      words.forEach((w) => w.classList.toggle("lit", still || tops.get(w)[0] - y < vh * 0.72));
      face(clamp((y - start(about) + vh * 0.75) / (vh * 0.85)));
    }
  }

  /* one loop for whatever is on screen */
  let pointer = null,
    raf = 0;
  const loops = {},
    stageOf = {};
  addEventListener(
    "pointermove",
    (e) => {
      pointer = { x: e.clientX, y: e.clientY, t: performance.now() };
      faceWake();
    },
    { passive: true },
  );
  function play() {
    cancelAnimationFrame(raf);
    const f = live && loops[live.id];
    if (!f) return;
    const go = (t) => {
      if (!still) raf = requestAnimationFrame(go);
      if (current < 0) f(t);
    };
    raf = requestAnimationFrame(go);
  }
  /* follow the mouse, and wander when nobody moves it */
  const lead = (t) =>
    pointer && t - pointer.t < 2600
      ? pointer
      : { x: vw * (0.6 + 0.24 * Math.sin(t * 0.0006)), y: vh * (0.46 + 0.17 * Math.sin(t * 0.00093 + 1)) };

  /* 1. ten of eleven get read */
  const bits = $$(".redact span");
  stageOf.maroclear = (p) => bits.forEach((b, i) => b.classList.toggle("read", i < 10 && p > i * 0.075));
  bits[10].onclick = () => bits[10].classList.toggle("peek");

  /* 2. the five nearest papers */
  {
    const c = $("#mnemosyne canvas"),
      g = c.getContext("2d");
    let s = 11,
      W = 0,
      H = 0,
      q = null;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647,
      pts = [];
    while (pts.length < 111) {
      const p = [r(), r(), r() * 6];
      if (p[1] > 0.68 && p[0] < (small() ? 2 : 0.56)) continue;
      if (pts.every((o) => Math.hypot((o[0] - p[0]) * 1.7, o[1] - p[1]) > 0.085)) pts.push(p);
      else if (r() < 0.02) pts.push(p);
    }
    loops.mnemosyne = (t) => {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      if (W !== c.clientWidth || H !== c.clientHeight) {
        W = c.clientWidth;
        H = c.clientHeight;
        c.width = W * d;
        c.height = H * d;
      }
      const m = lead(t);
      q = q ? [q[0] + (m.x - q[0]) * 0.16, q[1] + (m.y - q[1]) * 0.16] : [m.x, m.y];
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, W, H);
      const k = pts.map((p) => [
          (0.02 + 0.96 * p[0]) * W + Math.sin(t * 0.0005 + p[2]) * 7,
          (0.08 + 0.88 * p[1]) * H + Math.cos(t * 0.0004 + p[2]) * 7,
        ]),
        near = k
          .map((p, i) => [Math.hypot(p[0] - q[0], p[1] - q[1]), i])
          .sort((a, b) => a[0] - b[0])
          .slice(0, 5)
          .map((a) => a[1]);
      g.fillStyle = g.strokeStyle = "#fff";
      g.beginPath();
      k.forEach((p, i) => {
        if (!near.includes(i)) {
          g.moveTo(p[0] + 4, p[1]);
          g.arc(p[0], p[1], 4, 0, 7);
        }
      });
      g.fill();
      const B = small() ? 10 : 15;
      g.lineWidth = 2.5;
      g.beginPath();
      near.forEach((i) => {
        g.moveTo(...q);
        g.lineTo(...k[i]);
      });
      g.stroke();
      g.beginPath();
      near.forEach((i) => {
        g.moveTo(k[i][0] + B, k[i][1]);
        g.arc(...k[i], B, 0, 7);
      });
      g.fill();
      g.beginPath();
      g.arc(...q, 24, 0, 7);
      g.globalCompositeOperation = "destination-out";
      g.fill();
      g.globalCompositeOperation = "source-over";
      g.stroke();
      g.font = '760 26px "Hanken Grotesk",sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("?", q[0], q[1] + 1);
    };
  }

  /* the box turns to glass, and each line of maths turns into the code behind it */
  {
    const g = $(".glass"),
      rows = [...g.children];
    let hold = 0,
      on = -1;
    const pick = (i) => {
      if (i === on) return;
      on = i;
      rows.forEach((r, k) => r.classList.toggle("on", k === i));
    };
    stageOf.glassbox = (p) => g.style.setProperty("--l", (soft(p) * 72).toFixed(2));
    rows.forEach((r, i) => {
      r.onpointerenter =
        r.onclick =
        r.onfocus =
          () => {
            hold = performance.now() + 4000;
            pick(i);
          };
    });
    loops.glassbox = (t) => {
      if (t > hold) pick(Math.floor(t / 1900) % rows.length);
    };
  }

  /* the compiler's own worst case for text from strangers, in cents, against a limit of half a cent */
  {
    const n = $("#reads"),
      v = $("#verdict"),
      bar = $(".meter");
    let reads = 0,
      mine = false;
    const cost = (k) => 0.1 + 0.0572 * k,
      set = (k) => {
        k = clamp(k, 1, 20);
        if (k === reads) return;
        reads = k;
        n.textContent = k;
        const c = cost(k),
          ok = c <= 0.5;
        bar.style.setProperty("--c", (c / 1.3).toFixed(4));
        v.innerHTML = `<b>${ok ? "Accepted." : "Refused."}</b><span>${ok ? `At worst ${c.toFixed(2)} cents, under the 0.5 cent limit.` : `It could cost ${c.toFixed(2)} cents. The limit is 0.5. Suggested fix: max 6.`}</span>`;
      };
    set(20);
    stageOf.nous = (p) => {
      if (p < 0.02) mine = false;
      if (!mine) set(Math.round(20 - 14 * clamp((p - 0.25) / 0.6)));
    };
    $$(".set button").forEach(
      (b) =>
        (b.onclick = () => {
          mine = true;
          v.setAttribute("aria-live", "polite");
          set(reads + +b.dataset.n);
        }),
    );
  }

  /* the agent asks before every step; only an answer moves it */
  {
    const q = [
        "May I scan this machine?",
        "May I check what's weak?",
        "May I try a way in?",
        "May I look around inside?",
      ],
      may = $("#may"),
      did = [...$("#did").children],
      [yes, no] = [$("#yes"), $("#no")];
    let k = 0,
      said = 0;
    const paint = () => {
      did.forEach((d, i) => d.classList.toggle("now", i === k));
      if (k < 4) {
        may.textContent = q[k];
        yes.textContent = "Yes";
        no.hidden = false;
      } else {
        did[4].className = "yes";
        may.textContent =
          said === 4
            ? "Done. Here's the report."
            : said
              ? "Report written, with your no's in it."
              : "Then I did nothing.";
        yes.textContent = "Start again";
        no.hidden = true;
      }
    };
    const answer = (ok) => {
      may.setAttribute("aria-live", "polite");
      if (k > 3) {
        k = said = 0;
        did.forEach((d) => (d.className = ""));
        paint();
        return;
      }
      did[k].className = ok ? "yes" : "no";
      said += ok;
      k++;
      paint();
      if (!still)
        may.animate(
          [
            { translate: "5vw 0", opacity: 0 },
            { translate: "0 0", opacity: 1 },
          ],
          { duration: 380, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
    };
    yes.onclick = () => answer(1);
    no.onclick = () => answer(0);
    paint();
  }

  /* one page leads to the next */
  {
    const box = $(".pages"),
      all = $$("button", box),
      words = $$("#agentic-rag .bang span"),
      lines = $$("path", box);
    let a = 8,
      b = 27,
      mine = false,
      raf2 = 0;
    const place = () => {
      const f = (e) => [e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2],
        [x, y] = f(all[a]),
        [u, v] = f(all[b]);
      lines.forEach((l) =>
        l.setAttribute(
          "d",
          `M${x} ${y}Q${(x + u) / 2 + (y - v) * 0.35} ${(y + v) / 2 + (u - x) * 0.2} ${u} ${v}`,
        ),
      );
    };
    const at2 = (p) => {
      const h = clamp((p - 0.25) / 0.4);
      all.forEach((e, i) => e.classList.toggle("hit", (i === a && p > 0.12) || (i === b && p > 0.66)));
      box.style.setProperty("--h", h);
      words[0].classList.toggle("lit", p > 0.12);
      words[1].classList.toggle("lit", p > 0.66);
    };
    stageOf["agentic-rag"] = (p) => {
      if (p < 0.02) mine = false;
      if (!mine) at2(p);
    };
    new ResizeObserver(place).observe(box);
    all.forEach(
      (e, i) =>
        (e.onclick = () => {
          mine = true;
          const n = small() ? 30 : 36;
          a = i;
          do b = (Math.random() * n) | 0;
          while (Math.abs((b % (n / (small() ? 5 : 3))) - (a % (n / (small() ? 5 : 3)))) < 2);
          place();
          cancelAnimationFrame(raf2);
          const s = performance.now(),
            run = (t) => {
              const p = still ? 1 : clamp((t - s) / 1300);
              at2(p);
              if (p < 1) raf2 = requestAnimationFrame(run);
            };
          run(s);
        }),
    );
  }

  /* 4. scrolling squeezes the price to a third */
  {
    const e = $(".squeeze"),
      w = $("p.cut", e);
    let fit = 1;
    const size = () => {
      w.style.fontSize = "";
      fit = e.clientWidth / w.offsetWidth;
      w.style.fontSize = parseFloat(getComputedStyle(w).fontSize) * fit + "px";
    };
    document.fonts?.ready.then(size);
    addEventListener("resize", size);
    stageOf["tree-research"] = (p) => {
      const k = clamp((p - 0.2) / 0.6);
      e.style.setProperty("--s", (1 - k * k * (3 - 2 * k) * 0.6667).toFixed(4));
      e.style.setProperty("--o", clamp((k - 0.75) * 4));
    };
  }

  /* 5. crash a server and the others elect a new leader after 0.2 s; one alone is not a majority, so it stops */
  {
    const b = $$(".trio button"),
      say = $("#vote"),
      up = [1, 1, 1],
      timers = [];
    let boss = 0,
      wait = 0,
      auto = 0;
    const word = ["first", "second", "third"];
    const paint = () =>
      b.forEach((e, i) => {
        e.className = up[i] ? (i === boss ? "lead" : "") : "down";
        e.textContent = up[i]
          ? boss < 0 && up.filter(Boolean).length < 2
            ? "on hold"
            : "still running"
          : "crashed";
        e.setAttribute(
          "aria-label",
          `Server ${i + 1}: ${up[i] ? (i === boss ? "leader" : "running") : "crashed"}. Press to crash it`,
        );
      });
    const elect = () => {
      clearTimeout(wait);
      wait = setTimeout(() => {
        const l = [0, 1, 2].filter((i) => up[i]);
        if (boss < 0 && l.length > 1) {
          boss = l[(Math.random() * l.length) | 0];
          say.textContent = `The ${word[boss]} server leads now.`;
        }
        paint();
      }, 200);
    };
    const crash = (i) => {
      if (!up[i]) return;
      up[i] = 0;
      if (boss === i) boss = -1;
      const n = up.filter(Boolean).length;
      if (n < 2) boss = -1;
      say.textContent =
        n < 2
          ? "No majority left, so it refuses to write until one comes back."
          : `The ${word[i]} server just crashed.`;
      paint();
      elect();
      clearTimeout(timers[i]);
      timers[i] = setTimeout(() => {
        up[i] = 1;
        paint();
        elect();
      }, 2600);
    };
    b.forEach(
      (e, i) =>
        (e.onclick = () => {
          auto = performance.now() + 7000;
          say.setAttribute("aria-live", "polite");
          crash(i);
        }),
    );
    paint();
    loops.raft = (t) => {
      if (!auto) auto = t + 1500;
      if (t > auto) {
        auto = t + 4400;
        if (up.every(Boolean) && boss >= 0) crash(boss);
      }
    };
  }

  /* 6. checks fall into place, and go back if you disturb them */
  {
    const box = $(".checks");
    let s = 5;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    box.innerHTML = Array.from(
      { length: 100 },
      () =>
        `<i style="--a:${((r() < 0.5 ? -1 : 1) * (14 + r() * 42)) | 0}deg;--dx:${((r() - 0.5) * 26) | 0}px;--dy:${((r() - 0.5) * 26) | 0}px"></i>`,
    ).join("");
    const c = [...box.children],
      order = c
        .map((_, i) => [r(), i])
        .sort((a, b) => a[0] - b[0])
        .map((a) => a[1]);
    let was = -1;
    stageOf.casc = (p) => {
      const n = Math.round(22 + 54 * clamp((p - 0.15) / 0.7));
      if (n === was) return;
      was = n;
      $("#pct").textContent = n;
      order.forEach((i, k) => c[i].classList.toggle("ok", k < n));
    };
    stageOf.casc(0);
    box.onpointermove = (e) => {
      const w = box.getBoundingClientRect(),
        cols = getComputedStyle(box).gridTemplateColumns.split(" ").length,
        rows = 100 / cols,
        x = ((e.clientX - w.left) / w.width) * cols,
        y = ((e.clientY - w.top) / w.height) * rows;
      c.forEach((q, i) => {
        if (
          Math.hypot((i % cols) + 0.5 - x, ((i / cols) | 0) + 0.5 - y) < 1.5 &&
          q.classList.contains("ok")
        ) {
          q.classList.add("hit");
          clearTimeout(q.t);
          q.t = setTimeout(() => q.classList.remove("hit"), 650);
        }
      });
    };
  }

  /* portrait: dots that gather into a face and make room for the mouse */
  let face = () => {},
    faceWake = () => {};
  {
    const c = $(".face"),
      g = c.getContext("2d"),
      im = new Image(),
      N = small() ? 64 : 84;
    let dots = [],
      W = 0,
      H = 0,
      k = 0,
      busy = 0,
      shown = -1,
      mx = -999,
      my = -999;
    im.onload = () => {
      const o = document.createElement("canvas");
      o.width = o.height = N;
      const q = o.getContext("2d");
      q.drawImage(im, 0, 0, N, N);
      const d = q.getImageData(0, 0, N, N).data,
        l = [];
      for (let i = 0; i < N * N; i++)
        l.push((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255);
      const z = [...l].sort((a, b) => a - b),
        lo = z[(N * N * 0.03) | 0],
        hi = z[(N * N * 0.97) | 0];
      dots = l
        .map((v, i) => ({
          x: (i % N) + (((i / N) | 0) % 2) * 0.5,
          y: (i / N) | 0,
          r: clamp((hi - v) / (hi - lo)) ** 0.8 * 0.62,
          a: Math.random() * 7,
          far: 0.3 + Math.random() * 1.1,
        }))
        .filter((e) => e.r > 0.07);
      shown = -1;
      onScroll();
    };
    im.src = "assets/img/mohammed.jpg";
    const draw = () => {
      busy = 0;
      const d = Math.min(devicePixelRatio || 1, 1.5);
      if (W !== c.clientWidth || H !== c.clientHeight) {
        W = c.clientWidth;
        H = c.clientHeight;
        c.width = W * d;
        c.height = H * d;
      }
      const u = Math.min(W * 1.02, H * 0.92) / N,
        ox = (W - u * N) / 2,
        oy = (H - u * N) / 2,
        out = (1 - k) ** 2,
        R = u * 11;
      let moving = false;
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, W, H);
      g.fillStyle = "#000";
      g.beginPath();
      for (const e of dots) {
        let x = ox + e.x * u + Math.cos(e.a) * out * e.far * W,
          y = oy + e.y * u + Math.sin(e.a) * out * e.far * H;
        const dx = x - mx,
          dy = y - my,
          q = Math.hypot(dx, dy),
          push = q < R ? (1 - q / R) ** 2 * R * 0.6 : 0;
        e.p = (e.p || 0) + (push - (e.p || 0)) * 0.22;
        if (Math.abs(push - e.p) > 0.2) moving = true;
        if (e.p > 0.1) {
          x += (dx / (q || 1)) * e.p;
          y += (dy / (q || 1)) * e.p;
        }
        const r = e.r * u;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, 7);
      }
      g.fill();
      if (moving && !still) ask();
    };
    const ask = () => {
      if (!busy) busy = requestAnimationFrame(draw);
    };
    face = (p) => {
      if (p !== shown) {
        shown = k = still ? 1 : p;
        ask();
      }
    };
    faceWake = () => {
      if (scrollY < start(about) - vh || scrollY > start(path) || !pointer) return;
      const r = c.getBoundingClientRect();
      mx = pointer.x - r.left;
      my = pointer.y - r.top;
      if (mx > -90 && my > -90 && mx < W + 90) ask();
    };
  }

  /* about: split the text into words, links stay links */
  const words = [];
  $$("#about .words p").forEach((p) => {
    const walk = (n) =>
      [...n.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const f = document.createDocumentFragment();
          c.data.split(/(\s+)/).forEach((t) => {
            if (!t.trim()) {
              f.append(t);
              return;
            }
            const s = document.createElement("span");
            s.className = "t";
            s.textContent = t;
            words.push(s);
            f.append(s);
          });
          c.replaceWith(f);
        } else walk(c);
      });
    walk(p);
  });

  /* email: letters get heavier near the mouse */
  {
    const m = $(".mail");
    m.innerHTML = [...m.textContent].map((t) => `<span aria-hidden="true">${t}</span>`).join("");
    const l = [...m.children];
    let q = 0;
    const fix = () => {
      l.forEach((e) => {
        e.style.width = "";
        e.style.setProperty("--g", 640);
      });
      l.map((e) => e.offsetWidth).forEach((w, i) => (l[i].style.width = w + "px"));
      swell(null);
    };
    const swell = (e) => {
      q = 0;
      if (!e)
        return l.forEach((s, i) => s.style.setProperty("--g", Math.round(600 + 240 * Math.sin(i * 0.42))));
      const b = m.getBoundingClientRect();
      let x = b.left;
      const R = b.width * 0.16;
      l.forEach((s) => {
        const w = parseFloat(s.style.width),
          d = Math.hypot(x + w / 2 - e.clientX, (b.top + b.height / 2 - e.clientY) * 0.7);
        x += w;
        s.style.setProperty("--g", Math.round(200 + 700 * clamp(1 - d / R)));
      });
    };
    document.fonts?.ready.then(fix);
    addEventListener("resize", fix);
    if (!still)
      contact.addEventListener("pointermove", (e) => {
        if (!q) q = requestAnimationFrame(() => swell(e));
      });
  }
  contact.style.pointerEvents = "auto";

  /* moving around */
  const goal = (h) => (
    measure(),
    h === "#top"
      ? 0
      : h === "#map"
        ? land
          ? unit * 2.1
          : start(index)
        : h === "#work"
          ? start(scenes[0]) + unit * 1.5
          : h === "#about"
            ? start(about)
            : h === "#contact"
              ? start(contact) + vh * 0.5
              : start($(h))
  );
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.dataset.i) return;
    e.preventDefault();
    close(false);
    const y = goal(a.getAttribute("href"));
    scrollTo({ top: y, behavior: Math.abs(y - scrollY) > vh * 4 || still ? "instant" : "smooth" });
  });
  ticks.innerHTML = scenes
    .map((s) => {
      const p = P[at(s.id)].name;
      return `<button type="button" aria-label="${p}" title="${p}"><i></i></button>`;
    })
    .join("");
  $$("button", ticks).forEach(
    (b, i) =>
      (b.onclick = () => {
        measure();
        scrollTo({ top: start(scenes[i]) + unit * 1.6, behavior: "instant" });
      }),
  );
  /* keyboard: bring the scene of a focused button into view */
  document.addEventListener("focusin", (e) => {
    const s = e.target.closest(".scene");
    if (s && !s.classList.contains("live") && e.target.matches(":focus-visible"))
      scrollTo({ top: start(s) + unit * 1.6, behavior: "instant" });
    const k = years.indexOf(e.target.closest(".year"));
    if (k >= 0 && e.target.matches(":focus-visible"))
      scrollTo({
        top: start(path) + (tops.get(path)[1] - vh) * Math.min(1, (k + 0.2) / PATH),
        behavior: "instant",
      });
  });

  /* skills light up the mountains where they were used */
  const SKILLS = {
    Python: "mnemosyne maroclear nous pentest knowledge-base glassbox tree-research controller",
    "AI agents": "nous pentest mnemosyne agentic-rag knowledge-base",
    RAG: "mnemosyne maroclear agentic-rag",
    "Local language models": "maroclear",
    Evaluation: "maroclear mnemosyne compliance-checker",
    MCP: "mnemosyne knowledge-base glassbox",
    OCR: "maroclear compliance-checker",
    NumPy: "glassbox tree-research controller",
    "Distributed systems": "raft minidb",
    Go: "raft",
    C: "nous",
    "C++": "minidb",
    JavaScript: "chess devgate",
    Java: "terrain",
    Rust: "rays",
    Compilers: "nous",
    Databases: "minidb raft",
    SQL: "raft",
    FastAPI: "maroclear",
    Vue: "maroclear devgate",
    Docker: "raft",
    Podman: "maroclear",
    Ansible: "casc",
    Linux: "casc pentest",
    Security: "casc pentest",
    "Control theory": "controller ball-plate",
    Optimisation: "tree-research terrain",
  };
  $("#dock").innerHTML = Object.keys(SKILLS)
    .map((s) => `<button type="button" aria-pressed="false">${s}</button>`)
    .join("");
  $("#dock").onclick = (e) => {
    if ($("#dock").classList.contains("held")) return;
    const b = e.target.closest("button");
    if (!b) return;
    const on = b.getAttribute("aria-pressed") !== "true";
    $$("#dock button").forEach((x) => x.setAttribute("aria-pressed", on && x === b));
    land?.light(on ? SKILLS[b.textContent].split(" ").map(at) : null);
  };

  /* the skills row: arrows and dragging for a mouse, swiping for the rest */
  {
    const dock = $("#dock"),
      [back, more] = $$(".slide");
    const ends = () => {
      back.hidden = dock.scrollLeft < 4;
      more.hidden = dock.scrollLeft > dock.scrollWidth - dock.clientWidth - 4;
    };
    const slide = (way) =>
      dock.scrollBy({ left: way * dock.clientWidth * 0.7, behavior: still ? "instant" : "smooth" });
    back.onclick = () => slide(-1);
    more.onclick = () => slide(1);
    dock.addEventListener("scroll", ends, { passive: true });
    new ResizeObserver(ends).observe(dock);
    document.fonts?.ready.then(ends);
    let from = null;
    dock.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) from = { x: e.clientX, left: dock.scrollLeft };
    });
    addEventListener("pointermove", (e) => {
      if (!from) return;
      if (Math.abs(e.clientX - from.x) > 6) dock.classList.add("held");
      if (dock.classList.contains("held")) dock.scrollLeft = from.left - (e.clientX - from.x);
    });
    for (const n of ["pointerup", "pointercancel"])
      addEventListener(n, () => {
        from = null;
        /* after the click that ends a drag, so letting go doesn't pick a skill */
        setTimeout(() => dock.classList.remove("held"));
      });
  }

  /* full list, with search */
  let field = -1;
  const safe = (t) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const rows = () => {
    const q = $("#search").value.trim().toLowerCase(),
      word =
        q.length < 3
          ? (t) =>
              t
                .toLowerCase()
                .split(/[^a-z0-9+#]+/)
                .includes(q)
          : (t) => t.toLowerCase().includes(q),
      mark = (t) => {
        const i = q.length > 2 ? t.toLowerCase().indexOf(q) : -1;
        return i < 0
          ? t
          : t.slice(0, i) + "<mark>" + t.slice(i, i + q.length) + "</mark>" + t.slice(i + q.length);
      };
    $("#rows").innerHTML =
      P.map((p, i) => [p, i])
        .filter(
          ([p]) =>
            (field < 0 || p.field === field) &&
            (!q || [p.name, ...p.tools, ...(q.length > 2 ? [p.say] : [])].some(word)),
        )
        .sort((a, b) => b[0].size - a[0].size)
        .map(
          ([p, i]) =>
            `<button class="row" type="button" data-i="${p.id}"><b>${mark(p.name)}</b><span>${mark(p.say)}</span><span>${STATE[p.state]}, ${p.year}</span></button>`,
        )
        .join("") ||
      `<p class="none">No project matches "${safe(q)}". Try a tool, such as Python or Docker.</p>`;
  };
  $("#fields").innerHTML = ["Everything", ...F]
    .map((f, i) => `<button type="button" data-f="${i - 1}" aria-pressed="${!i}">${f}</button>`)
    .join("");
  $("#fields").onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    field = +b.dataset.f;
    $("#fields")
      .querySelectorAll("button")
      .forEach((x) => x.setAttribute("aria-pressed", x === b));
    rows();
  };
  $("#search").oninput = rows;
  rows();

  /* the white bar enters a row from the side the mouse came from */
  $("#rows").addEventListener("pointerover", (e) => {
    const r = e.target.closest(".row");
    if (r && !r.contains(e.relatedTarget)) {
      const b = r.getBoundingClientRect();
      r.style.setProperty("--from", e.clientY < b.top + b.height / 2 ? "0%" : "100%");
    }
  });
  $("main").addEventListener("click", (e) => {
    const b = e.target.closest("[data-i]");
    if (b) {
      e.preventDefault();
      open(at(b.dataset.i), e);
    }
  });

  /* project page: beside its mountain on the map, a full page that opens from the pointer elsewhere */
  let current = -1,
    from = null;
  function open(i, ev) {
    const first = current < 0;
    if (first) from = document.activeElement;
    current = i;
    const p = P[i],
      near = edges
        .filter((e) => e.a === i || e.b === i)
        .sort((a, b) => b.w - a.w)
        .slice(0, 4)
        .map((e) => (e.a === i ? e.b : e.a)),
      wide = scrollY / unit > INK[0];
    sheet.innerHTML = `<header><button class="btn two" type="button" data-go="close">Close</button><button class="btn two" type="button" data-go="-1">Previous</button><button class="btn two" type="button" data-go="1">Next</button></header>
 <h2>${p.name}</h2><p class="lead">${p.say}</p><p class="meta">${F[p.field]}, ${p.year}, ${STATE[p.state].toLowerCase()}</p>
 ${p.result ? `<p class="result"><b>${p.result[0]}</b>${p.result[1]}</p>` : ""}
 <div class="story">${p.story.map(([a, b]) => `<section><h3>${a}</h3><p>${b}</p></section>`).join("")}</div>
 ${p.repo ? `<p style="margin-top:22px"><a class="btn" href="https://github.com/${p.repo}">Code on GitHub</a></p>` : ""}
 <h3>Built with</h3><p class="soft">${p.tools.join(", ")}</p>
 ${near.length ? `<h3>Paths from here</h3><div class="tools chips">${near.map((j) => `<button type="button" data-i="${j}">${P[j].name}</button>`).join("")}</div>` : ""}
`;
    sheet.className =
      "open" +
      (wide
        ? " wide " +
          ((scrollY < start(about) - vh / 2
            ? live?.firstElementChild
            : scrollY < start(path) - vh / 2
              ? about
              : scrollY < start(index) - vh / 2
                ? path
                : scrollY < start(contact) - vh / 2
                  ? index
                  : null
          )?.classList.contains("w")
            ? "k"
            : "w")
        : "");
    sheet.scrollTop = 0;
    sheet.focus({ preventScroll: true });
    if (wide) {
      document.documentElement.style.overflow = "hidden";
      if (!still) {
        const x = (first && ev?.clientX) || vw / 2,
          y = (first && ev?.clientY) || (first ? vh / 2 : 0);
        sheet.animate(
          { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(150vmax at ${x}px ${y}px)`] },
          { duration: first ? 620 : 380, easing: "cubic-bezier(.5,0,.2,1)" },
        );
      }
    } else {
      land?.pause(false);
      land?.choose(i);
    }
    nav.style.visibility = wide ? "hidden" : "";
    history.replaceState(null, "", "#" + p.id);
  }
  function close(ret = true) {
    if (current < 0) return;
    current = -1;
    document.documentElement.style.overflow = "";
    nav.style.visibility = "";
    const end = () => {
      if (current < 0) sheet.className = sheet.classList.contains("wide") ? "gone" : "";
    };
    land?.choose(-1);
    if (sheet.classList.contains("wide") && !still && ret)
      sheet.animate(
        { clipPath: ["inset(0)", "inset(0 0 100%)"] },
        { duration: 380, easing: "cubic-bezier(.6,0,.2,1)" },
      ).onfinish = end;
    else end();
    history.replaceState(null, "", location.pathname + location.search);
    if (ret) from?.focus?.({ preventScroll: true });
    onScroll();
  }
  sheet.onclick = (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const g = b.dataset.go;
    if (g === "close") close();
    else if (g) open((current + +g + P.length) % P.length);
    else if (b.dataset.i) open(+b.dataset.i);
  };
  $("#gl").onclick = () => close();
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  $("#copy").onclick = async () => {
    try {
      await navigator.clipboard.writeText("mohamed.khatiri2006@gmail.com");
      $("#copy").textContent = "Copied";
    } catch {
      $("#copy").textContent = "Select it above to copy";
    }
    setTimeout(() => ($("#copy").textContent = "Copy my email"), 2200);
  };

  const refresh = () => {
    measure();
    onScroll();
  };
  refresh();
  /* A short breath at the map, the ink map and each scene. However hard the wheel is spun, the page stops there
     for a moment and then lets go. Only for wheel and touch: links, keys and the scroll bar are never held. */
  const HOLD = 900,
    HOLD_MAX = 1700;
  let driver = "",
    finger = false,
    before = scrollY,
    hold = null,
    lastWheel = { t: 0, d: 0 };
  const gates = () => [
    ...(land ? [unit * 1.45, unit * (INK[1] + 0.06)] : []),
    ...scenes.map((e) => start(e) + unit * (COME + ACT + 0.05)),
    ...years.slice(1).map((_, k) => start(path) + ((tops.get(path)[1] - vh) * (k + 1.04)) / PATH),
  ];
  const release = () => (hold = null);
  addEventListener(
    "wheel",
    (e) => {
      const t = performance.now(),
        d = Math.abs(e.deltaY);
      driver = "wheel";
      /* a trackpad keeps coasting after the fingers leave: small, fast, fading steps. Wait those out too. */
      if (hold && d < 60 && d <= lastWheel.d && t - lastWheel.t < 90)
        hold.until = Math.max(hold.until, Math.min(hold.from + HOLD_MAX, t + 120));
      if (hold && e.deltaY < 0) release();
      lastWheel = { t, d };
    },
    { passive: true },
  );
  addEventListener("touchstart", () => ((driver = "touch"), (finger = true)), { passive: true });
  for (const n of ["touchend", "touchcancel"]) addEventListener(n, () => (finger = false), { passive: true });
  for (const n of ["keydown", "click", "mousedown"])
    addEventListener(n, () => ((driver = ""), release()), { capture: true });
  const pin = () => {
    if (Math.abs(scrollY - hold.at) > 1) scrollTo({ top: hold.at, behavior: "instant" });
    before = hold.at;
  };
  const breathe = () => {
    const t = performance.now(),
      y = scrollY;
    if (hold && (t > hold.until || y < hold.at - vh * 0.5)) release();
    if (hold) return pin();
    if (driver && !still && current < 0 && y > before && y - before < vh * 3) {
      const at = gates().find((g) => before < g - 2 && y >= g - 2);
      if (at) {
        hold = {
          at: Math.round(at),
          from: t,
          until: t + (land && Math.abs(at - unit * (INK[1] + 0.06)) < 2 ? 1700 : HOLD),
        };
        if (driver === "touch" && !finger) {
          /* stops a flick that is still coasting */
          document.documentElement.style.overflow = "hidden";
          setTimeout(() => (document.documentElement.style.overflow = ""), 60);
        }
        return pin();
      }
    }
    before = y;
  };

  let wait = 0,
    when = 0;
  const glide = (t) => {
    /* never far behind the scroll: past that, the old scene has left and the land would show through */
    if (Math.abs(scrollY - shown) <= vh * 3) shown = clamp(shown, scrollY - vh * 0.6, scrollY + vh * 0.6);
    const d = scrollY - shown,
      dt = Math.min(50, t - when || 16);
    when = t;
    shown =
      still || Math.abs(d) < 0.5 || Math.abs(d) > vh * 3 ? scrollY : shown + d * (1 - Math.exp(-dt * 0.0085));
    onScroll();
    wait = shown === scrollY ? 0 : requestAnimationFrame(glide);
  };
  addEventListener(
    "scroll",
    () => {
      breathe();
      if (!wait) {
        when = 0;
        wait = requestAnimationFrame(glide);
      }
    },
    { passive: true },
  );
  new ResizeObserver(refresh).observe($("main"));
  /* a window that changes width, or a phone that turns, stays at the same place of the story */
  addEventListener("resize", () => {
    if (document.documentElement.clientWidth === vw) return refresh();
    const e = [contact, index, path, about, ...[...scenes].reverse(), stage].find(
        (x) => x === stage || scrollY >= start(x) - 2,
      ),
      from = e === stage ? 0 : start(e),
      part = (scrollY - from) / (e === stage ? unit : tops.get(e)[1]);
    measure();
    scrollTo({
      top: (e === stage ? 0 : start(e)) + part * (e === stage ? unit : tops.get(e)[1]),
      behavior: "instant",
    });
    before = shown = scrollY;
    onScroll();
  });
  document.fonts?.ready.then(refresh);
  const i = P.findIndex((p) => "#" + p.id === location.hash);
  if (i >= 0) open(i);
}
