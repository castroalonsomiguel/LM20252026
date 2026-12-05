/* La figura de la portada: un ∞ de Möbius holográfico (celosía de triángulos que brilla en azul
   celeste). Nunca está quieta: la celosía corre sin fin a lo largo de la cinta, la figura se mece
   despacio y mira al cursor. La forma y el reloj de los pasos entre páginas viven en
   assets/head.js (window.LCPortal), compartidos con el SVG que hace el paso.
   - Al pasar el cursor por la figura aparecen las partes de la web (y la celosía corre más).
   - Al pinchar una, la figura da una vuelta mientras se acerca a la pantalla; ya de frente, el SVG
     del paso la releva sin cortes, llega a su punto más cerca y se carga la página nueva.
   - Al volver (paso out), el SVG trae la cinta de frente y este 3D la releva: se aleja dando la
     vuelta al revés hasta su sitio.
   El acercamiento es un zoom de la cámara, el mismo que hace el SVG: los relevos casan al píxel. */
import * as THREE from './vendor/three.module.min.js';

const LC = window.LCPortal;
const B = LC.band;
const REDUCED = LC.reduced;
const TILT = -0.42;   // en reposo se ve un poco desde arriba
const TURN = LC.TURN;           // la vuelta al salir (el reloj es el de head.js)
const SPIN = Math.PI * 2;       // una vuelta entera
const BACK = 1150;              // la vuelta al revés al volver a la portada
const FLOW = 1 / 140;           // la celosía corre un paso cada 140 ms
const PERIOD = 6;               // y se repite cada 6 pasos
const C = { band: 0x8fd3ff, line: 0x9fdcff, edge: 0xdcf4ff, halo: 0x3aa8ff, node: 0xe6f7ff };

const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const clamp01 = (x) => Math.max(0, Math.min(1, x));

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
  const camera = new THREE.PerspectiveCamera(B.FOV, 1, 0.05, 200);

  const root = new THREE.Group();
  const face = new THREE.Group();  // gira: mira al cursor, se mece y da la vuelta en los pasos
  const tilt = new THREE.Group();  // la inclinación en reposo
  scene.add(root); root.add(face); face.add(tilt);
  tilt.rotation.x = TILT;

  const g = B.build();
  const glow = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const add = (o) => { tilt.add(o); return o; };

  // 1. la superficie: un velo azul casi transparente
  const surf = new THREE.BufferGeometry();
  surf.setAttribute('position', new THREE.Float32BufferAttribute(g.surf, 3)); surf.setIndex(g.surfIndex);
  const veil = glow(C.band, 0.08);
  add(new THREE.Mesh(surf, veil));

  // 2. la celosía de triángulos
  const segArr = new Float32Array(g.seg), nodeArr = new Float32Array(g.nodes);
  const lat = new THREE.BufferGeometry(); lat.setAttribute('position', new THREE.BufferAttribute(segArr, 3));
  const lines = new THREE.LineBasicMaterial({ color: C.line, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.LineSegments(lat, lines));

  // 3. los nudos
  const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(nodeArr, 3));
  const dots = new THREE.PointsMaterial({ color: C.node, size: 0.032, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.Points(ng, dots));

  // 4. el borde (una sola curva que da dos vueltas), con su halo
  const edge = new THREE.CatmullRomCurve3(g.edge.map((p) => new THREE.Vector3(p[0], p[1], p[2])), true);
  const edgeMat = glow(C.edge, 0.95), haloMat = glow(C.halo, 0.16);
  add(new THREE.Mesh(new THREE.TubeGeometry(edge, 900, 0.009, 6, true), edgeMat));
  add(new THREE.Mesh(new THREE.TubeGeometry(edge, 450, 0.04, 8, true), haloMat));

  // 5. luces que recorren el borde
  const NP = 16, pp = new Float32Array(NP * 3), pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const pulseMat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.1, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  add(new THREE.Points(pg, pulseMat));
  const tmp = new THREE.Vector3();

  // 6. una cinta invisible más ancha para "tocarla" con el cursor
  const hitGeo = new THREE.BufferGeometry();
  hitGeo.setAttribute('position', new THREE.Float32BufferAttribute(g.hit, 3)); hitGeo.setIndex(g.hitIndex);
  const hit = new THREE.Mesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
  tilt.add(hit);

  let energy = 0, pulses = 1;
  function update(time) {
    for (let k = 0; k < NP; k++) {
      edge.getPointAt(((k / NP) + time * 0.000035 * (1 + energy * 2)) % 1, tmp);
      pp[k * 3] = tmp.x; pp[k * 3 + 1] = tmp.y; pp[k * 3 + 2] = tmp.z;
    }
    pg.attributes.position.needsUpdate = true;
    const flicker = 1 + Math.sin(time * 0.004) * 0.04;
    lines.opacity = Math.min(1, (0.45 + energy * 0.3) * flicker);
    veil.opacity = 0.07 + energy * 0.05;
    haloMat.opacity = 0.14 + energy * 0.16;
    dots.opacity = Math.min(1, 0.6 + energy * 0.25);
    pulseMat.opacity = 0.9 * pulses;
  }
  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.position.set(0, 0, B.fit(w, h).D);
    camera.updateProjectionMatrix();
  }
  /* acercarse s veces: un zoom de la cámara hacia el centro, igual que la escala del SVG del paso */
  function zoom(s, r = 0) {
    camera.rotation.z = (r * Math.PI) / 180;   // el giro en el plano del SVG del paso
    if (camera.zoom === s) return;
    camera.zoom = s; camera.updateProjectionMatrix();
    dots.size = 0.032 * s; pulseMat.size = 0.1 * s;
  }
  /* correr la celosía d pasos a lo largo de la cinta */
  let flowAt = 0;
  function flow(d) {
    if (d === flowAt) return;
    flowAt = d; B.lattice(d, segArr, nodeArr);
    lat.attributes.position.needsUpdate = true; ng.attributes.position.needsUpdate = true;
  }
  return {
    renderer, scene, camera, face, tilt, hit, update, resize, zoom, flow,
    setEnergy: (e) => { energy = e; }, getEnergy: () => energy, setPulses: (p) => { pulses = p; },
  };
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

  /* cada parte de la web cuelga de un punto fijo alrededor de la figura */
  const anchors = items.map((a) => ((Number(a.dataset.i) + 0.5) / items.length) * Math.PI * 2 + Math.PI / 2);
  function place() {
    const r = root.getBoundingClientRect(), narrow = r.width < 640;
    const kx = Math.min(r.width * (narrow ? 0.4 : 0.44), 720), ky = Math.min(r.height * (narrow ? 0.24 : 0.34), 300);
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

  /* abrir y cerrar las partes; al abrirlas, pedir ya sus páginas */
  let closeTimer = 0;
  const open = () => {
    if (arriving || leaving) return;
    clearTimeout(closeTimer); root.classList.add('is-open');
    items.forEach((a) => LC.prefetch(a.getAttribute('href')));
  };
  const closeSoon = () => { clearTimeout(closeTimer); closeTimer = setTimeout(() => { if (!root.matches(':focus-within')) root.classList.remove('is-open'); }, 1600); };
  root.addEventListener('focusin', open);
  root.addEventListener('focusout', closeSoon);
  items.forEach((a) => { a.addEventListener('pointerenter', open); a.addEventListener('pointerleave', closeSoon); });

  /* el cursor: la figura lo mira siempre; encima de ella se encienden las partes */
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

  /* pinchar una parte: la figura da una vuelta mientras se acerca a la pantalla */
  let flow = 0, flowV = FLOW;
  items.forEach((a) => a.addEventListener('click', (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;
    e.preventDefault();
    if (leaving) return;
    const href = a.getAttribute('href');
    root.classList.add('is-leaving'); root.classList.remove('is-open', 'is-arriving');
    if (!S) { LC.go(href, 'in'); return; }
    arriving = null;
    leaving = {
      t0: LC.now(), href, q: S.face.quaternion.clone(), tilt: S.tilt.rotation.x,
      // la celosía frena hasta un punto en que su dibujo es el del SVG que la releva
      f0: flow, v0: flowV, f1: PERIOD * Math.ceil((flow + flowV * TURN * 0.5) / PERIOD),
      tl: LC.timeline('in'), handed: false,
    };
  }));

  if (!S) { place(); addEventListener('resize', place); return; }

  /* volver a la portada: el SVG del paso trae la cinta de frente; aquí se aleja dando la vuelta */
  const inc = LC.incoming;
  if (inc && inc.kind === 'out') {
    arriving = { t0: inc.t0, tl: LC.timeline('out'), handoff: 0 };
    root.classList.add('is-arriving');
    canvas.style.opacity = '0';
  }
  addEventListener('pageshow', (e) => {   // con el botón atrás del navegador
    if (!e.persisted || !S) return;
    leaving = null;
    root.classList.remove('is-leaving', 'is-open', 'is-hot'); root.classList.add('is-arriving');
    canvas.style.transition = 'none'; canvas.style.opacity = '1';
    S.face.quaternion.identity(); S.tilt.rotation.x = 0; S.zoom(1); flow = 0; S.flow(0);
    arriving = { t0: LC.now() - 5000, tl: () => ({ s: 1 }), handoff: performance.now() };
  });

  const look = new THREE.Object3D(), target = new THREE.Vector3(), id = new THREE.Quaternion();
  const Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), spin = new THREE.Quaternion();
  let raf = 0, visible = true, last = 0;
  /* hacia dónde mira en reposo: al cursor (o a un punto que pasea si no hay cursor), meciéndose */
  function rest(now) {
    if (pointer) target.set(pointer.x * 4.2, pointer.y * 3.2, 6);
    else target.set(Math.sin(now * 0.0004) * 1.2, Math.cos(now * 0.00033) * 0.6, 6);
    look.position.set(0, 0, 0); look.lookAt(target);
    qa.setFromAxisAngle(Y, Math.sin(now * 0.00047) * 0.2);
    qb.setFromAxisAngle(X, Math.sin(now * 0.00063 + 1.3) * 0.08);
    return look.quaternion.multiply(qa).multiply(qb);
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    const T = performance.timeOrigin + now, dt = last ? Math.min(50, now - last) : 16;
    last = now;
    if (leaving) {
      if (leaving.handed) return;   // el SVG del paso ya lleva la cinta
      const t = T - leaving.t0, x = clamp01(t / TURN), e = ease(x);
      spin.setFromAxisAngle(Y, SPIN * e);
      S.face.quaternion.slerpQuaternions(leaving.q, id, e).premultiply(spin);
      S.tilt.rotation.x = leaving.tilt * (1 - e);
      const st = leaving.tl(t); S.zoom(st.s, st.r);
      // la celosía sigue corriendo y frena justo al acabar la vuelta (curva de Hermite)
      const x2 = x * x, x3 = x2 * x;
      flow = (2 * x3 - 3 * x2 + 1) * leaving.f0 + (x3 - 2 * x2 + x) * TURN * leaving.v0 + (3 * x2 - 2 * x3) * leaving.f1;
      S.flow(x >= 1 ? 0 : flow);
      S.setEnergy(1 + 0.5 * e); S.setPulses(1 - e);
      if (t >= TURN - 16) {   // de frente: el SVG del paso toma el relevo en el mismo punto
        leaving.handed = true;
        LC.go(leaving.href, 'in', leaving.t0);
        canvas.style.transition = 'none'; canvas.style.opacity = '0';
      }
    } else if (arriving) {
      const t = T - arriving.t0;
      if (!arriving.handoff && t >= LC.PEAK.out + 100) {   // el SVG empieza a alejarla: el 3D la sigue
        arriving.handoff = now;
        LC.release(0);
        canvas.style.transition = 'none'; canvas.style.opacity = '1';
      }
      const k = arriving.handoff ? ease(clamp01((now - arriving.handoff) / BACK)) : 0;
      spin.setFromAxisAngle(Y, -SPIN * k);
      S.face.quaternion.slerpQuaternions(id, rest(now), k).premultiply(spin);
      S.tilt.rotation.x = TILT * k;
      const st = arriving.tl(t); S.zoom(st.s, st.r || 0);
      flowV = FLOW * k; flow = (flow + flowV * dt) % PERIOD; S.flow(flow);
      S.setEnergy(1.5 * (1 - k)); S.setPulses(k);
      if (k >= 1) { arriving = null; root.classList.remove('is-arriving'); }
    } else {
      S.face.quaternion.slerp(rest(now), 0.07);
      S.setEnergy(S.getEnergy() + ((over ? 1 : 0) - S.getEnergy()) * 0.08);
      flowV += (FLOW * (1 + 1.2 * S.getEnergy()) - flowV) * 0.1;
      flow = (flow + flowV * dt) % PERIOD; S.flow(flow);
    }
    S.update(now);
    S.renderer.render(S.scene, S.camera);
    if (failed) {
      cancelAnimationFrame(raf); raf = 0; S.renderer.dispose(); S = null;
      canvas.style.opacity = ''; LC.release(200);
      root.classList.replace('is-live', 'is-static'); root.classList.remove('is-arriving'); place(); return;
    }
    if (!root.classList.contains('is-drawn')) { root.classList.add('is-drawn'); place(); }
  }
  const start = () => { if (!raf && visible && !document.hidden && S) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; visible ? start() : stop(); }).observe(root);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  new ResizeObserver(() => { if (S) S.resize(); place(); }).observe(canvas);
  S.resize(); place();
  start();
}

const hero = document.querySelector('[data-infinity]');
if (hero) mountHero(hero);
