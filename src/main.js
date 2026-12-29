// One-page slides: swipe, wheel flick, arrow keys, the top menu or the ← → buttons.
// Everything heavy (three.js) lives in scene.js and loads later.
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const saveData = navigator.connection && navigator.connection.saveData;
const phone = matchMedia('(max-width: 760px)').matches;

const slides = [...document.querySelectorAll('.slide')];
const ids = slides.map(s => s.id);
const menuLinks = [...document.querySelectorAll('#menu a')];
const prevB = document.getElementById('prev'), nextB = document.getElementById('next'), count = document.getElementById('count');
const tabs = [...document.querySelectorAll('.tab')], panels = [...document.querySelectorAll('.panel')];
let cur = -1, sel = 0, lockUntil = 0;

const emit = () => {
  const slide = slides[cur];
  const shape = slide.id === 'projects' ? panels[sel].dataset.shape : slide.dataset.shape;
  dispatchEvent(new CustomEvent('stage', {detail: {stage: slide.querySelector('.stage'), shape}}));
};

function go(i, force) {
  i = Math.max(0, Math.min(slides.length - 1, i));
  if (i === cur) return;
  const now = performance.now();
  if (!force && now < lockUntil) return;
  lockUntil = now + 700;
  cur = i;
  slides.forEach((s, k) => { s.classList.toggle('on', k === i); s.classList.toggle('prev', k < i); s.inert = k !== i; s.setAttribute('aria-hidden', k === i ? 'false' : 'true'); });
  menuLinks.forEach((a, k) => a.setAttribute('aria-current', k === i ? 'true' : 'false'));
  prevB.disabled = i === 0; nextB.disabled = i === slides.length - 1;
  count.textContent = `${i + 1} / ${slides.length}`;
  slides[i].scrollTop = 0;
  history.replaceState(null, '', i ? '#' + ids[i] : location.pathname + location.search);
  playPanel();
  emit();
}

// sliding highlight behind the selected tab
const ind = document.querySelector('.tabs .ind');
function moveInd() { const t = tabs[sel]; if (!ind || !t) return;
  ind.style.left = t.offsetLeft + 'px'; ind.style.top = t.offsetTop + 'px'; ind.style.width = t.offsetWidth + 'px'; ind.style.height = t.offsetHeight + 'px'; }
addEventListener('resize', moveInd);
if (document.fonts) document.fonts.ready.then(moveInd);

function pick(k, focus) {
  sel = k;
  tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === k ? 'true' : 'false'); t.tabIndex = j === k ? 0 : -1; });
  panels.forEach((p, j) => { p.classList.toggle('on', j === k); p.inert = j !== k; });
  moveInd();
  if (focus) tabs[k].focus();
  playPanel();
  if (cur === 1) emit();
}

// ── demos: the home covers all move while Home is showing; on Projects, the open one ──
let playing = [];
function playSet(els) {
  playing.forEach(el => { if (!els.includes(el)) { el.classList.remove('play'); flowOf(el)?.stop(); } });
  if (!reduce.matches) els.forEach(el => { el.classList.add('play'); flowOf(el)?.start(); });
  playing = els;
}
const tiles = [...document.querySelectorAll('.tile')];
const playPanel = () => playSet(cur === 0 ? tiles : cur === 1 ? [panels[sel]] : []);

// ── EVAC SIM demo: dots flowing through the doorways to the green exits ──
// Paths are in the cropped screenshot's own pixels (667 × 500). Drawn at the
// screen's pixel density so they stay sharp.
// Each route follows open floor: room → its doorway → corridor → exit,
// traced from where the simulator's own people queue in the screenshot.
const PATHS = [
  [[148, 196], [186, 170], [176, 140], [157, 118]],                                                          // Kitchen → its door → West door (Exit 2)
  [[285, 258], [318, 228], [332, 203], [372, 190], [430, 204], [426, 220], [410, 280], [385, 350], [370, 405]], // Conference → corridor → Lobby → Exit 1
  [[470, 300], [440, 335], [400, 370], [372, 406]],                                                          // Lobby → Exit 1
  [[650, 258], [580, 245], [512, 231], [470, 210], [440, 203], [426, 220], [410, 280], [385, 350], [370, 405]], // east corridor → Lobby → Exit 1
  [[490, 150], [462, 120], [432, 94], [406, 70]]                                                             // open-plan office → North exit (Exit 3)
].map(p => { const seg = []; let tot = 0;
  for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); seg.push(l); tot += l; }
  return {p, seg, tot}; });
const flows = new Map();
function makeFlow(cv) {
  const ctx = cv.getContext('2d');
  // spread 40 people over the routes, longer routes get more of them
  const dots = []; const weights = PATHS.map(P => P.tot), wsum = weights.reduce((a, b) => a + b, 0);
  PATHS.forEach((P, k) => { const n = Math.max(3, Math.round(40 * weights[k] / wsum)); for (let i = 0; i < n; i++) dots.push({path: P, o: i / n + k * 0.137, ph: (i * 1.7 + k) % 6.283, lane: ((i * 7919) % 9 - 4) * 1.1}); });
  const SPEED = 26;   // px per second, in screenshot pixels
  const at = (P, d) => { let i = 0; while (i < P.seg.length - 1 && d > P.seg[i]) d -= P.seg[i++];
    const f = Math.min(1, d / P.seg[i]), a = P.p[i], b = P.p[i + 1], L = P.seg[i] || 1;
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, b[0] - a[0], -(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  const blue = [44, 98, 255], coral = [255, 96, 64];
  let t = 2.2, raf = 0, last = 0, w = 0;
  function size() { const r = cv.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio || 1, 2.5);
    const nw = Math.round(r.width * dpr); if (nw && nw !== w) { w = nw; cv.width = nw; cv.height = Math.round(nw * r.height / r.width); } }
  // a small person: shadow, legs, body, head. y is where the feet touch the floor.
  function person(x, y, col, step, dir, alpha) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(10,20,64,.22)'; ctx.beginPath(); ctx.ellipse(x, y, 4.2, 1.6, 0, 0, 6.283); ctx.fill();
    const sw = Math.sin(step) * 2.2;
    ctx.lineCap = 'round'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(x - 1.1, y - 5); ctx.lineTo(x - 1.1 + sw, y); ctx.moveTo(x + 1.1, y - 5); ctx.lineTo(x + 1.1 - sw, y); ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(x - 1.1, y - 5); ctx.lineTo(x - 1.1 + sw, y); ctx.moveTo(x + 1.1, y - 5); ctx.lineTo(x + 1.1 - sw, y); ctx.stroke();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(x - 3.6, y - 13.4, 7.2, 9.6, 3.2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x - 2.7, y - 12.6, 5.4, 8, 2.6); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x + dir * .4, y - 16.2, 3.4, 0, 6.283); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x + dir * .4, y - 16.2, 2.5, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }
  function draw() {
    size(); if (!w) return;
    const r = cv.getBoundingClientRect(), sx = w / r.width;
    // match the image's object-fit: cover crop
    const scale = Math.max(r.width / 667, r.height / 500) * sx, ox = (cv.width - 667 * scale) / 2, oy = (cv.height - 500 * scale) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const pos = dots.map(d => { const L = d.path.tot, dist = ((d.o * L + t * SPEED) % L + L) % L, [px, py, dx, nx, ny] = at(d.path, dist);
      const sideways = d.lane * Math.min(1, dist / 30, (L - dist) / 30), x = px + nx * sideways, y = py + ny * sideways;   // spread out, narrowing at doors and exits
      const alpha = Math.min(1, dist / 14, (L - dist) / 14); return {x, y, dir: Math.sign(dx) || 1, alpha, step: dist * .45 + d.ph}; });
    pos.sort((a, b) => a.y - b.y);   // draw back to front
    for (const q of pos) {
      let n = 0; for (const o of pos) if ((o.x - q.x) ** 2 + (o.y - q.y) ** 2 < 600) n++;
      const k = Math.min(1, (n - 1) / 4), c = blue.map((v, i) => Math.round(v + (coral[i] - v) * k));
      person(q.x, q.y, `rgb(${c})`, q.step, q.dir, q.alpha);
    }
  }
  function loop(now) { t += Math.min(0.05, (now - last) / 1000 || 0); last = now; draw(); raf = requestAnimationFrame(loop); }
  return {draw, start() { if (raf) return; last = performance.now(); raf = requestAnimationFrame(loop); }, stop() { cancelAnimationFrame(raf); raf = 0; draw(); }};
}
document.querySelectorAll('canvas.flow').forEach(cv => flows.set(cv, makeFlow(cv)));
const flowOf = el => { const cv = el && el.querySelector('canvas.flow'); return cv ? flows.get(cv) : null; };
const drawStills = () => flows.forEach(f => f.draw());
addEventListener('resize', drawStills);

// ── wiring ──
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); go(+g.dataset.go, true); return; }
  const p = e.target.closest('[data-proj]');
  if (p) { e.preventDefault(); pick(+p.dataset.proj); go(1, true); return; }
  const c = e.target.closest('[data-copy]');
  if (c) {
    const out = document.getElementById('copied');
    navigator.clipboard.writeText(c.dataset.copy).then(() => (out.textContent = 'Copied'), () => (out.textContent = 'Select and copy the address'));
    setTimeout(() => (out.textContent = ''), 2500);
  }
});
document.querySelector('.tabs').addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault(); e.stopPropagation();
  pick((sel + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length, true);
});
prevB.onclick = () => go(cur - 1, true);
nextB.onclick = () => go(cur + 1, true);
addEventListener('keydown', e => {
  if (e.target.closest && e.target.closest('input,textarea,[role=tab]')) return;
  if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); go(cur + 1); }
  if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(cur - 1); }
  if (e.key === 'Home') go(0); if (e.key === 'End') go(slides.length - 1);
});
// Wheel: one flick = one slide, unless the current slide still has content to scroll (phones).
let acc = 0, accT = 0;
addEventListener('wheel', e => {
  const s = slides[cur];
  if (s.scrollHeight > s.clientHeight + 2) { const top = s.scrollTop <= 0, end = s.scrollTop + s.clientHeight >= s.scrollHeight - 2;
    if ((e.deltaY < 0 && !top) || (e.deltaY > 0 && !end)) return; }
  e.preventDefault();
  const now = performance.now(); if (now - accT > 250) acc = 0; accT = now;
  acc += Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
  if (Math.abs(acc) > 40) { go(cur + Math.sign(acc)); acc = 0; }
}, {passive: false});
let sx = 0, sy = 0;
addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, {passive: true});
addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
  if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) go(cur + (dx < 0 ? 1 : -1), true); }, {passive: true});

// Home covers: hovering / focusing one morphs the particles into that project's shape
tiles.forEach(t => {
  const on = () => dispatchEvent(new CustomEvent('cover', {detail: t.dataset.shape}));
  const off = () => dispatchEvent(new CustomEvent('cover', {detail: null}));
  t.addEventListener('pointerenter', on); t.addEventListener('pointerleave', off);
  t.addEventListener('focus', on); t.addEventListener('blur', off);
});

// Start: honour #projects, #evac-sim, etc.
const h = location.hash.slice(1), pi = panels.findIndex(p => p.id === h);
pick(pi >= 0 ? pi : 0);
root.classList.add('ready');
go(pi >= 0 ? 1 : Math.max(0, ids.indexOf(h)), true);
drawStills();

// ── three.js: after load, on the first interaction or after 6 s, when idle ──
function webgl() { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; } }
if (!reduce.matches && !saveData && webgl()) {
  let started = false;
  const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
  const evts = ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel'];
  const goScene = () => { if (started) return; started = true; evts.forEach(e => removeEventListener(e, goScene));
    idle(() => import('./scene.js').then(m => { m.start({phone}); emit(); }).catch(() => {}), {timeout: 1500}); };
  const arm = () => { evts.forEach(e => addEventListener(e, goScene, {passive: true})); setTimeout(goScene, 6000); };
  if (document.readyState === 'complete') arm(); else addEventListener('load', arm, {once: true});
}
