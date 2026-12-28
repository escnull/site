// Particle scene. One WebGL context, one draw call.
// The cloud fits itself inside the current slide's ".stage" box and morphs
// into that slide's shape (or the selected project's).
import {WebGLRenderer, Scene, PerspectiveCamera, BufferGeometry, BufferAttribute, ShaderMaterial, Points, Color, Vector2} from 'three';

export function start({phone}) {
  const canvas = document.getElementById('scene');
  let raf = 0, lastInput = performance.now(), running = false, last = performance.now(), rot = 0, firstFrame = true;
  const N = phone ? 8000 : 24000;
  const renderer = new WebGLRenderer({canvas, antialias: false, alpha: true});
  const DPR = Math.min(devicePixelRatio || 1, phone ? 1.75 : 2);
  renderer.setPixelRatio(DPR);
  const scene = new Scene();
  const camera = new PerspectiveCamera(45, 1, 0.1, 200);
  camera.position.z = 32;

  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // ── helpers ──
  const out = () => ({p: new Float32Array(N * 3), tag: new Float32Array(N)});
  // tags: 0 palette · 1 coral accent · 2 crowd agent · 3 aqua / blue accent
  function alongSegments(segs, from, to, o, jitter = 0.08, tag = 0) {
    const lens = segs.map(s => Math.hypot(s[3] - s[0], s[4] - s[1], s[5] - s[2]));
    const tot = lens.reduce((a, b) => a + b, 0);
    for (let i = from; i < to; i++) {
      let d = rnd() * tot, k = 0; while (d > lens[k] && k < lens.length - 1) d -= lens[k++];
      const s = segs[k], f = d / lens[k];
      o.p.set([s[0] + (s[3] - s[0]) * f + (rnd() - .5) * jitter, s[1] + (s[4] - s[1]) * f + (rnd() - .5) * jitter, s[2] + (s[5] - s[2]) * f + (rnd() - .5) * jitter], i * 3);
      o.tag[i] = typeof tag === 'function' ? tag(k) : tag;
    }
  }
  function blob(o, i, c, r) { const u = rnd() * 2 - 1, th = rnd() * 6.283, s = Math.sqrt(1 - u * u), rr = r * Math.cbrt(rnd());
    o.p.set([c[0] + rr * s * Math.cos(th), c[1] + rr * u, c[2] + rr * s * Math.sin(th)], i * 3); }
  function shell(o, i, c, r) { const u = rnd() * 2 - 1, th = rnd() * 6.283, s = Math.sqrt(1 - u * u);
    o.p.set([c[0] + r * s * Math.cos(th), c[1] + r * u, c[2] + r * s * Math.sin(th)], i * 3); }

  // ── Floor plan with a crowd flowing to the exits (hero + EVAC SIM) ──
  const plan = (() => {
    const tf = (x, y, z) => { // turn and tilt the plan toward the viewer
      const cy = Math.cos(.28), sy = Math.sin(.28), cx = Math.cos(1.12), sx = Math.sin(1.12);
      const xr = x * cy - z * sy, zr = x * sy + z * cy;
      return [xr * .92, (y * cx - zr * sx) * .92, (y * sx + zr * cx) * .92];
    };
    const W = 8, D = 5, gap = .65;
    const topDoors = [-6, -2, 2, 6], botDoors = [-5.5, -.25, 5.25];
    const walls = [[-W, -D, W, -D], [-W, D, W, D], [-W, -D, -W, -1], [-W, 1, -W, D], [W, -D, W, -1], [W, 1, W, D],
      [-4, -D, -4, -1], [0, -D, 0, -1], [4, -D, 4, -1], [-3, 1, -3, D], [2.5, 1, 2.5, D]];
    const cut = (z, doors) => { let x = -W; for (const d of doors) { walls.push([x, z, d - gap, z]); x = d + gap; } walls.push([x, z, W, z]); };
    cut(-1, topDoors); cut(1, botDoors);
    const rooms = [[-W, -D, -4, -1, -6, -1], [-4, -D, 0, -1, -2, -1], [0, -D, 4, -1, 2, -1], [4, -D, W, -1, 6, -1],
      [-W, 1, -3, D, -5.5, 1], [-3, 1, 2.5, D, -.25, 1], [2.5, 1, W, D, 5.25, 1]];
    return {tf, walls, rooms, W};
  })();
  const P0 = new Float32Array(N * 3), P1 = new Float32Array(N * 3), P2 = new Float32Array(N * 3), P3 = new Float32Array(N * 3), SEG = new Float32Array(N * 2);
  function crowd() {
    const o = out(), {tf, walls, rooms, W} = plan;
    const nWall = Math.round(N * .66), nFloor = Math.round(N * .03), nExit = Math.round(N * .04);
    const segs = walls.map(([x0, z0, x1, z1]) => [x0, 0, z0, x1, 0, z1]);
    const lens = segs.map(s => Math.hypot(s[3] - s[0], s[5] - s[2])), tot = lens.reduce((a, b) => a + b, 0);
    let i = 0;
    for (; i < nWall; i++) { let d = rnd() * tot, k = 0; while (d > lens[k] && k < lens.length - 1) d -= lens[k++];
      const s = segs[k], f = d / lens[k]; o.p.set(tf(s[0] + (s[3] - s[0]) * f, rnd() * 1.4, s[2] + (s[5] - s[2]) * f), i * 3); }
    for (; i < nWall + nFloor; i++) o.p.set(tf((rnd() - .5) * 2 * W, 0, (rnd() - .5) * 10), i * 3);
    for (; i < nWall + nFloor + nExit; i++) { const side = i % 2 ? 1 : -1; o.p.set(tf(side * (W + .5) + (rnd() - .5) * .6, rnd() * .3, (rnd() - .5) * 1.8), i * 3); o.tag[i] = 3; }
    for (; i < N; i++) {   // agents: room → door → corridor → nearest exit
      const r = rooms[i % rooms.length];
      const sx = r[0] + .6 + rnd() * (r[2] - r[0] - 1.2), sz = r[1] + .6 + rnd() * (r[3] - r[1] - 1.2);
      const dx = r[4] + (rnd() - .5) * .7, dz = r[5];
      const cz = (rnd() - .5) * 1.3, ex = (dx < 0 ? -1 : 1) * (W + 1.2), ez = (rnd() - .5) * 1.2;
      const pts = [[sx, sz], [dx, dz], [dx, cz], [ex, ez]];
      const L = [1, 2, 3].map(k => Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1])), T = L[0] + L[1] + L[2];
      [P0, P1, P2, P3].forEach((A, k) => A.set(tf(pts[k][0], .15, pts[k][1]), i * 3));
      SEG[i * 2] = L[0] / T; SEG[i * 2 + 1] = (L[0] + L[1]) / T;
      o.p.set(P0.subarray(i * 3, i * 3 + 3), i * 3); o.tag[i] = 2;
    }
    return o;
  }

  // ── LLM agent → rules gate graph (Investigation Game) ──
  function agentGraph() {
    const o = out(), segs = [];
    const rect = (cx, cy, w, h) => { const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2; return [[x0, y0, 0, x1, y0, 0], [x1, y0, 0, x1, y1, 0], [x1, y1, 0, x0, y1, 0], [x0, y1, 0, x0, y0, 0]]; };
    const input = rect(-6, 3, 4, 2), state = rect(6.4, 3, 3.2, 2);
    const lines = [[-7.4, 3.4, 0, -4.6, 3.4, 0], [-7.4, 2.8, 0, -5.2, 2.8, 0], [-7.4, 2.2, 0, -5.8, 2.2, 0]];
    const gate = []; for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + .39, b = (k + 1) / 8 * 6.283 + .39; gate.push([2.6 + Math.cos(a) * 1.5, -.6 + Math.sin(a) * 1.5, 0, 2.6 + Math.cos(b) * 1.5, -.6 + Math.sin(b) * 1.5, 0]); }
    const bars = [[2.1, -1.5, 0, 2.1, .3, 0], [2.6, -1.5, 0, 2.6, .3, 0], [3.1, -1.5, 0, 3.1, .3, 0]];
    const toAgent = [[-6, 2, 0, -4.6, .6, 0], [-4.6, .6, 0, -3.3, -.2, 0]], toGate = [[-.5, -.6, 0, 1.1, -.6, 0]];
    const ok = [[3.8, .5, 0, 5.4, 2, 0]];
    const arc = []; for (let k = 0; k < 14; k++) { const a = Math.PI * (k / 14), b = Math.PI * ((k + 1) / 14); arc.push([.55 + Math.cos(a) * 2.1, -2.4 - Math.sin(a) * 1.6, 0, .55 + Math.cos(b) * 2.1, -2.4 - Math.sin(b) * 1.6, 0]); }
    const n1 = Math.round(N * .26), n2 = n1 + Math.round(N * .3), n3 = n2 + Math.round(N * .08), n4 = n3 + Math.round(N * .1);
    alongSegments([...input, ...state, ...lines, ...gate, ...bars], 0, n1, o, .1);
    for (let i = n1; i < n2; i++) i % 3 ? shell(o, i, [-1.9, -.6, 0], 1.6) : blob(o, i, [-1.9, -.6, 0], 1.4);
    alongSegments([...toAgent, ...toGate], n2, n3, o, .12);
    alongSegments(ok, n3, n4, o, .14, 3);
    alongSegments(arc, n4, N, o, .14, 1);
    return o;
  }

  // ── Building with one lit room (BlueprintRAG) ──
  function tower() {
    const o = out(), w = 5.4, d = 3.4, fh = 2.4, F = 3, segs = [];
    for (let f = 0; f <= F; f++) { const y = f * fh - F * fh / 2;
      segs.push([-w, y, -d, w, y, -d], [w, y, -d, w, y, d], [w, y, d, -w, y, d], [-w, y, d, -w, y, -d]);
      if (f < F) [[-w, -d], [w, -d], [w, d], [-w, d], [0, -d], [0, d]].forEach(([x, z]) => segs.push([x, y, z, x, y + fh, z])); }
    for (let f = 0; f < F; f++) { const y = f * fh - F * fh / 2; segs.push([0, y, -d, 0, y, d], [-w, y, 0, w, y, 0]); }
    const n = Math.round(N * .8);
    alongSegments(segs, 0, n, o, .1);
    for (let i = n; i < N; i++) { o.p.set([w * .5 + (rnd() - .5) * w * .9, -fh * .5 + rnd() * fh, -d * .5 + (rnd() - .5) * d * .9], i * 3); o.tag[i] = 1; }
    return o;
  }

  // ── Neural network layers (About) ──
  function network() {
    const o = out(), L = [4, 6, 6, 3], X = [-7, -2.4, 2.4, 7], nodes = [];
    L.forEach((n, l) => { for (let k = 0; k < n; k++) nodes.push({l, c: [X[l], (k - (n - 1) / 2) * 1.75, 0]}); });
    const segs = []; for (const a of nodes) for (const b of nodes) if (b.l === a.l + 1) segs.push([...a.c, ...b.c]);
    const nN = Math.round(N * .42); let i = 0;
    for (; i < nN; i++) { const nd = nodes[i % nodes.length]; shell(o, i, nd.c, .48); if (nd.l === 3) o.tag[i] = 3; if (nd.l === 0) o.tag[i] = 1; }
    alongSegments(segs, nN, N, o, .05);
    return o;
  }

  // ── Rising path (Experience) ──
  function risingPath() {
    const o = out(), pts = [[-8, -4.4], [-4.5, -3.2], [-1.5, -1.1], [1.8, .4], [5, 2.6], [8, 4.4]];
    const cr = (t) => { const n = pts.length - 1, i = Math.min(n - 1, Math.floor(t * n)), u = t * n - i;
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n, i + 2)];
      return [0, 1].map(k => .5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u)); };
    const nP = Math.round(N * .55), nM = nP + Math.round(N * .2); let i = 0;
    for (; i < nP; i++) { const t = rnd(), [x, y] = cr(t); o.p.set([x + (rnd() - .5) * .25, y + (rnd() - .5) * .25, (rnd() - .5) * .9], i * 3); }
    const ms = [.18, .55, .9];
    for (; i < nM; i++) { const k = i % 3, [x, y] = cr(ms[k]); shell(o, i, [x, y, 0], .7); o.tag[i] = k === 2 ? 1 : 3; }
    for (; i < N; i++) { const gx = Math.round((rnd() - .5) * 16), gy = (rnd() - .5) * 10; i % 2 ? o.p.set([gx, gy, -1.5], i * 3) : o.p.set([(rnd() - .5) * 16, Math.round(gy), -1.5], i * 3); }
    return o;
  }

  // ── Connected skill graph (Skills) ──
  function skillGraph() {
    const o = out(), n = 20, ga = Math.PI * (3 - Math.sqrt(5)), nodes = [];
    for (let k = 0; k < n; k++) { const y = 1 - (k + .5) / n * 2, r = Math.sqrt(1 - y * y), t = ga * k, R = 7 * (.85 + rnd() * .3); nodes.push([Math.cos(t) * r * R, y * R * .85, Math.sin(t) * r * R]); }
    const segs = []; nodes.forEach((a, i) => nodes.map((b, j) => [Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), j]).filter(x => x[1] > i).sort((p, q) => p[0] - q[0]).slice(0, 3).forEach(([, j]) => segs.push([...a, ...nodes[j]])));
    const nN = Math.round(N * .4); let i = 0;
    for (; i < nN; i++) { blob(o, i, nodes[i % n], .55); if (i % n < 4) o.tag[i] = 3; else if (i % n < 6) o.tag[i] = 1; }
    alongSegments(segs, nN, N, o, .1);
    return o;
  }

  // ── @ sign (Contact) ──
  function atSign() {
    const o = out(), cw = 600, ch = 600, c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d'); x.font = '800 520px Bricolage, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('@', cw / 2, ch / 2 + 20);
    const d = x.getImageData(0, 0, cw, ch).data, pts = [];
    for (let y = 0; y < ch; y += 2) for (let xx = 0; xx < cw; xx += 2) if (d[(y * cw + xx) * 4 + 3] > 128) pts.push(xx, y);
    for (let i = 0; i < N; i++) { const k = Math.floor(rnd() * pts.length / 2) * 2; o.p.set([(pts[k] - cw / 2) * .026, -(pts[k + 1] - ch / 2) * .026, (rnd() - .5) * 1.4], i * 3); if (rnd() < .12) o.tag[i] = 3; }
    return o;
  }

  // ── sample a 2D drawing into particles (layers get their own depth) ──
  function sample(draw, W, H) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); x.fillStyle = '#000'; x.strokeStyle = '#000'; draw(x);
    const d = x.getImageData(0, 0, W, H).data, pts = [];
    for (let y = 0; y < H; y += 2) for (let xx = 0; xx < W; xx += 2) if (d[(y * W + xx) * 4 + 3] > 128) pts.push(xx, y);
    return pts;
  }
  function fromLayers(layers, W, H, scale) {
    const o = out(); let i = 0;
    layers.forEach((L, li) => { const n = li === layers.length - 1 ? N - i : Math.round(N * L.share);
      for (let k = 0; k < n; k++, i++) { const p = Math.floor(rnd() * L.pts.length / 2) * 2;
        o.p.set([(L.pts[p] - W / 2 + rnd() * 1.2) * scale, -(L.pts[p + 1] - H / 2 + rnd() * 1.2) * scale, L.z + (rnd() - .5) * L.depth], i * 3); o.tag[i] = L.tag || 0; } });
    return o;
  }
  const rr = (x, X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };

  // ── Someone coding at a laptop (home) ──
  function coder() {
    const W = 1000, H = 800;
    const person = sample(x => {
      x.beginPath(); x.arc(500, 196, 82, 0, 6.283); x.fill();                                         // head
      x.beginPath(); x.moveTo(414, 190); x.bezierCurveTo(410, 96, 590, 86, 590, 176); x.bezierCurveTo(560, 140, 470, 132, 430, 178); x.closePath(); x.fill(); // hair
      x.beginPath(); x.ellipse(418, 204, 12, 20, 0, 0, 6.283); x.fill(); x.beginPath(); x.ellipse(582, 204, 12, 20, 0, 0, 6.283); x.fill(); // ears
      x.fillRect(470, 266, 60, 46);                                                                   // neck
      x.beginPath(); x.moveTo(282, 600); x.bezierCurveTo(286, 380, 360, 312, 500, 306); x.bezierCurveTo(640, 312, 714, 380, 718, 600); x.closePath(); x.fill(); // hoodie
      x.lineWidth = 58; x.lineCap = 'round';
      x.beginPath(); x.moveTo(332, 430); x.quadraticCurveTo(300, 600, 420, 640); x.stroke();          // arms
      x.beginPath(); x.moveTo(668, 430); x.quadraticCurveTo(700, 600, 580, 640); x.stroke();
      x.globalCompositeOperation = 'destination-out';
      x.beginPath(); x.moveTo(460, 312); x.lineTo(500, 372); x.lineTo(540, 312); x.closePath(); x.fill(); // collar
      x.lineWidth = 6; x.beginPath(); x.moveTo(470, 360); x.lineTo(462, 430); x.moveTo(530, 360); x.lineTo(538, 430); x.stroke(); // hoodie strings
      x.fillRect(250, 408, 500, 340);                                                                 // hidden behind the laptop
    }, W, H);
    const laptop = sample(x => {
      rr(x, 262, 420, 476, 288, 24); x.lineWidth = 18; x.stroke();                                    // screen outline
      x.beginPath(); x.moveTo(206, 716); x.lineTo(794, 716); x.lineTo(846, 744); x.lineTo(154, 744); x.closePath(); x.fill(); // base
    }, W, H);
    const glyph = sample(x => { x.font = '800 200px Bricolage, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('</>', 500, 566); }, W, H);
    const desk = sample(x => {
      x.fillRect(60, 756, 880, 14);
      rr(x, 846, 668, 62, 80, 10); x.fill(); x.lineWidth = 12; x.beginPath(); x.arc(912, 706, 20, -1.4, 1.4); x.stroke(); // mug
      x.lineWidth = 5; [[862, 650, 852, 620], [878, 650, 888, 616], [894, 650, 886, 624]].forEach(([a, b, c, d]) => { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + 14, (b + d) / 2, c, d); x.stroke(); }); // steam
      rr(x, 96, 690, 70, 58, 8); x.fill();                                                             // plant pot
      [[131, 690, 92, 610], [131, 690, 131, 590], [131, 690, 172, 616]].forEach(([a, b, c, d]) => { x.beginPath(); x.ellipse((a + c) / 2, (b + d) / 2, 14, 40, Math.atan2(c - a, b - d), 0, 6.283); x.fill(); });
    }, W, H);
    const code = sample(x => {
      x.font = '700 66px JBMono, ui-monospace, monospace';
      [['{ }', 690, 120], ['=>', 770, 250], ['[ ]', 160, 170], ['01', 120, 330]].forEach(([t, a, b]) => x.fillText(t, a, b));
    }, W, H);
    return fromLayers([{pts: person, share: .36, z: -1.3, depth: .9}, {pts: laptop, share: .26, z: .9, depth: .35}, {pts: glyph, share: .14, z: 1, depth: .3, tag: 3},
      {pts: desk, share: .14, z: .2, depth: 1}, {pts: code, share: .08, z: 0, depth: .7, tag: 1}], W, H, .0175);
  }
  // ── Camera (Taylor-Made photo booth) ──
  function cameraIcon() {
    const W = 900, H = 700;
    const body = sample(x => {
      rr(x, 110, 190, 680, 420, 60); x.fill(); rr(x, 300, 130, 220, 90, 24); x.fill();
      x.globalCompositeOperation = 'destination-out';
      const ring = (r, cut) => { x.globalCompositeOperation = cut ? 'destination-out' : 'source-over'; x.beginPath(); x.arc(450, 405, r, 0, 6.283); x.fill(); };
      ring(160, true); ring(130); ring(96, true); ring(58);
      x.globalCompositeOperation = 'destination-out'; rr(x, 640, 240, 90, 44, 12); x.fill();
    }, W, H);
    const flash = sample(x => { rr(x, 640, 240, 90, 44, 12); x.fill(); }, W, H);
    return fromLayers([{pts: body, share: .9, z: 0, depth: 1.4}, {pts: flash, share: .1, z: .3, depth: .6, tag: 1}], W, H, .0165);
  }

  const builders = {coder, camera: cameraIcon, crowd, agent: agentGraph, tower, nn: network, path: risingPath, skills: skillGraph, at: atSign};
  const FIT = {coder: 8.6, camera: 7.4, crowd: 9, agent: 8.6, tower: 8, nn: 8.6, path: 9, skills: 8.6, at: 7.6};
  const SPIN = {skills: .08, tower: .16};
  const cache = {};
  const target = k => cache[k] || (cache[k] = builders[k]());

  // ── geometry ──
  const geo = new BufferGeometry();
  const A = new Float32Array(N * 3), B = new Float32Array(N * 3), TA = new Float32Array(N), TB = new Float32Array(N), S = new Float32Array(N);
  for (let i = 0; i < N; i++) S[i] = rnd();
  const attr = (name, arr, n) => geo.setAttribute(name, new BufferAttribute(arr, n));
  attr('position', A, 3); attr('aB', B, 3); attr('aTagA', TA, 1); attr('aTagB', TB, 1); attr('aSeed', S, 1);
  target('crowd');   // fills the agent paths
  const first = target('coder');
  attr('aP0', P0, 3); attr('aP1', P1, 3); attr('aP2', P2, 3); attr('aP3', P3, 3); attr('aSeg', SEG, 2);
  A.set(first.p); B.set(first.p); TA.set(first.tag); TB.set(first.tag);

  const PAL = {light: ['#0A1440', '#1D3FE0', '#FF6A4D']};
  const u = {
    uMix: {value: 1}, uTime: {value: 0}, uDpr: {value: DPR}, uIn: {value: 0}, uPt: {value: 1},
    uMouse: {value: new Vector2(9, 9)}, uAspect: {value: 1},
    uC0: {value: new Color(PAL.light[0])}, uC1: {value: new Color(PAL.light[1])}, uC2: {value: new Color(PAL.light[2])}
  };
  const mat = new ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, depthTest: false,
    vertexShader: `
      attribute vec3 aB, aP0, aP1, aP2, aP3; attribute vec2 aSeg; attribute float aTagA, aTagB, aSeed;
      uniform float uMix, uTime, uDpr, uIn, uPt, uAspect; uniform vec2 uMouse; uniform vec3 uC0, uC1, uC2;
      varying vec3 vC; varying float vA;
      vec3 h3(float n){ return fract(sin(vec3(n, n * 1.37, n * 2.11)) * 43758.5453) - .5; }
      float isTag(float a, float v){ return step(v - .5, a) * step(a, v + .5); }
      void main(){
        float t = clamp(uMix * 1.5 - aSeed * .5, 0., 1.); t = t * t * (3. - 2. * t);
        vec3 p = mix(position, aB, t);
        float arc = sin(t * 3.14159);
        p += h3(aSeed * 91.7) * arc * 5.;
        p.xz = mat2(cos(arc), -sin(arc), sin(arc), cos(arc)) * p.xz;
        float a = 1.;
        float w = mix(isTag(aTagA, 2.), isTag(aTagB, 2.), t);
        if (w > 0.) {   // agents walk room → door → corridor → exit, then start again
          float s = fract(uTime * (.06 + aSeed * .05) + aSeed * 7.);
          vec3 q = s < aSeg.x ? mix(aP0, aP1, s / aSeg.x) : s < aSeg.y ? mix(aP1, aP2, (s - aSeg.x) / (aSeg.y - aSeg.x)) : mix(aP2, aP3, (s - aSeg.y) / (1. - aSeg.y));
          p = mix(p, q, w);
          a = mix(1., smoothstep(0., .05, s) * (1. - smoothstep(.9, 1., s)), w);
        }
        p += h3(aSeed * 13.1) * .14 * sin(uTime * (.6 + aSeed) + aSeed * 40.);
        p *= mix(.5, 1., uIn);
        vec4 mv = modelViewMatrix * vec4(p, 1.); vec4 cl = projectionMatrix * mv;
        vec2 n = cl.xy / cl.w, d = n - uMouse; d.x *= uAspect; float dist = length(d);
        n += (d / max(dist, 1e-4)) * exp(-dist * dist * 60.) * .045 / vec2(uAspect, 1.);
        cl.xy = n * cl.w; gl_Position = cl;
        float tg = t < .5 ? aTagA : aTagB;
        float c = fract(aSeed * 7.13);
        vec3 col = c < .8 ? uC0 : c < .93 ? uC1 : uC2;
        if (isTag(tg, 1.) > 0.) col = uC2;
        if (isTag(tg, 2.) > 0.) col = uC2;
        if (isTag(tg, 3.) > 0.) col = uC1;
        vC = col;
        gl_PointSize = (1.5 + step(.94, aSeed) * .6 + isTag(tg, 2.) * .8) * uDpr * uPt * (32. / -mv.z);
        vA = a * uIn * (.78 + .22 * step(.5, isTag(tg, 1.) + isTag(tg, 2.) + isTag(tg, 3.)));
      }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, vA * (1. - smoothstep(.3, .5, d))); }`
  });
  const pts = new Points(geo, mat); pts.frustumCulled = false; scene.add(pts);

  // ── morphing ──
  let from = 'coder', to = 'coder';
  function morphTo(k) {
    if (!k || k === to) return;
    const tgt = target(k), cur = target(to);
    from = to; to = k;
    A.set(cur.p); TA.set(cur.tag); B.set(tgt.p); TB.set(tgt.tag);
    for (const n of ['position', 'aB', 'aTagA', 'aTagB']) geo.attributes[n].needsUpdate = true;
    u.uMix.value = 0; wake();
  }

  // ── which stage are we on? (set by main.js when the slide or project changes) ──
  let active = null, override = null, base = 'coder', theme = 'light';
  const pal = {c0: new Color(), c1: new Color(), c2: new Color()};
  addEventListener('stage', e => { active = e.detail.stage; base = e.detail.shape; if (!override) morphTo(base); wake(); });
  addEventListener('cover', e => { override = e.detail; morphTo(override || base); });

  // ── fit the cloud into the active stage box ──
  let gx = 0, gy = 0, gs = 1, vis = 0;
  function layout(snap) {
    const r = active ? active.getBoundingClientRect() : null;
    const wpp = 2 * Math.tan(22.5 * Math.PI / 180) * camera.position.z / innerHeight;
    let tx = gx, ty = gy, ts = gs, tv = 0;
    if (r && r.width > 40 && r.height > 40) { tx = (r.left + r.width / 2 - innerWidth / 2) * wpp; ty = -(r.top + r.height / 2 - innerHeight / 2) * wpp;
      ts = Math.min(r.width, r.height) * wpp / (2 * (FIT[to] || 8.6)); tv = 1; }
    const k = snap ? 1 : .18;
    gx += (tx - gx) * k; gy += (ty - gy) * k; gs += (ts - gs) * k; vis += (tv - vis) * .12;
    pts.position.set(gx, gy, 0); pts.scale.setScalar(gs);
    u.uPt.value = Math.max(.75, Math.min(1.25, Math.sqrt(gs)));
  }

  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); u.uAspect.value = w / h; wake(); }
  addEventListener('resize', resize); resize();

  // ── run only when it matters ──
  function wake() { lastInput = performance.now(); if (!running && !document.hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); } }
  addEventListener('pointermove', e => { u.uMouse.value.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); wake(); }, {passive: true});
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); running = false; } else wake(); });

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    u.uTime.value += dt;
    u.uIn.value = Math.min(1, u.uIn.value + dt / 1.2);
    u.uMix.value = Math.min(1, u.uMix.value + dt / 1.4);
    const p = PAL[theme]; pal.c0.set(p[0]); pal.c1.set(p[1]); pal.c2.set(p[2]);
    u.uC0.value.lerp(pal.c0, .08); u.uC1.value.lerp(pal.c1, .08); u.uC2.value.lerp(pal.c2, .08);
    layout(firstFrame);
    const spin = SPIN[to];
    if (spin) rot += dt * spin; else { const home = Math.round(rot / 6.283) * 6.283 + Math.sin(u.uTime.value * .35) * .22; rot += (home - rot) * .04; }
    pts.rotation.y = rot; pts.rotation.x = Math.sin(u.uTime.value * .3) * .05;
    mat.opacity = vis;
    u.uIn.value = Math.min(u.uIn.value, vis + .001);
    renderer.render(scene, camera);
    if (firstFrame) { firstFrame = false; canvas.classList.add('on'); document.documentElement.classList.add('gl'); }
    // keep looping while morphing, while input is recent, or while the crowd loop is on screen
    const busy = u.uMix.value < 1 || now - lastInput < 4000 || to === 'crowd';
    if (busy) raf = requestAnimationFrame(frame); else running = false;
  }
  wake();
}
