(function () {
  var theme = 'light';
  var palette = null;
  try {
    var raw = localStorage.getItem('meteon.preferences');
    var prefs = raw ? JSON.parse(raw) : null;
    var pref = prefs && prefs.theme ? prefs.theme : 'system';
    if (pref === 'dark' || pref === 'light') {
      theme = pref;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
    if (prefs && typeof prefs.palette === 'string') {
      palette = prefs.palette;
    }
  } catch {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  }
  var root = document.documentElement;
  root.dataset.theme = theme;
  if (palette) root.dataset.palette = palette;
  root.style.colorScheme = theme;
})();
