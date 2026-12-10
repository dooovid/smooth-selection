// Settings popup: mounts the shared UI (ui.js) on this page. content.js runs
// here too, so the try-it text shows each change at once.
(() => {
  // A change shows on the highlight in the try-it text. With nothing selected
  // there, its first sentence is selected to show it on. A motion change plays
  // the highlight again from where it was started.
  function show(play) {
    const t = document.getElementById('try');
    const sel = getSelection();
    if (sel.rangeCount && !sel.isCollapsed && t.contains(sel.anchorNode)) {
      if (play) dispatchEvent(new CustomEvent('smoothselection:replay'));
      return;
    }
    const text = t.firstChild;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, text.data.indexOf('.') + 1);
    sel.removeAllRanges();
    sel.addRange(range);
  }

  const popup = mountSmoothSelectionUI(document, {
    load: (defaults, cb) => chrome.storage.local.get(defaults, cb),
    // content.js on this page listens for this, ahead of storage.
    preview: (patch) => dispatchEvent(new CustomEvent('smoothselection:preview', { detail: patch })),
    persist: (patch) => chrome.storage.local.set(patch),
    show,
    remember: {
      get(key) {
        try {
          return localStorage.getItem(key);
        } catch {
          return null;
        }
      },
      set(key, value) {
        try {
          localStorage.setItem(key, value);
        } catch {
          // Storage blocked; it just won't be remembered.
        }
      },
    },
    awaitSite: true,
  });

  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    let site = null; // content scripts can't run on this tab (chrome:// pages)
    try {
      const u = new URL(tab.url);
      if (u.protocol === 'http:' || u.protocol === 'https:') site = u.hostname;
      else if (u.protocol === 'file:') site = '';
    } catch {
      // No URL access for this tab.
    }
    popup.setSite(site);
  });
})();
