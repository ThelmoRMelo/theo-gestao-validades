// Manifest-only installability; no worker, caching or conversation secrets.
(function () {
  var pending = null;
  var support = false;
  var manifest = document.createElement('link');
  manifest.rel = 'manifest';
  document.head.appendChild(manifest);

  function isSupport(path) {
    return path === '/atendimento' || path.indexOf('/atendimento/') === 0;
  }
  function notify() { window.dispatchEvent(new Event('atendimento-install-change')); }
  function configure(path) {
    var next = isSupport(path);
    if (next !== support) pending = null;
    support = next;
    var href = next ? '/manifest-atendimento.json' : '/manifest.json';
    if (manifest.getAttribute('href') !== href) manifest.setAttribute('href', href);
    document.querySelectorAll('link[rel="apple-touch-icon"], link[rel="icon"]').forEach(function (link) {
      if (!link.dataset.originalHref) link.dataset.originalHref = link.getAttribute('href');
      link.setAttribute('href', next ? '/atendimento-192.png' : link.dataset.originalHref);
    });
    var apple = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (apple) apple.content = next ? 'Atendimento ThéoGestão' : 'TG';
    document.title = next ? 'Atendimento ThéoGestão' : 'TG - Controle de Validades';
    notify();
  }
  window.addEventListener('beforeinstallprompt', function (event) {
    if (!support) return;
    event.preventDefault();
    pending = event;
    notify();
  });
  window.addEventListener('appinstalled', function () { pending = null; notify(); });
  window.atendimentoPwa = {
    configure: configure,
    available: function () { return support && pending !== null; },
    install: async function () {
      if (!support || !pending) return false;
      var event = pending;
      pending = null;
      notify();
      await event.prompt();
      await event.userChoice;
      return true;
    }
  };
  if (location.pathname === '/atendimento') {
    history.replaceState(history.state, '', '/atendimento/' + location.search + location.hash);
  }
  configure(location.pathname);
  document.addEventListener('DOMContentLoaded', function () { configure(location.pathname); });
})();