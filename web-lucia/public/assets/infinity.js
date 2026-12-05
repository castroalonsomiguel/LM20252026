/* La figura de la portada: una cinta de Möbius holográfica (celosía de triángulos que brilla
   en azul celeste) que gira mirando al cursor.
   - Portada: [data-infinity] con un <canvas>, un SVG de reserva y un <nav> con las partes de la web.
     Al pasar el cursor por la figura aparecen las partes; al pinchar una, la cinta se pone de cara,
     acelera y la cámara la atraviesa por el centro; entonces se carga la página nueva.
   - Páginas abiertas desde ella (?entrada=infinito): entry() hace el gesto inverso. */
import * as THREE from './vendor/three.module.min.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = 1.55;    // radio de la cinta
const W = 0.46;    // media anchura de la cinta
const TILT = -1.0; // inclinación en reposo
const C = { band: 0x8fd3ff, line: 0x9fdcff, edge: 0xdcf4ff, halo: 0x3aa8ff, node: 0xe6f7ff };

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;

/* un punto de la cinta: u da la vuelta (0..2π), v cruza la anchura (-W..W) */
function mobius(u, v, t = new THREE.Vector3()) {
  const r = R + v * Math.cos(u / 2);
  return t.set(r * Math.cos(u), r * Math.sin(u), v * Math.sin(u / 2));
}
/* su borde es una sola curva: dos vueltas a v = W */
class Edge extends THREE.Curve {
  getPoint(s, t = new THREE.Vector3()) { return mobius(s * Math.PI * 4, W, t); }
}

function webgl() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

/* ---------------- la escena ---------------- */
function makeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 100);
  camera.position.set(0, 0, 8);

  const face = new THREE.Group();  // gira para mirar al cursor
  const tilt = new THREE.Group();  // la inclinación de la cinta
  const spin = new THREE.Group();  // la cinta da vueltas sobre sí misma
  scene.add(face); face.add(tilt); tilt.add(spin);
  tilt.rotation.x = TILT;

  const add = (o) => { spin.add(o); return o; };
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

  // 1. la superficie: un velo azul casi transparente
  const NU = 240, NV = 6, verts = [], idx = [];
  for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
    const p = mobius((i / NU) * Math.PI * 2, -W + (2 * W * j) / NV); verts.push(p.x, p.y, p.z);
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
    const a = i * (NV + 1) + j, b = a + NV + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const surf = new THREE.BufferGeometry();
  surf.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3)); surf.setIndex(idx);
  const veil = glow(C.band, 0.09);
  add(new THREE.Mesh(surf, veil));

  // 2. la celosía de triángulos: tres raíles y diagonales en zigzag
  const LU = 132, rails = [-W, 0, W], seg = [], nodes = [];
  const P = (i, v) => mobius((i / LU) * Math.PI * 2, v);
  for (let i = 0; i < LU; i++) {
    for (const v of rails) { const a = P(i, v), b = P(i + 1, v); seg.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (let k = 0; k < 2; k++) {
      const v0 = rails[k], v1 = rails[k + 1], a = P(i, i % 2 ? v0 : v1), b = P(i + 1, i % 2 ? v1 : v0);
      seg.push(a.x, a.y, a.z, b.x, b.y, b.z);
    }
    if (i % 3 === 0) { const a = P(i, -W), b = P(i, W); seg.push(a.x, a.y, a.z, b.x, b.y, b.z); }
    for (const v of rails) { const a = P(i, v); nodes.push(a.x, a.y, a.z); }
  }
  const lat = new THREE.BufferGeometry(); lat.setAttribute('position', new THREE.Float32BufferAttribute(seg, 3));
  const lines = new THREE.LineBasicMaterial({ color: C.line, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.LineSegments(lat, lines));

  // 3. los nudos de la celosía
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(nodes, 3));
  const dots = new THREE.PointsMaterial({ color: C.node, size: 0.035, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.Points(ng, dots));

  // 4. el borde: una línea brillante con su halo
  const edge = new Edge();
  const edgeMat = glow(C.edge, 0.95), haloMat = glow(C.halo, 0.16);
  add(new THREE.Mesh(new THREE.TubeGeometry(edge, 520, 0.012, 6, true), edgeMat));
  add(new THREE.Mesh(new THREE.TubeGeometry(edge, 260, 0.05, 8, true), haloMat));

  // 5. luces que recorren el borde
  const NP = 14, pp = new Float32Array(NP * 3), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pulseMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.11, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.Points(pg, pulseMat));
  const tmp = new THREE.Vector3();

  // 6. una cinta invisible más ancha para "tocarla" con el cursor
  const hitGeo = new THREE.BufferGeometry(), hv = [];
  for (let i = 0; i <= 120; i++) for (let j = 0; j <= 1; j++) { const p = mobius((i / 120) * Math.PI * 2, j ? W * 1.9 : -W * 1.9); hv.push(p.x, p.y, p.z); }
  const hi = []; for (let i = 0; i < 120; i++) { const a = i * 2; hi.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
  hitGeo.setAttribute('position', new THREE.Float32BufferAttribute(hv, 3)); hitGeo.setIndex(hi);
  const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  spin.add(hit);

  let energy = 0;
  function update(time, dt, spinSpeed) {
    spin.rotation.z += dt * spinSpeed;
    for (let k = 0; k < NP; k++) {
      edge.getPoint(((k / NP) + time * 0.00005 * (1 + energy * 3)) % 1, tmp);
      pp[k * 3] = tmp.x; pp[k * 3 + 1] = tmp.y; pp[k * 3 + 2] = tmp.z;
    }
    pg.attributes.position.needsUpdate = true;
    const flicker = 1 + Math.sin(time * 0.004) * 0.04;
    lines.opacity = (0.42 + energy * 0.35) * flicker;
    veil.opacity = 0.07 + energy * 0.07;
    haloMat.opacity = 0.14 + energy * 0.2;
    dots.opacity = 0.6 + energy * 0.3;
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const needH = Math.max(2.3 / 0.58, (2 * (R + W) + 0.2) / ((camera.aspect < 0.8 ? 0.92 : 0.64) * camera.aspect));
    camera.position.z = needH / (2 * tan);
    camera.updateProjectionMatrix();
  }
  return { renderer, scene, camera, face, tilt, spin, hit, update, resize, setEnergy: (e) => { energy = e; }, getEnergy: () => energy };
}

/* ---------------- portada ---------------- */
function mountHero(root) {
  const canvas = root.querySelector('canvas');
  const items = [...root.querySelectorAll('[data-go]')];
  const live = webgl() && !REDUCED;
  root.classList.add(live ? 'is-live' : 'is-static');

  let S = null, failed = false;
  if (live) {
    try { S = makeScene(canvas); S.renderer.debug.onShaderError = () => { failed = true; }; }
    catch { S = null; root.classList.replace('is-live', 'is-static'); }
  }

  /* cada parte de la web cuelga de un punto fijo alrededor de la cinta (en pantalla) */
  const anchors = items.map((a) => ((Number(a.dataset.i) + 0.5) / items.length) * Math.PI * 2 + Math.PI / 2);
  function place() {
    const r = root.getBoundingClientRect();
    const kx = Math.min(r.width * 0.4, 560), ky = Math.min(r.height * (r.width < 640 ? 0.26 : 0.36), 300);
    items.forEach((a, i) => {
      const hw = a.offsetWidth / 2, hh = a.offsetHeight / 2;
      let px = r.width / 2 + Math.cos(anchors[i]) * kx, py = r.height / 2 - Math.sin(anchors[i]) * ky;
      px = Math.max(hw + 8, Math.min(r.width - hw - 8, px));
      py = Math.max(hh + 8, Math.min(r.height - hh - 8, py));
      a.style.setProperty('--x', `${Math.round(px)}px`);
      a.style.setProperty('--y', `${Math.round(py)}px`);
    });
  }

  /* abrir y cerrar las partes */
  let closeTimer = 0;
  const open = () => { clearTimeout(closeTimer); root.classList.add('is-open'); };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!root.matches(':focus-within')) root.classList.remove('is-open'); }, 1600); };
  root.addEventListener('focusin', open);
  root.addEventListener('focusout', closeSoon);
  items.forEach((a) => { a.addEventListener('pointerenter', open); a.addEventListener('pointerleave', closeSoon); });

  /* el cursor: la cinta lo mira siempre; encima de ella se encienden las partes */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pointer = null, over = false;
  function overFigure(e) {
    const r = canvas.getBoundingClientRect();
    if (!S) {
      const fx = (e.clientX - r.left) / r.width - 0.5, fy = (e.clientY - r.top) / r.height - 0.5;
      return Math.abs(fx) < 0.4 && Math.abs(fy) < 0.25;
    }
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, S.camera);
    return ray.intersectObject(S.hit, false).length > 0;
  }
  addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: -(((e.clientY - r.top) / r.height) * 2 - 1) };
    const now = overFigure(e);
    if (now !== over) { over = now; root.classList.toggle('is-hot', over); if (over) open(); else closeSoon(); }
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; over = false; root.classList.remove('is-hot'); closeSoon(); });
  canvas.addEventListener('click', (e) => { // en el móvil no hay cursor: un toque abre o cierra
    if (e.pointerType === 'mouse' && !overFigure(e)) return;
    root.classList.contains('is-open') ? root.classList.remove('is-open') : open();
  });

  /* pinchar una parte: la cinta se pone de cara, acelera y la cámara pasa por su centro */
  let leaving = null;
  items.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    if (leaving) return;
    const href = `${a.getAttribute('href')}?entrada=infinito`;
    if (!S) { location.href = href; return; }
    root.classList.add('is-leaving');
    leaving = { start: performance.now(), href, q: S.face.quaternion.clone(), tilt: S.tilt.rotation.x };
  }));

  if (!S) { place(); addEventListener('resize', place); return; }

  /* volver con el botón de atrás del navegador: la portada vuelve a estar quieta */
  addEventListener('pageshow', (e) => {
    if (!e.persisted || !S) return;
    leaving = null; root.classList.remove('is-leaving', 'is-open', 'is-hot'); root.style.setProperty('--flash', '0');
    S.face.position.set(0, 0, 0); S.face.scale.setScalar(1); S.tilt.rotation.x = TILT;
  });

  const look = new THREE.Object3D(), target = new THREE.Vector3(), front = new THREE.Quaternion();
  let raf = 0, last = performance.now(), visible = true;
  const LEAVE = 1300;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50); last = now;
    if (leaving) {
      const k = Math.min((now - leaving.start) / LEAVE, 1), e = ease(k), e1 = easeIn(Math.max(0, (k - 0.35) / 0.65));
      S.face.quaternion.slerpQuaternions(leaving.q, front, Math.min(1, e * 1.6));
      S.tilt.rotation.x = leaving.tilt * (1 - Math.min(1, e * 1.4));
      S.face.scale.setScalar(1 + e1 * 5.5);
      S.face.position.z = e1 * (S.camera.position.z - 0.6);
      S.setEnergy(1 + e * 2);
      S.update(now, dt, 0.0006 + e * 0.012);
      root.style.setProperty('--flash', Math.max(0, (k - 0.55) / 0.45).toFixed(3));
      if (k >= 1 && !leaving.done) { leaving.done = true; location.href = leaving.href; }
    } else {
      // mira al cursor; sin cursor, se mece despacio
      if (pointer) target.set(pointer.x * 4.2, pointer.y * 3.2, 6);
      else target.set(Math.sin(now * 0.0004) * 1.2, Math.cos(now * 0.00033) * 0.6, 6);
      look.position.copy(S.face.position); look.lookAt(target);
      S.face.quaternion.slerp(look.quaternion, 0.07);
      S.setEnergy(S.getEnergy() + ((over ? 1 : 0) - S.getEnergy()) * 0.08);
      S.update(now, dt, 0.00018 + S.getEnergy() * 0.0005);
    }
    S.renderer.render(S.scene, S.camera);
    if (failed) {
      cancelAnimationFrame(raf); raf = 0; S.renderer.dispose(); S = null;
      root.classList.replace('is-live', 'is-static'); place(); return;
    }
    if (!root.classList.contains('is-drawn')) { root.classList.add('is-drawn'); place(); }
  }
  const start = () => { if (!raf && visible && !document.hidden && S) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(root);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  new ResizeObserver(() => { if (S) S.resize(); place(); }).observe(canvas);
  S.resize(); place();
  start();
}

/* ---------------- entrada en la página nueva ---------------- */
export function entry() {
  const veil = document.createElement('div');
  veil.className = 'inf-entry';
  veil.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  veil.appendChild(canvas);
  document.body.appendChild(veil);
  document.documentElement.classList.remove('has-entry');
  const end = () => veil.remove();
  if (REDUCED || !webgl()) { veil.classList.add('is-out'); setTimeout(end, 500); return; }
  let S;
  try { S = makeScene(canvas); } catch { end(); return; }
  S.resize();
  const DUR = 1400, t0 = performance.now();
  let last = t0;
  const step = (now) => {
    const k = Math.min((now - t0) / DUR, 1), e = easeOut(k), dt = Math.min(now - last, 50); last = now;
    S.face.scale.setScalar(6.5 - e * 5.5);
    S.face.position.z = (1 - e) * (S.camera.position.z - 0.6);
    S.tilt.rotation.x = TILT * e;
    S.setEnergy(3 - e * 2.6);
    S.update(now, dt, 0.012 * (1 - e) + 0.0003);
    S.renderer.render(S.scene, S.camera);
    if (k > 0.5) veil.classList.add('is-out');
    if (k < 1) requestAnimationFrame(step); else setTimeout(() => { S.renderer.dispose(); end(); }, 600);
  };
  requestAnimationFrame(step);
}

const hero = document.querySelector('[data-infinity]');
if (hero) mountHero(hero);
