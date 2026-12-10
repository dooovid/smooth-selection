// The console handle, in place of the extension's popup:
//   smoothSelection.set({ color: 'rgba(255, 92, 170, 0.4)', radius: 8 })
//   smoothSelection.off() / smoothSelection.on()
//   smoothSelection.settings
window.smoothSelection = Object.freeze({
  set(patch) {
    applyPatch(patch);
    return this.settings;
  },
  on() {
    applyPatch({ enabled: true });
  },
  off() {
    applyPatch({ enabled: false });
  },
  get settings() {
    return { ...knownDefaults, ...overrides };
  },
});
console.info('Smooth Selection is on. smoothSelection.set({...}) changes it, smoothSelection.off() turns it off.');
