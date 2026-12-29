(function () {
  'use strict';

  const Settings = globalThis.LCPSettings;
  if (!Settings) return;

  const controls = [...document.querySelectorAll('[data-setting]')];
  const preview = document.getElementById('preview');
  const previewHint = document.getElementById('previewHint');
  const previewPanels = {
    compact: preview.querySelector('[data-preview-panel="compact"]'),
    full: preview.querySelector('[data-preview-panel="full"]')
  };
  const newestHint = document.getElementById('newestHint');
  const resetButton = document.getElementById('reset');
  const saveNote = document.getElementById('saveNote');
  const defaultNote = saveNote.textContent;
  let settings = Settings.cloneDefaults();
  let noteTimer = null;

  function applyPreview() {
    const activeMode = settings.compactMode ? 'compact' : 'full';
    const fit = settings.colorScheme === 'lichess';

    document.documentElement.classList.toggle('lcp-color-lichess', fit);
    document.documentElement.classList.toggle('lcp-color-classic', !fit);
    document.documentElement.classList.toggle('lcp-scheme-dark', true);
    document.documentElement.classList.toggle('lcp-scheme-light', false);
    document.documentElement.classList.toggle('lcp-auto-width', !!settings.autoWidth);

    for (const [mode, panel] of Object.entries(previewPanels)) {
      if (!panel) continue;
      panel.hidden = mode !== activeMode;
      panel.classList.toggle('lcp-preview--off', !settings.enabled);
      panel.classList.toggle('lcp-has-surplus', settings.highlightSurplus);
      panel.classList.toggle('lcp-dim-matched', settings.dimMatched);
      panel.classList.toggle('lcp-preview--newest-left', !settings.newestOnRight);
      panel.classList.toggle('lcp-preview--align-left', !!settings.alignLeft);
      panel.classList.toggle('lcp-preview--align-right', !settings.alignLeft);

      panel.querySelectorAll('.lcp-row-score').forEach((score) => {
        score.hidden = !settings.showScores;
      });

      const legend = panel.querySelector('.lcp-legend');
      if (legend) {
        const advantage = legend.querySelector('[data-preview-legend="advantage"]');
        const latest = legend.querySelector('[data-preview-legend="latest"]');
        legend.hidden = !settings.showLegend;
        if (advantage) advantage.hidden = !settings.highlightSurplus;
        if (latest) latest.hidden = false;
      }
    }

    previewHint.textContent = activeMode + ' · example position';
    newestHint.textContent = settings.newestOnRight
      ? 'Oldest → newest, left to right'
      : 'Newest → oldest, left to right';
  }

  function readControl(control) {
    return control.type === 'checkbox' ? !!control.checked : String(control.value);
  }

  function writeControl(control, value) {
    if (control.type === 'checkbox') control.checked = !!value;
    else control.value = String(value);
  }

  function render() {
    for (const control of controls) {
      const key = control.dataset.setting;
      writeControl(control, settings[key]);
    }
    applyPreview();
  }

  function flashNote(text) {
    if (!text) {
      saveNote.textContent = defaultNote;
      saveNote.classList.remove('is-flashing');
      return;
    }
    saveNote.textContent = text;
    saveNote.classList.add('is-flashing');
    if (noteTimer) clearTimeout(noteTimer);
    noteTimer = setTimeout(() => {
      saveNote.textContent = defaultNote;
      saveNote.classList.remove('is-flashing');
      noteTimer = null;
    }, 1400);
  }

  // Serialize writes so two quick toggles can never land in storage out of
  // order (which would make the older snapshot win).
  let saveQueue = Promise.resolve();

  function persist(message) {
    const snapshot = Settings.normalize(settings);
    saveQueue = saveQueue
      .catch(() => {})
      .then(() => Settings.save(snapshot))
      .then(() => {
        if (message) flashNote(message);
      });
    return saveQueue;
  }

  for (const control of controls) {
    control.addEventListener('change', () => {
      const key = control.dataset.setting;
      settings[key] = readControl(control);
      render();
      persist('Saved');
    });
  }

  resetButton.addEventListener('click', () => {
    settings = Settings.cloneDefaults();
    render();
    persist('Defaults restored');
  });

  // The expand/collapse buttons on the tray change compactMode in storage;
  // reflect that here if the popup is open at the same time.
  Settings.subscribe((next) => {
    settings = Settings.normalize(next);
    render();
  });

  Settings.load().then((loaded) => {
    settings = loaded;
    render();
  });
})();
