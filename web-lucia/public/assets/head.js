/* Marcas de arranque del kit de diseño (antes en línea; la CSP solo permite scripts propios). */
document.documentElement.classList.add('m-enter');
setTimeout(function () { document.documentElement.classList.add('m-enter-done'); }, 700);
document.documentElement.classList.add('mo-js');
setTimeout(function () { document.documentElement.classList.add('mo-safe'); }, 2500);

/* El paso entre páginas por la cinta de la portada (un ∞ de Möbius).
   La cinta da una vuelta y se acerca a la pantalla; en su punto más cerca cambia la página, y
   se aleja ya con la página nueva detrás. Las dos páginas comparten un reloj: la que se va
   guarda la hora de salida, y la que llega dibuja la cinta desde su primer fotograma en el punto
   exacto del movimiento. El punto más cerca es un reposo natural: si la página nueva tarda, la
   cinta espera ahí y nada parece pararse. La cinta del paso es un SVG que mueve el compositor del
   navegador, de modo que no espera a que arranque el 3D.
   - in:    de la portada a una página. El 3D de la portada da la vuelta; el SVG sigue el acercamiento.
   - out:   de una página a la portada. La cinta llega desde lejos; en la portada se aleja y el 3D
            la releva para dar la vuelta hasta su sitio.
   - outin: de una página a otra (Volver en las páginas «Saber más»): llega desde lejos y se aleja.
   Este script no es un módulo y va en el <head> para que todo esté listo antes de pintar. */
(function () {
  'use strict';
  var html = document.documentElement, PI = Math.PI;
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var smooth = function (a, b, x) { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  var easeOut = function (x) { return 1 - Math.pow(1 - x, 3); };
  var easeInOut = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var sine = function (x) { return (1 - Math.cos(PI * x)) / 2; };   // da la vuelta sin quedarse quieta
  var now = function () { return performance.timeOrigin + performance.now(); };

  /* ---------------- la cinta ---------------- */
  var A = 2.15;     // media anchura del ∞
  var K = 0.85;     // su alto respecto a la lemniscata
  var W = 0.3;      // media anchura de la cinta
  var LIFT = 0.28;  // en el cruce, una rama pasa por delante de la otra
  var FOV = 35, TAN = Math.tan(FOV * PI / 360);

  /* la línea central: una lemniscata (∞) en el plano de la pantalla */
  function center(t) {
    var s = Math.sin(t), c = Math.cos(t), d = 1 + s * s;
    return [A * c / d, A * K * s * c / d, -LIFT * s];
  }
  /* un punto de la cinta: t recorre el ∞ (0..2π) y v cruza la anchura (-W..W). La cinta da
     media vuelta en cada recorrido (Möbius): plana y de frente en el cruce de delante, de canto
     en el de detrás. */
  function point(t, v) {
    var p = center(t), q = center(t + 1e-4);
    var tx = q[0] - p[0], ty = q[1] - p[1], tz = q[2] - p[2], l = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
    tx /= l; ty /= l; tz /= l;
    var nl = Math.sqrt(tx * tx + ty * ty) || 1, n1x = -ty / nl, n1y = tx / nl;          // normal en el plano
    var n2x = -tz * n1y, n2y = tz * n1x, n2z = tx * n1y - ty * n1x;                      // la otra normal
    var th = PI / 2 + (t - 1.5 * PI) / 2, s = Math.sin(th), c = Math.cos(th);
    return [p[0] + v * (s * n1x + c * n2x), p[1] + v * (s * n1y + c * n2y), p[2] + v * c * n2z];
  }
  /* recorrido por longitud de arco, para que la celosía sea regular */
  var NS = 2048, cum = new Float64Array(NS + 1);
  (function () {
    var a = center(0);
    for (var i = 1; i <= NS; i++) {
      var b = center(i / NS * 2 * PI);
      cum[i] = cum[i - 1] + Math.sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]) + (b[2] - a[2]) * (b[2] - a[2]));
      a = b;
    }
  })();
  function tAt(f) {
    var k = Math.floor(f), target = (f - k) * cum[NS], lo = 0, hi = NS;
    while (hi - lo > 1) { var m = (lo + hi) >> 1; if (cum[m] < target) lo = m; else hi = m; }
    var span = cum[hi] - cum[lo] || 1;
    return ((lo + (target - cum[lo]) / span) / NS + k) * 2 * PI;
  }

  /* la celosía, corrida delta pasos a lo largo de la cinta. LU es impar y múltiplo de 3: así el
     dibujo empalma sin costura al dar la vuelta de Möbius y se repite cada 6 pasos, y la portada
     puede hacerlo correr sin fin. */
  var LU = 171;
  function lattice(delta, seg, nodes) {
    var R = [], i, j, k = 0, n = 0, a, b, t;
    for (i = 0; i <= LU; i++) { t = tAt((i + delta) / LU); R.push([point(t, -W), point(t, 0), point(t, W)]); }
    var put = function (p) { seg[k++] = p[0]; seg[k++] = p[1]; seg[k++] = p[2]; };
    for (i = 0; i < LU; i++) {
      a = R[i]; b = R[i + 1];
      for (j = 0; j < 3; j++) { put(a[j]); put(b[j]); }
      for (j = 0; j < 2; j++) { put(i % 2 ? a[j] : a[j + 1]); put(i % 2 ? b[j + 1] : b[j]); }   // triángulos
      if (i % 3 === 0) { put(a[0]); put(a[2]); }
      for (j = 0; j < 3; j++) { nodes[n++] = a[j][0]; nodes[n++] = a[j][1]; nodes[n++] = a[j][2]; }
    }
  }

  var geo = null;
  function build() {
    if (geo) return geo;
    var i, j, p, a, b, seg = [], nodes = [], quads = [];
    lattice(0, seg, nodes);
    for (i = 0; i < LU; i++) {
      var t0 = tAt(i / LU), t1 = tAt((i + 1) / LU);
      quads.push([point(t0, -W), point(t1, -W), point(t1, W), point(t0, W)]);
    }
    var NU = 336, NV = 6, surf = [], surfIndex = [], ext = [0, 0];
    for (i = 0; i <= NU; i++) for (j = 0; j <= NV; j++) {
      p = point(tAt(i / NU), -W + 2 * W * j / NV); surf.push(p[0], p[1], p[2]);
      ext[0] = Math.max(ext[0], Math.abs(p[0])); ext[1] = Math.max(ext[1], Math.abs(p[1]));
    }
    for (i = 0; i < NU; i++) for (j = 0; j < NV; j++) {
      a = i * (NV + 1) + j; b = a + NV + 1; surfIndex.push(a, b, a + 1, b, b + 1, a + 1);
    }
    var LE = 480, edge = [];   // el borde: una sola curva que da dos vueltas
    for (i = 0; i < 2 * LE; i++) edge.push(point(tAt(i / LE), W));
    var NH = 168, hit = [], hitIndex = [];
    for (i = 0; i <= NH; i++) for (j = 0; j < 2; j++) { p = point(tAt(i / NH), j ? W * 1.9 : -W * 1.9); hit.push(p[0], p[1], p[2]); }
    for (i = 0; i < NH; i++) { a = i * 2; hitIndex.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
    geo = { seg: seg, nodes: nodes, quads: quads, surf: surf, surfIndex: surfIndex, edge: edge, hit: hit, hitIndex: hitIndex, ext: ext };
    return geo;
  }

  /* la cámara: la misma para el 3D de la portada y para el SVG del paso */
  function fit(w, h) {
    var g = build(), asp = w / h, fw = asp < 0.8 ? 0.92 : 0.74;
    var needH = Math.max(2 * g.ext[1] / 0.56, (2 * g.ext[0] + 0.2) / (fw * asp));
    return { D: needH / (2 * TAN), f: (h / 2) / TAN, w: w, h: h };
  }
  function project(F, p) { var k = F.f / (F.D - p[2]); return [F.w / 2 + p[0] * k, F.h / 2 - p[1] * k]; }

  /* ---------------- el reloj del paso ---------------- */
  var TURN = 760;                                    // la vuelta de la cinta en la portada
  var PEAK = { in: 1060, out: 950, outin: 950 };     // el punto más cerca de la pantalla
  var RECEDE = 1000, SETTLE = 1150;                  // alejarse sobre la página nueva / volver a su sitio
  var S_FAR = 0.12, LF = Math.log(S_FAR), PAGE = 0.95;
  /* cuánto se acerca: en una pantalla alta (el móvil) un poco más, para que llene más alto */
  function near() { return 3 * Math.min(1.7, Math.max(1, (innerHeight / innerWidth) / 0.625)); }
  var ROLL = 10;   // grados que la cinta gira despacio, sin parar, durante todo el paso
  var PHASES = {
    in: [['grow', PEAK.in], ['recede', RECEDE]],
    out: [['come', PEAK.out], ['settle', SETTLE]],
    outin: [['come', PEAK.outin], ['recede', RECEDE]]
  };
  /* cuándo se pide la página nueva: en la portada, al acabar la vuelta (el SVG no sabe girar); en
     las demás, un poco antes del punto más cerca */
  var NAV = { in: TURN, out: PEAK.out - 260, outin: PEAK.outin - 260 };
  /* si la página nueva tarda, la que se va espera en el punto más cerca y la nueva sigue desde ahí */
  var HOLD = PEAK;
  function total(kind) { var s = 0; PHASES[kind].forEach(function (p) { s += p[1]; }); return s; }
  /* el estado del paso a los t ms: tamaño de la cinta (1 en reposo), su giro en el plano (grados;
     0 en la portada), su opacidad, el negro sobre la página y la escala de la página */
  function stateAt(kind, t) {
    var ph = PHASES[kind], i = 0, u = clamp01(t / total(kind)), LN = Math.log(near());
    var r = ROLL * (kind === 'in' ? u : kind === 'out' ? u - 1 : u - 0.5);
    while (i < ph.length - 1 && t >= ph[i][1]) { t -= ph[i][1]; i++; }
    var x = clamp01(t / ph[i][1]), e = sine(x);
    switch (ph[i][0]) {
      case 'grow': return { s: Math.exp(LN * e), r: r, fig: 1, dim: 1, page: PAGE };
      case 'come': return {
        s: Math.exp(LF + (LN - LF) * e), r: r, fig: smooth(0, 0.3, x), dim: smooth(0.15, 0.8, x),
        page: 1 - (1 - PAGE) * easeInOut(smooth(0, 0.85, x)) };
      case 'recede': return {
        s: Math.exp(LN + (LF - LN) * e), r: r, fig: 1 - smooth(0.45, 0.95, x), dim: 1 - smooth(0, 0.6, x),
        page: PAGE + (1 - PAGE) * easeOut(x) };
      default: return { s: Math.exp(LN * (1 - e)), r: r, fig: 1, dim: 1, page: 1 };   // settle
    }
  }
  function timeline(kind) { return function (t) { return stateAt(kind, t); }; }
  /* el tamaño de la cinta cuando el 3D de la portada da o toma el relevo: ahí las rayas de la
     celosía del SVG miden lo mismo que las del 3D */
  function handScale(kind) { return kind === 'in' ? stateAt('in', TURN).s : near(); }

  /* ---------------- el SVG del paso ---------------- */
  var cur = null;
  function r1(n) { return Math.round(n * 10) / 10; }
  function play(kind, t0, opts) {
    stop();
    opts = opts || {};
    var w = innerWidth, h = innerHeight, F = fit(w, h), g = build();
    var pr = function (p) { return project(F, p); }, pt = function (q) { return r1(q[0]) + ' ' + r1(q[1]); };
    var i, a, b, ppu = F.f / F.D;
    var lat = '';
    for (i = 0; i < g.seg.length; i += 6) {
      a = pr([g.seg[i], g.seg[i + 1], g.seg[i + 2]]); b = pr([g.seg[i + 3], g.seg[i + 4], g.seg[i + 5]]);
      lat += 'M' + pt(a) + 'L' + pt(b);
    }
    var band = '';
    g.quads.forEach(function (q) { band += 'M' + q.map(function (p) { return pt(pr(p)); }).join('L') + 'Z'; });
    var edge = 'M' + g.edge.map(function (p) { return pt(pr(p)); }).join('L') + 'Z';
    var nodes = '', nr = r1(Math.max(0.6, 0.006 * ppu));
    for (i = 0; i < g.nodes.length; i += 3) {
      a = pr([g.nodes[i], g.nodes[i + 1], g.nodes[i + 2]]);
      nodes += 'M' + r1(a[0] - nr) + ' ' + r1(a[1]) + 'a' + nr + ' ' + nr + ' 0 1 0 ' + 2 * nr + ' 0a' + nr + ' ' + nr + ' 0 1 0 ' + -2 * nr + ' 0';
    }
    var lw = Math.round(1000 / handScale(kind)) / 1000;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="display:block">';
    var layer = 'position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px;';
    var root = document.createElement('div');
    root.id = 'lc-portal';
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;z-index:2147483000;pointer-events:none;overflow:hidden';
    root.innerHTML =
      '<div style="' + layer + 'background:#000"></div>' +
      '<div style="' + layer + 'transform-origin:50% 50%">' + svg +
        '<path fill="#8fd3ff" fill-opacity=".12" d="' + band + '"/>' +
        '<path fill="none" stroke="#3aa8ff" stroke-opacity=".72" stroke-width="' + r1(0.08 * ppu) + '" stroke-linejoin="round" d="' + edge + '"/>' +
        '<path fill="none" stroke="#9fdcff" stroke-opacity=".95" stroke-width="' + lw + '" d="' + lat + '"/>' +
        '<path fill="#e6f7ff" fill-opacity=".85" d="' + nodes + '"/>' +
        '<path fill="none" stroke="#dcf4ff" stroke-width="' + r1(Math.max(1, 0.018 * ppu)) + '" stroke-linejoin="round" d="' + edge + '"/>' +
      '</svg></div>';
    html.appendChild(root);   // fuera del <body>, que se escala durante el paso

    var dur = total(kind), n = Math.max(2, Math.ceil(dur / 20)), kf = { fig: [], dim: [], page: [] };
    for (i = 0; i <= n; i++) {
      var st = stateAt(kind, dur * i / n), off = i / n;
      kf.fig.push({ offset: off, transform: 'rotate(' + st.r.toFixed(3) + 'deg) scale(' + st.s.toFixed(4) + ')', opacity: st.fig.toFixed(3) });
      kf.dim.push({ offset: off, opacity: st.dim.toFixed(3) });
      kf.page.push({ offset: off, transform: 'scale(' + st.page.toFixed(4) + ')' });
    }
    var start = t0 - performance.timeOrigin, anims = [];
    var run = function (node, frames) {
      var an = node.animate(frames, { duration: dur, fill: 'both', easing: 'linear' });
      an.startTime = start; anims.push(an); return an;
    };
    var main = run(root.lastChild, kf.fig);
    run(root.firstChild, kf.dim);
    var me = { root: root, anims: anims, kind: kind, t0: t0, hold: !!opts.hold };
    if (opts.page) (function pageAnim() {   // la página, detrás de la cinta, se aparta o se acerca
      var body = document.body;
      if (!body) { requestAnimationFrame(pageAnim); return; }
      if (cur !== me) return;
      body.style.transformOrigin = '50% ' + Math.round(scrollY + h / 2) + 'px';
      run(body, kf.page);
    })();
    main.finished.then(function () { if (cur === me && !me.hold) stop(); }, function () {});
    cur = me;
    return me;
  }
  function stop() {
    if (!cur) return;
    var c = cur; cur = null;
    c.anims.forEach(function (an) { an.cancel(); });
    c.root.remove();
  }
  /* quitar el SVG cuando el 3D de la portada toma el relevo */
  function release(ms) {
    if (!cur) return;
    if (!ms) { stop(); return; }   // relevo en el mismo fotograma
    var c = cur; c.hold = false;
    c.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms || 200, fill: 'forwards' })
      .finished.then(function () { if (cur === c) stop(); }, function () {});
  }

  /* ---------------- ir a otra página ---------------- */
  var KEY = 'lc-portal', busy = false;
  function save(v) {
    try { sessionStorage.setItem(KEY, v); return; } catch (e) {}
    try { window.name = KEY + ':' + v; } catch (e) {}
  }
  function take() {
    var v = null;
    try { v = sessionStorage.getItem(KEY); sessionStorage.removeItem(KEY); } catch (e) {}
    if (!v && typeof window.name === 'string' && window.name.indexOf(KEY + ':') === 0) { v = window.name.slice(KEY.length + 1); window.name = ''; }
    return v;
  }
  function go(href, kind, t0) {
    if (busy) return;
    busy = true;
    if (REDUCED) { location.href = href; return; }
    t0 = t0 || now();
    save(JSON.stringify({ k: kind, t: t0, to: href }));
    var me = play(kind, t0, { hold: true, page: kind !== 'in' });
    setTimeout(function () {
      if (cur !== me) return;
      me.anims.forEach(function (an) { an.pause(); an.currentTime = HOLD[kind]; });
    }, Math.max(0, t0 + HOLD[kind] - now()));
    setTimeout(function () { location.href = href; }, Math.max(0, t0 + NAV[kind] - now()));
  }

  /* la página que llega: seguir el paso donde va */
  var incoming = null;
  (function () {
    var v = take(), d;
    if (!v || REDUCED) return;
    try { d = JSON.parse(v); } catch (e) { return; }
    if (!d || !PHASES[d.k]) return;
    var here = location.pathname.split('/').pop() || 'index.html';
    if (String(d.to).split('?')[0] !== here) return;
    var el = now() - d.t;
    if (el < -2000 || el > 10000) return;
    if (el > HOLD[d.k]) { d.t = now() - HOLD[d.k]; el = HOLD[d.k]; }   // llegó tarde: seguir desde donde se quedó
    incoming = play(d.k, d.t, { page: d.k !== 'out', hold: d.k === 'out' });
    if (d.k === 'out') setTimeout(function () { if (cur === incoming && cur.hold) release(260); }, total(d.k) - el + 900);
  })();

  /* Volver, y los enlaces a la portada desde cualquier página */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[data-back], a[href="index.html"]');
    if (!a || document.querySelector('[data-infinity]')) return;
    var to = a.getAttribute('href');
    e.preventDefault();
    go(to, to === 'index.html' ? 'out' : 'outin');
  });

  /* pedir antes de tiempo las páginas a las que se va a saltar, para que el salto no espere a la red */
  var asked = {};
  function prefetch(href) {
    if (!href || asked[href] || !document.head) return;
    asked[href] = 1;
    var l = document.createElement('link'); l.rel = 'prefetch'; l.href = href; document.head.appendChild(l);
  }
  addEventListener('load', function () {
    if (document.querySelector('[data-infinity]')) return;
    prefetch('index.html');
    var b = document.querySelector('a[data-back]'); if (b) prefetch(b.getAttribute('href'));
  });
  /* volver a esta página con el botón atrás del navegador: sin restos del paso */
  addEventListener('pageshow', function (e) {
    if (!e.persisted) return;
    busy = false; stop();
    if (document.body) document.body.style.transformOrigin = '';
  });

  window.LCPortal = {
    band: { build: build, fit: fit, point: point, lattice: lattice, FOV: FOV },
    timeline: timeline, TURN: TURN, PEAK: PEAK, total: total, go: go, release: release, prefetch: prefetch, now: now,
    incoming: incoming, reduced: REDUCED
  };
})();
