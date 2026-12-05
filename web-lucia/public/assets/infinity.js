/* La figura de la portada: una cinta de Möbius holográfica (celosía de triángulos que brilla
   en azul celeste), estirada a lo ancho, que gira mirando al cursor.
   - Portada: [data-infinity] con un <canvas>, un SVG de reserva y un <nav> con las partes de la web.
     Al pasar el cursor por la figura aparecen las partes. Al pinchar una, la cinta se pone de frente
     y se carga la página nueva.
   - entry(): la página nueva aparece dentro del hueco de la cinta, y la cinta crece hasta pasar
     por la cámara.
   - exit(href): el gesto inverso. La página se encoge dentro del hueco, el hueco se cierra y se va a
     href. En la portada (?entrada=vuelta), la cinta vuelve de frente a su sitio. */
import * as THREE from './vendor/three.module.min.js';

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const R = 1.55;     // radio de la cinta
const W = 0.46;     // media anchura de la cinta
const SX = 1.45;    // estirada en el eje x
const TILT = -1.0;  // inclinación en reposo
const PORTAL = 0.9; // tamaño de la cinta de frente, cuando hace de puerta entre páginas
const HOLE = (R - W) * 0.94; // radio del hueco, un poco por dentro del borde
const C = { band: 0x8fd3ff, line: 0x9fdcff, edge: 0xdcf4ff, halo: 0x3aa8ff, node: 0xe6f7ff };

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeIn = (x) => x * x * x;
const clamp01 = (x) => Math.max(0, Math.min(1, x));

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
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  camera.position.set(0, 0, 8);

  const stretch = new THREE.Group(); // la estira a lo ancho de la pantalla, gire como gire
  const face = new THREE.Group();    // gira para mirar al cursor
  const tilt = new THREE.Group();    // la inclinación de la cinta
  const spin = new THREE.Group();    // la cinta da vueltas sobre sí misma
  scene.add(stretch); stretch.add(face); face.add(tilt); tilt.add(spin);
  stretch.scale.x = SX;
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
    lines.opacity = Math.min(1, (0.42 + energy * 0.35) * flicker);
    veil.opacity = 0.07 + energy * 0.07;
    haloMat.opacity = 0.14 + energy * 0.2;
    dots.opacity = Math.min(1, 0.6 + energy * 0.3);
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // la cámara se aleja lo justo: la cinta, ya estirada, ocupa el 72% del ancho (92% en un móvil)
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const fw = camera.aspect < 0.8 ? 0.92 : 0.72;
    const needH = Math.max(2.3 / 0.58, (2 * (R + W) * SX + 0.2) / (fw * camera.aspect));
    camera.position.z = needH / (2 * tan);
    camera.updateProjectionMatrix();
  }
  /* el hueco de la cinta de frente, en píxeles de pantalla, para el tamaño s */
  function hole(s) {
    const h = canvas.clientHeight || 1;
    const ppu = (h / 2) / (camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    return [HOLE * s * SX * ppu, HOLE * s * ppu];
  }
  return { renderer, scene, camera, face, tilt, spin, hit, update, resize, hole, setEnergy: (e) => { energy = e; }, getEnergy: () => energy };
}

/* la cinta de frente, al tamaño s */
function portalPose(S, s) {
  S.face.quaternion.identity(); S.tilt.rotation.x = 0; S.face.scale.setScalar(s); S.face.position.set(0, 0, 0);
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

  /* cada parte de la web cuelga de un punto fijo alrededor de la cinta */
  const anchors = items.map((a) => ((Number(a.dataset.i) + 0.5) / items.length) * Math.PI * 2 + Math.PI / 2);
  function place() {
    const r = root.getBoundingClientRect(), narrow = r.width < 640;
    const kx = Math.min(r.width * (narrow ? 0.4 : 0.44), 720), ky = Math.min(r.height * (narrow ? 0.26 : 0.34), 300);
    items.forEach((a, i) => {
      const hw = a.offsetWidth / 2, hh = a.offsetHeight / 2;
      let px = r.width / 2 + Math.cos(anchors[i]) * kx, py = r.height / 2 - Math.sin(anchors[i]) * ky;
      px = Math.max(hw + 8, Math.min(r.width - hw - 8, px));
      py = Math.max(hh + 8, Math.min(r.height - hh - 8, py));
      a.style.setProperty('--x', `${Math.round(px)}px`);
      a.style.setProperty('--y', `${Math.round(py)}px`);
    });
  }

  let leaving = null, arriving = null;

  /* abrir y cerrar las partes */
  let closeTimer = 0;
  const open = () => { if (arriving || leaving) return; clearTimeout(closeTimer); root.classList.add('is-open'); };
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

  /* pinchar una parte: la cinta se pone de frente, plana, y se carga la página nueva, que se abre
     dentro de su hueco (entry) */
  items.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    if (leaving) return;
    const href = `${a.getAttribute('href')}?entrada=infinito`;
    if (!S) { location.href = href; return; }
    arriving = null;
    root.classList.add('is-leaving'); root.classList.remove('is-open', 'is-arriving');
    leaving = { start: performance.now(), href, q: S.face.quaternion.clone(), tilt: S.tilt.rotation.x, s: S.face.scale.x };
  }));

  if (!S) { place(); addEventListener('resize', place); return; }

  /* volver a la portada: la cinta llega de frente y vuelve a su sitio */
  function arrive() {
    leaving = null; arriving = { start: performance.now() };
    root.classList.remove('is-leaving', 'is-open', 'is-hot'); root.classList.add('is-arriving');
    portalPose(S, PORTAL);
  }
  if (document.documentElement.classList.contains('has-return')) arrive();
  document.documentElement.classList.remove('has-return');
  addEventListener('pageshow', (e) => { if (e.persisted && S) arrive(); }); // con el botón atrás del navegador

  const look = new THREE.Object3D(), target = new THREE.Vector3(), id = new THREE.Quaternion();
  let raf = 0, last = performance.now(), visible = true;
  const LEAVE = 950, ARRIVE = 1300;
  function aim(now) {
    if (pointer) target.set(pointer.x * 4.2, pointer.y * 3.2, 6);
    else target.set(Math.sin(now * 0.0004) * 1.2, Math.cos(now * 0.00033) * 0.6, 6);
    look.position.copy(S.face.position); look.lookAt(target);
    return look.quaternion;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50); last = now;
    if (leaving) {
      const k = clamp01((now - leaving.start) / LEAVE), e = ease(k);
      S.face.quaternion.slerpQuaternions(leaving.q, id, e);
      S.tilt.rotation.x = leaving.tilt * (1 - e);
      S.face.scale.setScalar(leaving.s + (PORTAL - leaving.s) * e);
      S.setEnergy(1 + e * 1.5);
      S.update(now, dt, 0.0006 + e * 0.006);
      if (k >= 1 && !leaving.done) { leaving.done = true; location.href = leaving.href; }
    } else if (arriving) {
      const k = clamp01((now - arriving.start) / ARRIVE), e = ease(k);
      S.face.quaternion.slerpQuaternions(id, aim(now), e);
      S.tilt.rotation.x = TILT * e;
      S.face.scale.setScalar(PORTAL + (1 - PORTAL) * e);
      S.setEnergy(2.5 * (1 - e));
      S.update(now, dt, 0.006 * (1 - e) + 0.00018);
      if (k >= 1) { arriving = null; root.classList.remove('is-arriving'); }
    } else {
      S.face.quaternion.slerp(aim(now), 0.07);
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

/* ---------------- el velo de las transiciones entre páginas ---------------- */
function makeVeil() {
  const veil = document.createElement('div');
  veil.className = 'inf-entry';
  veil.setAttribute('aria-hidden', 'true');
  const canvas = document.createElement('canvas');
  veil.appendChild(canvas);
  document.body.appendChild(veil);
  return { veil, canvas };
}
function setHole(veil, rx, ry) {
  veil.style.setProperty('--rx', `${Math.max(0.01, rx).toFixed(1)}px`);
  veil.style.setProperty('--ry', `${Math.max(0.01, ry).toFixed(1)}px`);
}

/* entrada: la página aparece dentro del hueco de la cinta, que crece hasta pasar por la cámara */
export function entry() {
  const html = document.documentElement;
  const { veil, canvas } = makeVeil();
  html.classList.remove('has-entry');
  const end = () => { veil.remove(); html.classList.remove('pg-enter'); };
  if (REDUCED || !webgl()) { veil.classList.add('is-out'); setTimeout(end, 500); return; }
  let S;
  try { S = makeScene(canvas); } catch { end(); return; }
  S.resize();
  html.classList.add('pg-enter');
  portalPose(S, PORTAL);
  setHole(veil, ...S.hole(PORTAL));
  const DUR = 1500, HOLD = 0.16, t0 = performance.now();
  let last = t0;
  const step = (now) => {
    const k = clamp01((now - t0) / DUR), dt = Math.min(now - last, 50); last = now;
    const g = easeIn(clamp01((k - HOLD) / (1 - HOLD)));       // la cinta crece cada vez más deprisa
    const s = PORTAL * (1 + g * 16);
    S.face.scale.setScalar(s);
    S.setEnergy(2.5 - g * 1.5);
    S.update(now, dt, 0.006 * (1 - g) + 0.0004);
    S.renderer.render(S.scene, S.camera);
    setHole(veil, ...S.hole(s));
    canvas.style.opacity = String(1 - clamp01((k - 0.75) / 0.25));
    if (k < 1) requestAnimationFrame(step); else { S.renderer.dispose(); end(); }
  };
  requestAnimationFrame(step);
}

/* salida: la página se encoge dentro del hueco de la cinta, el hueco se cierra y se va a href */
let exiting = false;
export function exit(href) {
  if (exiting) return;
  const go = () => { location.href = href; };
  if (REDUCED || !webgl()) { go(); return; }
  exiting = true;
  const html = document.documentElement;
  const { veil, canvas } = makeVeil();
  let S;
  try { S = makeScene(canvas); } catch { veil.remove(); exiting = false; go(); return; }
  S.resize();
  portalPose(S, PORTAL * 17);
  setHole(veil, ...S.hole(PORTAL * 17));
  html.classList.add('pg-leave');
  const DUR = 1250, CLOSE = 0.8, t0 = performance.now();
  let last = t0;
  const step = (now) => {
    const k = clamp01((now - t0) / DUR), dt = Math.min(now - last, 50); last = now;
    const g = easeOut(clamp01(k / CLOSE));                      // la cinta llega desde detrás de la cámara
    const s = PORTAL * (1 + (1 - g) * 16);
    const shut = ease(clamp01((k - CLOSE) / (1 - CLOSE)));      // y el hueco se cierra
    S.face.scale.setScalar(s);
    S.setEnergy(1 + g * 1.5);
    S.update(now, dt, 0.0004 + g * 0.006);
    S.renderer.render(S.scene, S.camera);
    const [rx, ry] = S.hole(s);
    setHole(veil, rx * (1 - shut), ry * (1 - shut));
    canvas.style.opacity = String(clamp01(k * 4));
    if (k < 1) requestAnimationFrame(step); else go();
  };
  requestAnimationFrame(step);
  // al volver aquí con el botón atrás del navegador, la página está como estaba
  addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    exiting = false; html.classList.remove('pg-leave'); veil.remove(); S.renderer.dispose();
  }, { once: true });
}

const hero = document.querySelector('[data-infinity]');
if (hero) mountHero(hero);
