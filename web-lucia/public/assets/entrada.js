/* Las transiciones entre páginas con la cinta de la portada (assets/infinity.js).
   - ?entrada=infinito: la página se abre dentro del hueco de la cinta.
   - ?entrada=vuelta (portada): la cinta vuelve a su sitio.
   - "Volver" y los enlaces a la portada: la página se encoge dentro de la cinta antes de irse.
   Sin JavaScript, los enlaces funcionan igual, sin animación. */
const html = document.documentElement;
const q = new URLSearchParams(location.search);
const mode = q.get('entrada');
if (mode) {
  q.delete('entrada');
  const rest = q.toString();
  history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
}
const home = !!document.querySelector('[data-infinity]');
if (mode === 'infinito' && !home) {
  html.classList.add('has-entry');
  import('./infinity.js').then((m) => m.entry()).catch(() => html.classList.remove('has-entry'));
}
if (mode === 'vuelta' && home) html.classList.add('has-return');

if (!home) {
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[data-back], a[href="index.html"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const to = a.getAttribute('href');
    e.preventDefault();
    const href = to === 'index.html' ? 'index.html?entrada=vuelta' : `${to}?entrada=infinito`;
    import('./infinity.js').then((m) => m.exit(href)).catch(() => { location.href = to; });
  });
}
