// Settings popup: the on/off switch and the per-site switch. content.js runs
// here too, so the try-it text shows each change at once.
(() => {
  const DEFAULTS = { enabled: true, disabledSites: [] };
  const $ = (id) => document.getElementById(id);
  const ui = document.querySelector('.ui');
  let settings = { ...DEFAULTS };
  let site = null; // null hides the per-site switch

  function save(patch) {
    Object.assign(settings, patch);
    // content.js on this page listens for this, ahead of storage.
    dispatchEvent(new CustomEvent('smoothselection:preview', { detail: patch }));
    chrome.storage.local.set(patch);
  }

  function render() {
    $('enabled').checked = settings.enabled;
    ui.classList.toggle('off', !settings.enabled);
    $('site_row').hidden = site === null;
    if (site === null) return;
    const name = site.replace(/^www\./, '') || 'local files';
    $('site_name').textContent = name;
    $('site_row').title = name;
    $('site').checked = !settings.disabledSites.includes(site);
  }

  $('enabled').onchange = (e) => {
    save({ enabled: e.target.checked });
    ui.classList.toggle('off', !e.target.checked);
  };
  $('site').onchange = (e) => {
    const list = settings.disabledSites.filter((h) => h !== site);
    if (!e.target.checked) list.push(site);
    save({ disabledSites: list });
  };

  // Transitions come back on once both the settings and the tab are in and
  // showing, so the switches open in place rather than sliding there.
  let waiting = 2;
  const arrived = () => {
    render();
    if (--waiting === 0) requestAnimationFrame(() => requestAnimationFrame(() => ui.classList.remove('opening')));
  };

  chrome.storage.local.get(DEFAULTS, (s) => {
    settings = { ...DEFAULTS, ...s };
    arrived();
  });

  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    site = null; // content scripts can't run on this tab (chrome:// pages)
    try {
      const u = new URL(tab.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') site = u.hostname;
      else if (u.protocol === 'file:') site = '';
    } catch {
      // No URL access for this tab.
    }
    arrived();
  });
})();
