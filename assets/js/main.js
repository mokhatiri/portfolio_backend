"use strict";
{
  const $ = (s, e = document) => e.querySelector(s),
    $$ = (s, e = document) => [...e.querySelectorAll(s)],
    P = window.PROJECTS,
    F = window.FIELDS,
    STATE = { done: "Finished", active: "In progress", planned: "Planned" },
    at = (id) => P.findIndex((p) => p.id === id);
  /* no movement: asked for by the device, or chosen with the 3D button and remembered */
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches,
    saved = () => {
      try {
        return localStorage.getItem("3d");
      } catch {
        return null;
      }
    };
  let still = saved() ? saved() === "off" : reduced;
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)),
    stage = $("#top"),
    me = $(".me"),
    foot = $(".foot"),
    after = $(".after"),
    world = $("#world"),
    nav = $("nav"),
    sheet = $("#sheet");
  const skyBox = $(".sky"),
    paper = $(".paper"),
    title = $(".title"),
    peek = $("#peek"),
    IDS = ["ai", "systems", "control", "security"];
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
    ids: IDS,
    calm: still,
    name: "Mohammed Khatiri",
    /* the stars have written it, so the small one can go */
    onName: () => me.classList.add("written"),
    onLand() {
      marked = "";
      onScroll();
    },
    onView(up, near, radius, { hz, sunX, sunY, lens, isle, named }) {
      const ink = clamp(radius / (Math.hypot(innerWidth, innerHeight) * 0.5)),
        neg = world.classList.contains("neg");
      skyBox.style.transform = `translateY(${hz.toFixed(1)}px)`;
      skyBox.firstElementChild.style.transform = `translate(${sunX.toFixed(1)}px,${(sunY - hz).toFixed(1)}px)`;
      paper.style.clipPath = `circle(${radius}px)`;
      paper.style.visibility = radius > 0 ? "" : "hidden";
      paper.style.setProperty("--lens", `radial-gradient(circle at ${lens[0].toFixed(1)}px ${lens[1].toFixed(1)}px,transparent ${lens[2].toFixed(1)}px,#000 ${(lens[2] + 0.6).toFixed(1)}px)`);
      paper.classList.toggle("holed", lens[2] > 0);
      $("#tags").classList.toggle("ink", ink > 0.45);
      const shore = isle < 0 && !neg;
      layer(me, shore ? clamp(1 - up * 3.4 - near * 3) : 0);
      $("#tags").style.setProperty("--named", named.toFixed(3));
      $("#tags").style.visibility = named > 0.01 ? "" : "hidden";
      layer(foot, clamp((up - 0.6) * 3) * clamp(1 - ink * 5));
      layer(after, shore ? clamp(ink * 3 - 1.6) : 0);
    },
    /* a few words about the mountain under the mouse */
    onHover(i, x, y, w, h) {
      if (i < 0) {
        peek.classList.remove("on");
        peek.i = -1;
        return;
      }
      if (peek.i !== i) {
        const p = P[i];
        peek.i = i;
        peek.innerHTML = `${p.result ? `<b>${p.result[0]}</b><span>${p.result[1]}</span>` : ""}<p>${p.say}</p>`;
        peek.classList.add("on");
      }
      const W = peek.offsetWidth,
        H = peek.offsetHeight,
        left = clamp(x + w / 2 - W / 2, 10, innerWidth - W - 10),
        above = y - H - 8 > 56;
      peek.style.transform = `translate(${left}px,${above ? y - H - 8 : y + h + 30}px)`;
    },
    onHour({ css, night }) {
      css.slice(0, 4).forEach((c, i) => world.style.setProperty("--s" + i, c));
      document.documentElement.style.setProperty("--sea", css[4]);
      world.style.setProperty("--night", night.toFixed(3));
    },
  });
  const edges = land ? land.edges : Land.links(P);
  if (!land) {
    document.body.classList.add("nomap");
    layer(me, 1);
  }
  const ticks = $("#ticks"),
    here0 = $("#here"),
    next = $("#next");

  /* sizes are read once per resize, so scrolling never forces a layout */
  const scenes = $$(".scene"),
    parts = $$(".part"),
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
    most = 0,
    vh = 1,
    vw = 1;
  const measure = () => {
    vh = innerHeight;
    vw = document.documentElement.clientWidth;
    unit = scenes[0].offsetHeight / 4.5;
    const foot = $(".foot");
    base.foot = foot.offsetHeight - foot.firstElementChild.offsetTop;
    for (const e of [...scenes, about, path, index, contact, ...$$(".t")])
      tops.set(e, [e.getBoundingClientRect().top + scrollY, e.offsetHeight]);
    track.span = track.scrollWidth - vw;
    most = document.documentElement.scrollHeight - vh;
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
    /* from which side each island is seen first */
    ROUND = [-0.25, 2.75, 0.35, 0.6],
    PATH = years.length - 0.4 /* one step for each year, and the last one rests a little less */,
    soft = (k) => k * k * (3 - 2 * k);

  /* where the page is; shown follows the scroll with a short glide, so a mouse wheel doesn't make things jump */
  let live = null,
    seenY = 0;
  const start = (e) => tops.get(e)[0],
    /* where the face is complete, counted from the top of About. On a narrow screen the photo stands above the text
       and scrolls away with it, so there it is complete as soon as all of it is in view */
    whole = () => {
      const c = $(".face");
      return c.clientWidth < about.clientWidth * 0.75
        ? vh * 0.1
        : Math.min(0, c.parentNode.offsetTop + c.clientHeight - vh * 0.92);
    },
    /* where the menu and the arrows stop in About, with the whole face on the screen */
    faced = () => start(about) + Math.max(0, whole() + vh * 0.08),
    base = {
      rise: 0,
      ink: 0,
      neg: 0,
      pan: 0,
      lift: 1,
      shift: 0,
      drop: 0,
      quiet: false,
    };
  let shown = 0;
  /* the small map in the corner: the coast, this part's island filled in, and a dot on the project */
  let marked = "";
  const mark = (e) => {
    const isle = parts.indexOf(parts.findLast((p) => scenes.indexOf(p) <= scenes.indexOf(e))),
      spot = at(e.id),
      state = isle + "," + spot + here0.classList.contains("light");
    if (state === marked || !land?.coast) return;
    marked = state;
    here0.lastElementChild.textContent = F[isle];
    const c = here0.firstElementChild,
      { NX, NZ, X, Z, y: h, place } = land.coast,
      wide = X > Z;
    c.width = wide ? 132 : 60;
    c.height = wide ? 76 : 104;
    const g = c.getContext("2d"),
      img = g.createImageData(c.width, c.height),
      ink = here0.classList.contains("light") ? 0 : 255,
      land0 = (x, y) => {
        const i = Math.round((x / (c.width - 1)) * (NX - 1)),
          j = Math.round((y / (c.height - 1)) * (NZ - 1));
        return h[j * NX + i] > 0.002;
      };
    for (let y = 1; y < c.height - 1; y++)
      for (let x = 1; x < c.width - 1; x++) {
        if (!land0(x, y)) continue;
        const a = ((x / (c.width - 1)) * 2 - 1) * X,
          b = ((y / (c.height - 1)) * 2 - 1) * Z;
        let near = 0,
          best = 9;
        place.forEach((p, i) => {
          const d = Math.hypot(p[0] - a, p[1] - b);
          if (d < best) [best, near] = [d, i];
        });
        const rim = !land0(x - 1, y) || !land0(x + 1, y) || !land0(x, y - 1) || !land0(x, y + 1),
          k = (y * c.width + x) * 4;
        img.data[k] = img.data[k + 1] = img.data[k + 2] = ink;
        img.data[k + 3] = P[near].field === isle ? 255 : rim ? 150 : 0;
      }
    g.putImageData(img, 0, 0);
    if (spot >= 0) {
      const [a, b] = place[spot],
        x = ((a / X + 1) / 2) * c.width,
        y = ((b / Z + 1) / 2) * c.height;
      g.fillStyle = ink ? "#000" : "#fff";
      g.beginPath();
      g.arc(x, y, 7, 0, 7);
      g.fill();
      g.fillStyle = ink ? "#fff" : "#000";
      g.beginPath();
      g.arc(x, y, 3.5, 0, 7);
      g.fill();
    }
  };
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
    nav.classList.toggle("sun", s < 0.9);
    /* black letters on white pages, white on black: worked out here, because blending the two fails in Safari */
    const paper = (at) => {
      if (y >= end - at) return false;
      if (y >= start(index) - at) return true;
      if (y >= start(path) - at) return false;
      if (y >= start(about) - at) return true;
      const e = scenes.findLast((e) => (y - start(e)) / unit > COME * 0.5);
      return e ? e.firstElementChild.className === "w" : !!land && s > 3.7;
    };
    nav.classList.toggle("light", paper(28));
    ticks.classList.toggle("light", paper(vh / 2));
    const plain =
      (here === about && y > start(about) - 60) || (here === index && y > start(index) - 60 && y < end - 60);
    nav.classList.toggle("solid", plain);
    nav.classList.toggle("w", plain);
    const inWork = s > 5.9 && y < start(about) - vh * 0.5;
    ticks.classList.toggle("on", inWork);
    here0.classList.toggle("on", inWork);
    here0.classList.toggle("light", nav.classList.contains("light"));
    /* the arrow in the margin starts where the one under the opening has gone */
    next.classList.toggle("on", s > (vh <= 480 ? -1 : 1.2) && y < Math.min(end + vh * 0.35, most - 8));
    next.classList.toggle("light", here === about || here === index || paper(vh - 48));
    next.classList.toggle("full", here === about || here === index || (!!land && s < 3.6));
    if (inWork) mark(scenes.findLast((e) => (y - start(e)) / unit > COME * 0.5) || scenes[0]);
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
    /* land: sunset, map, ink, then a flight around the island that opens each part, and at the very end
       the first shore again in white on black */
    const last = y > end - vh * 1.1,
      front = parts.findLast((e) => y > start(e)),
      isle = front ? parts.indexOf(front) : -1,
      along = front ? (y - start(front)) / unit : 0,
      onPart = front && along < NEXT + COME + 0.05;
    world.classList.toggle("neg", last || !!(onPart && front.firstElementChild.className === "k"));
    land?.pause(s > 6.25 && !last && !onPart && !(current >= 0 && !sheet.classList.contains("wide")));
    if (last) {
      const p = clamp((y - end) / vh);
      land?.scene({
        ...base,
        rise: 0,
        ink: 1,
        neg: 1,
        pan: 0.5 - p * 0.6,
        shift: 0,
        lift: 1.3 - p * 0.1,
        drop: small() ? 0.06 : vh <= 480 ? 0.86 : 0.46,
        quiet: true,
        isle: -1,
      });
    } else if (onPart)
      land?.scene({
        ...base,
        rise: isle ? 0 : 1 - soft(clamp(along / COME)),
        ink: 1,
        neg: front.firstElementChild.className === "k" ? 1 : 0,
        shift: 0,
        /* the mountain of Nous is the tallest, so its island stands lower under the title */
        drop: (small() ? -0.16 : vh <= 480 ? 0.32 : 0.27) + (isle === 1 ? 0.2 : 0),
        isle,
        round: ROUND[isle] + (still ? 0 : (along / (NEXT + COME) - 0.5) * 0.7),
      });
    else {
      const rise = clamp(s / UP),
        ink = clamp((s - INK[0]) / (INK[1] - INK[0]));
      /* without movement the land only shows its two finished views */
      land?.scene({
        ...base,
        isle: -1,
        drop: base.drop * (1 - soft(rise)),
        rise: still ? Math.round(rise) : rise,
        ink: still ? Math.round(ink) : ink,
      });
    }
    if (!onPart && !last && s > 6.25) for (const e of [me, title]) layer(e, 0);
    if (onPart) {
      if (title.dataset.i !== String(isle)) {
        title.dataset.i = isle;
        title.innerHTML = F[isle].split(" ").map((w) => `<span>${w}</span>`).join(" ");
        title.style.setProperty("--len", small() ? Math.max(...F[isle].split(" ").map((w) => w.length)) : F[isle].length);
      }
      const come = soft(clamp((along - 0.15) / 0.75));
      title.style.setProperty("--up", ((1 - come) * 100).toFixed(2));
      layer(title, come > 0 ? 1 : 0);
    } else layer(title, 0);
    /* scenes */
    let now = null;
    document.body.style.setProperty(
      "--map",
      clamp(1 - soft(clamp((y - start(scenes[0])) / unit / COME)) / 0.42).toFixed(3),
    );
    scenes.forEach((e, i) => {
      const t = (y - start(e)) / unit,
        /* the last scene of a part leaves the way it came, and the next island is behind it */
        leaves = scenes[i + 1]?.classList.contains("part"),
        r = leaves && t > NEXT ? 1 - soft(clamp((t - NEXT) / COME)) : soft(clamp(t / COME)),
        on = t > 0 && t < NEXT + (i === LAST ? 1.05 : leaves ? COME : COME + 0.03);
      e.classList.toggle("on", on);
      if (!on) return;
      e.style.setProperty("--r", r.toFixed(4));
      /* the words of the old scene leave before the words of the new one come, so two texts never meet */
      const after = i === LAST ? 0 : soft(clamp((t - NEXT) / COME));
      e.style.setProperty("--say", Math.min(leaves && t > NEXT ? 1 : clamp((r - 0.52) / 0.4), clamp(1 - after / 0.42)).toFixed(3));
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
      face(clamp((y - start(about) - whole()) / (vh * 0.85) + 1));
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
    /* the number is drawn on the canvas, exactly where the page would put it */
    const word = $("#mnemosyne .bang");
    let glyphs = [],
      face = "";
    const read = () => {
      const o = c.getBoundingClientRect(),
        css = getComputedStyle(word),
        foot = document.createElement("i"),
        spot = document.createRange();
      foot.style.cssText = "display:inline-block;width:0;height:0";
      word.append(foot);
      const base = foot.getBoundingClientRect().bottom - o.top;
      foot.remove();
      face = `${css.fontWeight} ${css.fontSize} "Hanken Grotesk",sans-serif`;
      glyphs = [...word.textContent].map((l, i) => {
        spot.setStart(word.firstChild, i);
        spot.setEnd(word.firstChild, i + 1);
        return [l, spot.getBoundingClientRect().left - o.left, base];
      });
      word.classList.add("drawn");
    };
    document.fonts?.ready.then(() => (W = 0));
    loops.mnemosyne = (t) => {
      const d = Math.min(devicePixelRatio || 1, 1.5);
      if (W !== c.clientWidth || H !== c.clientHeight) {
        W = c.clientWidth;
        H = c.clientHeight;
        c.width = W * d;
        c.height = H * d;
        read();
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
      g.fillStyle = g.strokeStyle = "#000";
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
      /* the number goes on last and turns whatever it covers white */
      g.globalCompositeOperation = "xor";
      g.font = face;
      g.textAlign = "left";
      g.textBaseline = "alphabetic";
      glyphs.forEach((a) => g.fillText(...a));
      g.globalCompositeOperation = "source-over";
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

  /* a ball on a plate: the plate sees it late, like the real one, and tilts to bring it back */
  {
    const c = $("#ball-plate canvas"),
      g = c.getContext("2d"),
      p = [0.5, -0.3],
      v = [0, 0],
      tilt = [0, 0],
      past = [];
    let last = 0,
      kick = 0,
      trail = [];
    loops["ball-plate"] = (t) => {
      const d = Math.min(devicePixelRatio || 1, 1.5),
        W = c.clientWidth,
        H = c.clientHeight;
      if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) {
        c.width = Math.round(W * d);
        c.height = Math.round(H * d);
      }
      const R = small() ? W * 0.33 : Math.min(W * 0.2, H * 0.33),
        cx = small() ? W / 2 : W * 0.69,
        cy = H * 0.43,
        LOW = 0.62,
        /* a point of the plate on the screen, with the tilt made larger so that it shows */
        put = (x, y, up = 0) => {
          const z = -(tilt[0] * x + tilt[1] * y) * 2.4 + up,
            a = 0.5,
            u = x * Math.cos(a) - y * Math.sin(a),
            w = x * Math.sin(a) + y * Math.cos(a);
          return [cx + u * R, cy + w * R * LOW - z * R * 0.78];
        };
      let dt = Math.min(0.05, (t - last) / 1000 || 0.016);
      last = t;
      if (t > kick) {
        if (kick) {
          const a = Math.random() * 7;
          v[0] += Math.cos(a) * 1.5;
          v[1] += Math.sin(a) * 1.5;
        }
        kick = t + 4200;
      }
      if (pointer) {
        const o = c.getBoundingClientRect(),
          b = put(...p),
          dx = b[0] - (pointer.x - o.left),
          dy = b[1] - (pointer.y - o.top),
          q = Math.hypot(dx, dy),
          reach = R * 0.3;
        if (q < reach && q > 0.1 && t - pointer.t < 200) {
          const a = -0.5,
            u = dx / q,
            w = dy / q / LOW,
            push = (1 - q / reach) * 26 * dt;
          v[0] += (u * Math.cos(a) - w * Math.sin(a)) * push;
          v[1] += (u * Math.sin(a) + w * Math.cos(a)) * push;
          kick = t + 5200;
        }
      }
      for (let n = Math.ceil(dt / 0.005), e = dt / n; n--; ) {
        past.push([p[0], p[1], v[0], v[1]]);
        const seen = past.length > 15 ? past.shift() : past[0];
        for (let i = 0; i < 2; i++) {
          const want = clamp(0.9 * seen[i] + 0.62 * seen[i + 2], -0.24, 0.24);
          tilt[i] += (want - tilt[i]) * Math.min(1, e * 22);
          v[i] += (-9 * tilt[i] - v[i] * 0.25) * e;
          p[i] += v[i] * e;
          if (Math.abs(p[i]) > 0.92) {
            p[i] = Math.sign(p[i]) * 0.92;
            v[i] *= -0.35;
          }
        }
      }
      trail.push([...p]);
      if (trail.length > 46) trail.shift();
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, W, H);
      g.lineJoin = g.lineCap = "round";
      g.strokeStyle = "#000";
      const poly = (pts) => {
        g.beginPath();
        pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q)));
        g.closePath();
      };
      const rim = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ];
      /* the post under it */
      const foot = [cx, cy + R * 0.98];
      g.lineWidth = Math.max(8, R * 0.06);
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(...foot);
      g.moveTo(cx - R * 0.34, foot[1]);
      g.lineTo(cx + R * 0.34, foot[1]);
      g.stroke();
      const T = R * 0.07;
      g.fillStyle = "#000";
      poly(rim.map(([x, y]) => put(x, y)).map(([x, y]) => [x, y + T]));
      g.lineWidth = 3;
      g.fill();
      g.stroke();
      g.fillStyle = "#fff";
      poly(rim.map((q) => put(...q)));
      g.fill();
      g.stroke();
      /* target rings */
      g.lineWidth = 2;
      for (const r of [0.12, 0.42, 0.72]) {
        g.beginPath();
        for (let i = 0; i <= 48; i++) {
          const q = put(Math.cos(i * 0.1309) * r, Math.sin(i * 0.1309) * r);
          i ? g.lineTo(...q) : g.moveTo(...q);
        }
        g.stroke();
      }
      for (let i = 1; i < trail.length; i++) {
        g.lineWidth = (i / trail.length) * R * 0.05;
        g.beginPath();
        g.moveTo(...put(...trail[i - 1]));
        g.lineTo(...put(...trail[i]));
        g.stroke();
      }
      const r = R * 0.12,
        q = put(p[0], p[1], 0.13);
      g.fillStyle = "#000";
      g.beginPath();
      g.arc(...q, r, 0, 7);
      g.fill();
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(q[0] - r * 0.32, q[1] - r * 0.36, r * 0.24, 0, 7);
      g.fill();
    };
  }

  /* portrait: dots gather into a face, then take on their colours and become the photo. Dots make room for
     the mouse, and in the photo the mouse shows the dots underneath */
  let face = () => {},
    faceWake = () => {};
  {
    const c = $(".face"),
      g = c.getContext("2d"),
      im = new Image(),
      photo = new Image(),
      N = small() ? 64 : 84,
      WAIT = 900,
      TURN = 1700;
    let dots = [],
      since = 0,
      timer = 0,
      open = 0,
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
          wait: Math.random() * 0.35 + (0.35 * ((i / N) | 0)) / N,
          ink: `rgb(${d[i * 4]},${d[i * 4 + 1]},${d[i * 4 + 2]})`,
        }));
      shown = -1;
      onScroll();
    };
    im.src = "assets/img/mohammed.jpg";
    photo.src = "assets/img/portrait.jpg";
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
      /* how far the dots have turned into the photo */
      const ready = photo.complete && photo.naturalWidth > 0,
        turn = !ready || !since ? 0 : still ? 1 : clamp((performance.now() - since) / TURN),
        near = mx > ox && mx < ox + u * N && my > oy && my < oy + u * N ? 1 : 0;
      open += (near - open) * (still ? 1 : 0.16);
      if (Math.abs(near - open) < 0.01) open = near;
      else moving = true;
      if (turn > 0 && turn < 1) {
        for (const e of dots) {
          const s = clamp((turn * 1.15 - e.wait) / 0.42),
            grown = Math.max(e.r, 0.05) + (0.74 - e.r) * s * s * (3 - 2 * s);
          if (e.r < 0.07 && !s) continue;
          g.fillStyle = s ? e.ink : "#000";
          g.beginPath();
          g.arc(ox + e.x * u, oy + e.y * u, grown * u, 0, 7);
          g.fill();
        }
        g.globalAlpha = clamp((turn - 0.66) / 0.34);
        g.drawImage(photo, ox, oy, u * N, u * N);
        g.globalAlpha = 1;
        ask();
        return;
      }
      if (turn === 1) {
        g.drawImage(photo, ox, oy, u * N, u * N);
        if (open < 0.02) {
          if (moving) ask();
          return;
        }
        g.save();
        g.beginPath();
        g.arc(mx, my, R * 1.15 * open, 0, 7);
        g.clip();
        g.fillStyle = "#fff";
        g.fillRect(0, 0, W, H);
      }
      g.fillStyle = "#000";
      g.beginPath();
      for (const e of dots) {
        if (e.r < 0.07) continue;
        let x = ox + e.x * u + Math.cos(e.a) * out * e.far * W,
          y = oy + e.y * u + Math.sin(e.a) * out * e.far * H;
        const dx = x - mx,
          dy = y - my,
          q = Math.hypot(dx, dy),
          push = q < R && turn < 1 ? (1 - q / R) ** 2 * R * 0.6 : 0;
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
      if (turn === 1) g.restore();
      if (moving && !still) ask();
    };
    const ask = () => {
      if (!busy) busy = requestAnimationFrame(draw);
    };
    face = (p) => {
      if (p !== shown) {
        shown = k = still ? 1 : p;
        /* the face stands for a moment before it turns into the photo; scrolling back up brings the dots back */
        if (k > 0.985 && !timer)
          timer = setTimeout(() => {
            since = performance.now();
            ask();
          }, WAIT);
        else if (k < 0.8 && timer) {
          clearTimeout(timer);
          timer = since = 0;
        }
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
            ? faced()
            : h === "#contact"
              ? start(contact) + vh * 0.5
              : start($(h)) + ($(h).classList.contains("scene") ? unit * 1.6 : 0)
  );
  document.addEventListener("click", (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || a.dataset.i) return;
    e.preventDefault();
    close(false);
    const y = goal(a.getAttribute("href"));
    scrollTo({ top: y, behavior: Math.abs(y - scrollY) > vh * 4 || still ? "instant" : "smooth" });
  });
  /* the arrows: from the opening to the map, scene by scene, year by year, and a screen at a time through the
     long pages. A second press goes on from where the first one was heading */
  const heading = { y: 0, at: -1e9 };
  $$(".down").forEach(
    (b) =>
      (b.onclick = () => {
        measure();
        const now = performance.now(),
          y = now - heading.at < 1100 ? Math.max(heading.y, scrollY) : scrollY,
          stops = [
            ...(land ? [unit * 2.1] : []),
            ...scenes.map((e) => start(e) + unit * 1.6),
            /* far enough for the face to be complete */
            faced(),
            ...years.map((_, k) => start(path) + (tops.get(path)[1] - vh) * Math.min(1, (k + 0.2) / PATH)),
            start(index),
            start(contact) + vh * 0.5,
          ],
          stop = stops.find((v) => v > y + 24) ?? most,
          long = [about, index].find((e) => y > start(e) - 24 && y < start(e) + tops.get(e)[1] - vh),
          /* a long page ends with its last line at the bottom of the window, never half-way into the next */
          foot = long ? start(long) + tops.get(long)[1] - vh : 0;
        heading.y = Math.min(most, foot > y + vh * 0.1 ? Math.min(stop, y + vh * 0.8, foot) : stop);
        heading.at = now;
        scrollTo({ top: heading.y, behavior: still ? "instant" : "smooth" });
      }),
  );
  ticks.innerHTML = scenes
    .map((s) => {
      const part = parts.indexOf(s),
        p = part < 0 ? P[at(s.id)].name : F[part];
      return `<button type="button"${part < 0 ? "" : ' class="first"'} aria-label="${p}" title="${p}"><i></i></button>`;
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

  /* every part lists what stands on its island */
  parts.forEach((e, k) => {
    $(".list", e).innerHTML = P.map((p, i) => [p, i])
      .filter(([p]) => p.field === k)
      .sort((a, b) => b[0].size - a[0].size)
      .map(([p]) => `<button class="link" type="button" data-i="${p.id}">${p.name}</button>`)
      .join("");
  });

  /* the sun of the map, and the button that stops all movement */
  $("#hour").oninput = (e) => {
    e.target.style.setProperty("--v", e.target.value / 100);
    land?.time(e.target.value / 100);
  };
  const flips = $$(".flip"),
    say3d = () =>
      flips.forEach((b) => {
        b.textContent = !still ? "Turn off 3D" : me.contains(b) ? "Play the flight" : "Turn on 3D";
      });
  flips.forEach(
    (b) =>
      (b.onclick = () => {
        still = !still;
        try {
          localStorage.setItem("3d", still ? "off" : "on");
        } catch {}
        document.documentElement.classList.toggle("calm", still);
        if (!still) me.classList.remove("written");
        land?.calm(still);
        say3d();
        onScroll();
        play();
      }),
  );
  document.documentElement.classList.toggle("calm", still);
  say3d();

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
        .sort((a, b) => a[0].field - b[0].field || b[0].size - a[0].size)
        .map(
          ([p, i], n, all) =>
            `${n && all[n - 1][0].field === p.field ? "" : `<h3 class="group">${F[p.field]}</h3>`}<button class="row" type="button" data-i="${p.id}"><b>${mark(p.name)}</b><span>${mark(p.say)}</span><span>${STATE[p.state]}, ${p.year}</span></button>`,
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
  world.addEventListener("click", (e) => {
    if (!e.target.closest("#tags")) close();
  });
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
    shown = scrollY;
    onScroll();
  });
  document.fonts?.ready.then(refresh);
  const i = P.findIndex((p) => "#" + p.id === location.hash);
  if (i >= 0) open(i);
}
