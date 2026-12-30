// Aplica as preferências salvas antes da pintura, para a página não piscar.
(function () {
  var d = document.documentElement, p = {};
  try { p = JSON.parse(localStorage.getItem('obvilion:prefs') || '{}') || {}; } catch (e) { p = {}; }
  var t = p.theme === 'light' || p.theme === 'auto' ? p.theme : 'dark';
  if (t === 'auto') t = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  d.dataset.theme = t;
  for (var k in p) if (k !== 'theme' && /^[a-z]+$/.test(k) && typeof p[k] === 'string') d.dataset[k] = p[k];
})();
