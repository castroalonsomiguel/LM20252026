/* Marcas de arranque del kit de diseño (antes en línea; la CSP solo permite scripts propios). */
document.documentElement.classList.add('m-enter');
setTimeout(function () { document.documentElement.classList.add('m-enter-done'); }, 700);
document.documentElement.classList.add('mo-js');
setTimeout(function () { document.documentElement.classList.add('mo-safe'); }, 2500);

/* "Volver": back to the page you came from on this site; otherwise the link's own page */
document.addEventListener('click', function (e) {
  var a = e.target.closest && e.target.closest('[data-back]');
  if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
  var same = false;
  try { same = !!document.referrer && new URL(document.referrer).origin === location.origin; } catch (err) {}
  if (same && history.length > 1) { e.preventDefault(); history.back(); }
});
