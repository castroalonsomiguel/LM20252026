/* Páginas abiertas desde el infinito de la portada (?entrada=infinito): el infinito
   sale de la pantalla girando y deja ver la página. Sin el parámetro no carga nada. */
const q = new URLSearchParams(location.search);
if (q.get('entrada') === 'infinito') {
  document.documentElement.classList.add('has-entry');
  q.delete('entrada');
  const rest = q.toString();
  history.replaceState(null, '', location.pathname + (rest ? `?${rest}` : '') + location.hash);
  import('./infinity.js').then((m) => m.entry()).catch(() => document.documentElement.classList.remove('has-entry'));
}
