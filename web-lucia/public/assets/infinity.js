/* El infinito 3D de la portada y la entrada animada de las páginas que abre.
   - Portada: [data-infinity] con un <canvas>, un SVG de reserva y un <nav> de enlaces.
     Al pasar el cursor por el infinito aparecen las partes de la web alrededor de él;
     al pinchar una, el infinito gira hacia la cámara y se abre la página.
   - Páginas abiertas desde él (?entrada=infinito): entry() hace el gesto inverso. */
import * as THREE from './vendor/three.module.min.js';

const CELESTE = 0x8fd3ff;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const A = 1.9;     // ancho del infinito
const DEPTH = 0.5; // separación en profundidad del cruce: lo que lo hace 3D

/* Lemniscata de Bernoulli con el cruce separado en z */
class Lemniscate extends THREE.Curve {
  getPoint(u, target = new THREE.Vector3()) {
    const t = u * Math.PI * 2, s = Math.sin(t), c = Math.cos(t), d = 1 + s * s;
    return target.set((A * c) / d, (A * s * c) / d, DEPTH * s);
  }
}
const curve = new Lemniscate();
const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);

function webgl() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return !!gl;
  } catch { return false; }
}

/* La escena compartida por la portada y la entrada */
function makeScene(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.set(0, 0, 7.2);

  const group = new THREE.Group();
  scene.add(group);
  const material = new THREE.MeshPhysicalMaterial({
    color: CELESTE, metalness: 0.15, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08,
    emissive: 0x1d6fa5, emissiveIntensity: 0.35, sheen: 0.6, sheenColor: new THREE.Color(0xd9f1ff),
  });
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 480, 0.17, 48, true), material);
  group.add(tube);
  // un tubo invisible más grueso: más fácil de "tocar" con el cursor
  const hit = new THREE.Mesh(new THREE.TubeGeometry(curve, 160, 0.5, 12, true), new THREE.MeshBasicMaterial({ visible: false }));
  group.add(hit);

  scene.add(new THREE.HemisphereLight(0xcfeeff, 0x02060c, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.PointLight(CELESTE, 30, 20); rim.position.set(-4, -2, 3); scene.add(rim);
  const back = new THREE.PointLight(0x4fb6ff, 18, 20); back.position.set(2, -3, -4); scene.add(back);

  let speed = 1;
  function tick() {}
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // la cámara se coloca para que el infinito llene su sitio: 62% del alto o 72% del ancho
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const needH = Math.max(1.5 / 0.62, (2 * A + 0.5) / (0.72 * camera.aspect));
    camera.position.z = needH / (2 * tan);
    camera.updateProjectionMatrix();
  }
  return { renderer, scene, camera, group, tube, hit, material, tick, resize, setSpeed: (s) => { speed = s; } };
}

/* ---------------- portada ---------------- */
function mountHero(root) {
  const canvas = root.querySelector('canvas');
  const items = [...root.querySelectorAll('[data-go]')];
  const live = webgl() && !REDUCED;
  root.classList.add(live ? 'is-live' : 'is-static');

  let S = null;
  if (live) {
    try { S = makeScene(canvas); } catch { root.classList.replace('is-live', 'is-static'); }
  }
  if (S) S.renderer.debug.onShaderError = () => { failed = true; };
  let failed = false;

  /* posición de cada enlace: un punto del infinito, empujado hacia fuera */
  const anchors = items.map((a) => Number(a.dataset.t));
  const v = new THREE.Vector3();
  // un punto del infinito en píxeles de la portada
  function screen(u, r) {
    curve.getPoint(u, v);
    if (S) {
      v.applyMatrix4(S.group.matrixWorld).project(S.camera);
      return [(v.x * 0.5 + 0.5) * r.width, (-v.y * 0.5 + 0.5) * r.height];
    }
    const k = Math.min(r.width * 0.78 / (A * 2), r.height / 2.2);
    return [r.width / 2 + v.x * k, r.height / 2 - v.y * k];
  }
  function place() {
    const r = root.getBoundingClientRect();
    // el contorno del infinito en pantalla: centro y extremos de arriba y abajo
    let top = Infinity, bottom = -Infinity, cx = 0, cy = 0;
    for (let i = 0; i < 48; i++) { const [x, y] = screen(i / 48, r); top = Math.min(top, y); bottom = Math.max(bottom, y); cx += x / 48; cy += y / 48; }
    const gap = 22;
    items.forEach((a, i) => {
      const [x, y] = screen(anchors[i], r);
      const out = a.dataset.out || 'auto', hw = a.offsetWidth / 2, hh = a.offsetHeight / 2;
      let px, py;
      if (out === 'up') { px = cx; py = top - gap - hh; }
      else if (out === 'down') { px = cx; py = bottom + gap + hh; }
      else {
        // hacia fuera del centro, lo bastante para no tapar el tubo
        const dx = x - cx, dy = y - cy, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
        const tube = 26;
        px = x + ux * (tube + gap + hw * Math.abs(ux));
        py = y + uy * (tube + gap + hh * Math.abs(uy));
      }
      px = Math.max(hw + 8, Math.min(r.width - hw - 8, px));
      py = Math.max(hh + 4, Math.min(r.height - hh - 4, py));
      a.style.setProperty('--x', `${Math.round(px)}px`);
      a.style.setProperty('--y', `${Math.round(py)}px`);
    });
  }

  /* abrir y cerrar el menú */
  let closeTimer = 0;
  const open = () => { clearTimeout(closeTimer); root.classList.add('is-open'); };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!root.matches(':focus-within')) root.classList.remove('is-open'); }, 650); };
  root.addEventListener('focusin', open);
  root.addEventListener('focusout', closeSoon);
  items.forEach((a) => { a.addEventListener('pointerenter', open); a.addEventListener('pointerleave', closeSoon); });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pointer = { x: 0, y: 0 }, over = false;
  function overInfinity(e) {
    const r = canvas.getBoundingClientRect();
    if (!S) { // sin 3D: toda la figura cuenta
      const fx = (e.clientX - r.left) / r.width - 0.5, fy = (e.clientY - r.top) / r.height - 0.5;
      return Math.abs(fx) < 0.42 && Math.abs(fy) < 0.3;
    }
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, S.camera);
    return ray.intersectObject(S.hit, false).length > 0;
  }
  canvas.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer = { x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 };
    const now = overInfinity(e);
    if (now !== over) { over = now; root.classList.toggle('is-hot', over); if (over) open(); else closeSoon(); }
  });
  canvas.addEventListener('pointerleave', () => { over = false; pointer = { x: 0, y: 0 }; root.classList.remove('is-hot'); closeSoon(); });
  // en el móvil no hay cursor: un toque abre o cierra
  canvas.addEventListener('click', (e) => {
    if (e.pointerType === 'mouse' && !overInfinity(e)) return;
    root.classList.contains('is-open') ? root.classList.remove('is-open') : open();
  });

  /* el gesto al pinchar una parte */
  let leaving = null; // {start, href, external}
  items.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return; // dejar abrir a mano
    e.preventDefault();
    if (leaving) return;
    const external = a.target === '_blank';
    const href = external ? `${a.getAttribute('href')}?entrada=infinito` : a.getAttribute('href');
    if (!S) return go(href, external);
    root.classList.add('is-leaving');
    leaving = { start: performance.now(), href, external, from: S.group.rotation.y };
  }));
  function go(href, external) {
    if (external) {
      const w = window.open(href, '_blank');
      if (w) { try { w.opener = null; } catch {} } else location.href = href; // si el navegador bloquea la pestaña
    } else {
      document.querySelector(href)?.scrollIntoView({ behavior: REDUCED ? 'auto' : 'smooth' });
    }
  }

  if (!S) { place(); addEventListener('resize', place); return; }

  /* bucle de dibujo: solo mientras la portada se ve */
  let visible = true, raf = 0, last = performance.now(), rotY = 0, rotX = 0.28;
  const LEAVE = 1150, BACK = 700;
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(now - last, 50); last = now;
    const g = S.group;
    if (leaving && !leaving.done) {
      const k = Math.min((now - leaving.start) / LEAVE, 1), e = ease(k);
      g.rotation.y = leaving.from + e * Math.PI * 2;         // da una vuelta completa
      g.rotation.x = rotX * (1 - e) + e * 1.2;                // se tumba hacia la cámara
      g.scale.setScalar(1 + e * 2.4);                         // y la atraviesa
      g.position.z = e * 3.2;
      S.material.emissiveIntensity = 0.35 + e * 2.2;
      S.setSpeed(1 + e * 14);
      root.style.setProperty('--flash', e.toFixed(3));
      if (k >= 1) {
        leaving.done = true;
        go(leaving.href, leaving.external);
        setTimeout(reset, 350); // tras el salto, el infinito vuelve a su sitio
      }
    } else if (!leaving) {
      rotY += dt * 0.00022;
      const ty = Math.sin(rotY) * 0.55 + pointer.x * 0.5, tx = rotX + pointer.y * 0.35;
      g.rotation.y += (ty - g.rotation.y) * 0.06;
      g.rotation.x += (tx - g.rotation.x) * 0.06;
      const hot = over ? 0.75 : 0.35;
      S.material.emissiveIntensity += (hot - S.material.emissiveIntensity) * 0.08;
      S.setSpeed(over ? 3 : 1);
    }
    S.renderer.render(S.scene, S.camera);
    if (failed) { // la GPU rechazó el shader: queda el infinito plano y los enlaces a la vista
      stop(); S.renderer.dispose(); S = null; root.classList.replace('is-live', 'is-static'); place(); return;
    }
    if (!root.classList.contains('is-drawn')) root.classList.add('is-drawn');
    place();
  }
  function reset() {
    const g = S.group, from = { s: g.scale.x, z: g.position.z, x: g.rotation.x };
    g.rotation.y %= Math.PI * 2;
    const t0 = performance.now();
    const step = (now) => {
      const k = Math.min((now - t0) / BACK, 1), e = easeOut(k);
      g.scale.setScalar(from.s + (1 - from.s) * e);
      g.position.z = from.z * (1 - e);
      g.rotation.x = from.x + (rotX - from.x) * e;
      root.style.setProperty('--flash', ((1 - e) * 0.6).toFixed(3));
      if (k < 1) requestAnimationFrame(step); else { leaving = null; rotY = Math.asin(Math.max(-1, Math.min(1, g.rotation.y / 0.55))) || 0; root.classList.remove('is-leaving', 'is-open'); root.style.setProperty('--flash', '0'); }
    };
    requestAnimationFrame(step);
  }
  const start = () => { if (!raf && visible && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(root);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  const ro = new ResizeObserver(() => { if (S) S.resize(); place(); });
  ro.observe(canvas);
  S.resize();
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
  const endNow = () => veil.remove();
  if (REDUCED || !webgl()) { veil.classList.add('is-out'); setTimeout(endNow, 400); return; }
  let S;
  try { S = makeScene(canvas); } catch { endNow(); return; }
  S.resize();
  const g = S.group, DUR = 1400, t0 = performance.now();
  const step = (now) => {
    const k = Math.min((now - t0) / DUR, 1), e = easeOut(k);
    g.rotation.y = (1 - e) * Math.PI * 1.5;     // sale de la cámara girando
    g.rotation.x = (1 - e) * 1.2 + e * 0.28;
    g.scale.setScalar(3.4 - e * 2.6);
    g.position.z = (1 - e) * 3.2;
    S.material.emissiveIntensity = 2.4 - e * 2;
    S.setSpeed(12 - e * 11);
    S.renderer.render(S.scene, S.camera);
    if (k > 0.55) veil.classList.add('is-out'); // el negro se abre y deja ver la página
    if (k < 1) requestAnimationFrame(step); else setTimeout(() => { S.renderer.dispose(); endNow(); }, 500);
  };
  requestAnimationFrame(step);
}

const hero = document.querySelector('[data-infinity]');
if (hero) mountHero(hero);
