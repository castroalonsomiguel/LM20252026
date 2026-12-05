/* Marcas de arranque del kit de diseño (antes en línea; la CSP solo permite scripts propios). */
document.documentElement.classList.add('m-enter');
setTimeout(function () { document.documentElement.classList.add('m-enter-done'); }, 700);
document.documentElement.classList.add('mo-js');
setTimeout(function () { document.documentElement.classList.add('mo-safe'); }, 2500);

/* transiciones con la cinta (assets/entrada.js): el negro de partida antes de pintar nada */
if (/[?&]entrada=infinito/.test(location.search) && !/index\.html$|\/$/.test(location.pathname)) document.documentElement.classList.add('has-entry');
if (/[?&]entrada=vuelta/.test(location.search)) document.documentElement.classList.add('has-return');
