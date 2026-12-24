(function () {
  var theme = 'light';
  try {
    var raw = localStorage.getItem('meteon.preferences');
    var pref = raw ? JSON.parse(raw).theme : 'system';
    if (pref === 'dark' || pref === 'light') {
      theme = pref;
    } else if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  } catch {
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      theme = 'dark';
    }
  }
  var root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  root.style.backgroundColor = theme === 'dark' ? '#16121f' : '#fbf9f5';
})();
