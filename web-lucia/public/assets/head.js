/* Marcas de arranque del kit de diseño (antes en línea; la CSP solo permite scripts propios). */
document.documentElement.classList.add('m-enter');
setTimeout(function () { document.documentElement.classList.add('m-enter-done'); }, 700);
document.documentElement.classList.add('mo-js');
setTimeout(function () { document.documentElement.classList.add('mo-safe'); }, 2500);

/* El paso entre páginas por la cinta de la portada (un ∞ de Möbius).
   Las dos páginas comparten un reloj: la que se va guarda la hora de salida, y la que llega
   dibuja la cinta desde su primer fotograma en el punto exacto del movimiento. Así el gesto
   sigue sin pararse mientras se carga la página. La cinta del paso es un SVG que mueve el
   compositor del navegador, de modo que no espera a que arranque el 3D.
   - in:    de la portada a una página. La cinta crece hasta pasar la cámara y la página
            aparece en su hueco.
   - out:   de una página a la portada. La página se encoge dentro del hueco y la cinta llega
            a su sitio; luego el 3D de la portada la gira a su posición.
   - outin: de una página a otra (Volver en las páginas «Saber más»): out y luego in.
   Este script no es un módulo y va en el <head> para que todo esté listo antes de pintar. */
(function () {
  'use strict';
  var html = document.documentElement, PI = Math.PI;
  var REDUCED = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };
  var smooth = function (a, b, x) { x = clamp01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  var easeOut = function (x) { return 1 - Math.pow(1 - x, 3); };
  var easeInOut = function (x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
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

  var geo = null;
  function build() {
    if (geo) return geo;
    var i, j, v, p, a, b;
    var LU = 168, rails = [-W, 0, W], seg = [], nodes = [], quads = [];
    var P = function (i, v) { return point(tAt(i / LU), v); };
    for (i = 0; i < LU; i++) {
      for (j = 0; j < 3; j++) { a = P(i, rails[j]); b = P(i + 1, rails[j]); seg.push(a[0], a[1], a[2], b[0], b[1], b[2]); }
      for (j = 0; j < 2; j++) {   // de un raíl al siguiente, alternando: triángulos
        a = P(i, i % 2 ? rails[j] : rails[j + 1]); b = P(i + 1, i % 2 ? rails[j + 1] : rails[j]);
        seg.push(a[0], a[1], a[2], b[0], b[1], b[2]);
      }
      if (i % 3 === 0) { a = P(i, -W); b = P(i, W); seg.push(a[0], a[1], a[2], b[0], b[1], b[2]); }
      for (j = 0; j < 3; j++) { a = P(i, rails[j]); nodes.push(a[0], a[1], a[2]); }
      quads.push([P(i, -W), P(i + 1, -W), P(i + 1, W), P(i, W)]);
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
    var lobe = [[0, 0, 0], [0, 0, 0]];   // centro de cada bucle: 0 el izquierdo, 1 el derecho
    for (i = 0; i < 64; i++) {
      var tl = PI / 2 + PI * (i + 0.5) / 64, tr = -PI / 2 + PI * (i + 0.5) / 64;
      a = center(tl); b = center(tr);
      for (j = 0; j < 3; j++) { lobe[0][j] += a[j] / 64; lobe[1][j] += b[j] / 64; }
    }
    geo = { seg: seg, nodes: nodes, quads: quads, surf: surf, surfIndex: surfIndex, edge: edge, hit: hit, hitIndex: hitIndex, lobe: lobe, ext: ext };
    return geo;
  }

  /* la cámara: la misma para el 3D de la portada y para el SVG del paso */
  function fit(w, h) {
    var g = build(), asp = w / h, fw = asp < 0.8 ? 0.92 : 0.74;
    var needH = Math.max(2 * g.ext[1] / 0.56, (2 * g.ext[0] + 0.2) / (fw * asp));
    return { D: needH / (2 * TAN), f: (h / 2) / TAN, w: w, h: h };
  }
  function project(F, p) { var k = F.f / (F.D - p[2]); return [F.w / 2 + p[0] * k, F.h / 2 - p[1] * k]; }
  /* los huecos de los dos bucles, de frente y en píxeles */
  function holes(F) {
    var g = build(), out = [];
    [[0.5 * PI, 1.5 * PI], [-0.5 * PI, 0.5 * PI]].forEach(function (rg, lobe) {
      var c = project(F, g.lobe[lobe]), poly = [], N = 160;
      for (var i = 1; i < N; i++) {
        var t = rg[0] + (rg[1] - rg[0]) * i / N, a = project(F, point(t, -W)), b = project(F, point(t, W));
        var da = (a[0] - c[0]) * (a[0] - c[0]) + (a[1] - c[1]) * (a[1] - c[1]);
        var db = (b[0] - c[0]) * (b[0] - c[0]) + (b[1] - c[1]) * (b[1] - c[1]);
        var p = da < db ? a : b;
        poly.push([c[0] + (p[0] - c[0]) * 0.985, c[1] + (p[1] - c[1]) * 0.985]);
      }
      out.push({ c: c, poly: poly });
    });
    return out;
  }
  /* cuánto ha de crecer la cinta para que el hueco de un bucle tape toda la pantalla */
  function smax(F, H, lobe) {
    var h = H[lobe], c = h.c, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    h.poly.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    var ax = Math.max(4, Math.min(c[0] - x0, x1 - c[0])), ay = Math.max(4, Math.min(c[1] - y0, y1 - c[1])), s = 1;
    [[0, 0], [F.w, 0], [0, F.h], [F.w, F.h]].forEach(function (q) {
      var dx = (q[0] - c[0]) / ax, dy = (q[1] - c[1]) / ay; s = Math.max(s, Math.sqrt(dx * dx + dy * dy));
    });
    return Math.min(60, Math.max(6, s * 1.15));
  }

  /* ---------------- el reloj del paso ---------------- */
  var PHASES = { in: [['in', 1400]], out: [['out', 900]], outin: [['out', 900], ['in', 1150]] };
  var NAV = { in: 540, out: 600, outin: 600 };   // cuándo se pide la página nueva
  /* si la página nueva tarda, la que se va se queda quieta en este punto (el último en que los
     huecos aún no enseñan nada de ella) y la nueva sigue desde ahí */
  var HOLD = { in: 1000, out: 900, outin: 1360 };
  function total(kind) { var s = 0; PHASES[kind].forEach(function (p) { s += p[1]; }); return s; }
  /* el estado del paso a los t ms: tamaño de la cinta, opacidad de la celosía, negro en los
     huecos, opacidad del conjunto y escala de la página */
  function stateAt(kind, t, L) {
    var ph = PHASES[kind], i = 0;
    while (i < ph.length - 1 && t >= ph[i][1]) { t -= ph[i][1]; i++; }
    var x = clamp01(t / ph[i][1]);
    if (ph[i][0] === 'in') return {
      s: Math.exp(L * Math.pow(x, 1.6)), lat: 1 - smooth(0.55, 0.92, x), dim: 1 - smooth(0.4, 0.8, x),
      fig: 1 - smooth(0.9, 1, x), page: 0.9 + 0.1 * easeOut(smooth(0.38, 1, x)) };
    return {
      s: Math.exp(L * (1 - easeOut(x))), lat: smooth(0, 0.35, x), dim: smooth(0.15, 0.6, x),
      fig: smooth(0, 0.1, x), page: 1 - 0.1 * easeInOut(smooth(0, 0.66, x)) };
  }
  function timeline(kind, lobe, w, h) {
    var F = fit(w, h), L = Math.log(smax(F, holes(F), lobe));
    return function (t) { return stateAt(kind, t, L); };
  }

  /* ---------------- el SVG del paso ---------------- */
  var cur = null;
  function r1(n) { return Math.round(n * 10) / 10; }
  function play(kind, lobe, t0, opts) {
    stop();
    opts = opts || {};
    var w = innerWidth, h = innerHeight, F = fit(w, h), g = build(), H = holes(F), L = Math.log(smax(F, H, lobe));
    var pr = function (p) { return project(F, p); }, pt = function (q) { return r1(q[0]) + ' ' + r1(q[1]); };
    var i, a, b, ppu = F.f / F.D;
    var mask = 'M0 0H' + w + 'V' + h + 'H0Z';
    H.forEach(function (hole) { mask += 'M' + hole.poly.map(pt).join('L') + 'Z'; });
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
    var o = pr(g.lobe[lobe]);
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" style="display:block">';
    var layer = 'position:absolute;left:0;top:0;width:' + w + 'px;height:' + h + 'px;';
    var root = document.createElement('div');
    root.id = 'lc-portal';
    root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:fixed;left:0;top:0;width:' + w + 'px;height:' + h + 'px;z-index:2147483000;pointer-events:none;overflow:hidden';
    root.innerHTML =
      '<div style="' + layer + 'background:#000"></div>' +
      '<div style="' + layer + 'transform-origin:' + r1(o[0]) + 'px ' + r1(o[1]) + 'px">' +
        '<div style="' + layer + '">' + svg + '<path fill="#000" fill-rule="evenodd" d="' + mask + '"/></svg></div>' +
        '<div style="' + layer + '">' + svg +
          '<path fill="#8fd3ff" fill-opacity=".12" d="' + band + '"/>' +
          '<path fill="none" stroke="#3aa8ff" stroke-opacity=".38" stroke-width="' + r1(0.08 * ppu) + '" stroke-linejoin="round" d="' + edge + '"/>' +
          '<path fill="none" stroke="#9fdcff" stroke-opacity=".8" stroke-width=".8" d="' + lat + '"/>' +
          '<path fill="#e6f7ff" fill-opacity=".85" d="' + nodes + '"/>' +
          '<path fill="none" stroke="#dcf4ff" stroke-width="' + r1(Math.max(1, 0.018 * ppu)) + '" stroke-linejoin="round" d="' + edge + '"/>' +
        '</svg></div>' +
      '</div>';
    (document.body || html).appendChild(root);

    var dur = total(kind), n = Math.max(2, Math.ceil(dur / 20)), kf = { fig: [], lat: [], dim: [], page: [] };
    for (i = 0; i <= n; i++) {
      var st = stateAt(kind, dur * i / n, L), off = i / n;
      kf.fig.push({ offset: off, transform: 'scale(' + st.s.toFixed(4) + ')', opacity: st.fig.toFixed(3) });
      kf.lat.push({ offset: off, opacity: st.lat.toFixed(3) });
      kf.dim.push({ offset: off, opacity: st.dim.toFixed(3) });
      kf.page.push({ offset: off, transform: 'scale(' + st.page.toFixed(4) + ')' });
    }
    var start = t0 - performance.timeOrigin, anims = [];
    var run = function (node, frames) {
      var an = node.animate(frames, { duration: dur, fill: 'both', easing: 'linear' });
      an.startTime = start; anims.push(an); return an;
    };
    var fig = root.lastChild, main = run(fig, kf.fig);
    run(fig.lastChild, kf.lat);
    run(root.firstChild, kf.dim);
    var me = { root: root, anims: anims, kind: kind, lobe: lobe, t0: t0, hold: !!opts.hold };
    if (opts.page) (function pageAnim() {   // la página, detrás de los huecos, se acerca o se aleja
      var body = document.body;
      if (!body) { requestAnimationFrame(pageAnim); return; }
      if (cur !== me) return;
      body.style.transformOrigin = '50% ' + Math.round(scrollY + h / 2) + 'px';
      run(body, kf.page);
    })();
    if (opts.fadeIn) root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: opts.fadeIn, fill: 'backwards' });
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
  function go(href, kind, lobe, t0, fadeIn) {
    if (busy) return;
    busy = true;
    if (REDUCED) { location.href = href; return; }
    t0 = t0 || now();
    save(JSON.stringify({ k: kind, l: lobe, t: t0, to: href }));
    var me = play(kind, lobe, t0, { hold: true, page: kind !== 'in', fadeIn: fadeIn });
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
    incoming = play(d.k, d.l === 0 ? 0 : 1, d.t, { page: d.k !== 'out', hold: d.k === 'out' });
    if (d.k === 'out') setTimeout(function () { if (cur === incoming && cur.hold) release(260); }, total(d.k) - el + 900);
  })();

  /* Volver, y los enlaces a la portada desde cualquier página */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[data-back], a[href="index.html"]');
    if (!a || document.querySelector('[data-infinity]')) return;
    var to = a.getAttribute('href');
    e.preventDefault();
    go(to, to === 'index.html' ? 'out' : 'outin', 1);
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
    band: { build: build, fit: fit, point: point, FOV: FOV },
    timeline: timeline, total: total, go: go, release: release, prefetch: prefetch, now: now,
    incoming: incoming, reduced: REDUCED
  };
})();
