(function () {
  'use strict';

  const Settings = globalThis.LCPSettings;
  const I18n = globalThis.LCPI18n;
  const Elo = globalThis.LCPElo;
  const Schematic = globalThis.LCPSchematic;
  if (!Settings) return;

  function t(key, vars) {
    return I18n ? I18n.t(key, vars) : key;
  }

  function ensureOutlineFilters() {
    if (document.getElementById('lcp-outline-player')) return;
    if (!Schematic || typeof Schematic.outlineFilters !== 'function') return;
    const holder = document.createElement('div');
    holder.innerHTML = Schematic.outlineFilters();
    const svg = holder.firstElementChild;
    if (svg) (document.body || document.documentElement).appendChild(svg);
  }

  ensureOutlineFilters();

  const controls = [...document.querySelectorAll('[data-setting]')];
  const preview = document.getElementById('preview');
  const previewHint = document.getElementById('previewHint');
  const previewPanels = {
    compact: preview.querySelector('[data-preview-panel="compact"]'),
    full: preview.querySelector('[data-preview-panel="full"]')
  };
  const PIECE_ROLES = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
  const previewGlyphs = [
    ...document.querySelectorAll('[data-preview-panel] .lcp-piece')
  ]
    .map((piece) => {
      const glyph = piece.querySelector('.lcp-piece__glyph');
      if (!glyph) return null;
      const role =
        PIECE_ROLES.find((candidate) => piece.classList.contains('lcp-piece--' + candidate)) ||
        'pawn';
      return { glyph: glyph, role: role, original: glyph.innerHTML };
    })
    .filter(Boolean);
  const newestHint = document.getElementById('newestHint');
  const dimSetting = document.getElementById('dimSetting');
  const dimToggle = dimSetting ? dimSetting.querySelector('[data-setting="dimMatched"]') : null;
  const dimSliderFill = document.getElementById('dimSliderFill');
  const dimStrength = document.getElementById('dimStrength');
  const resetButton = document.getElementById('reset');
  const saveNote = document.getElementById('saveNote');
  const eloModeSelect = document.getElementById('eloModeSelect');
  let defaultNote = saveNote.textContent;
  let settings = Settings.cloneDefaults();
  let eloProfile = null;
  let noteTimer = null;

  function renderEloOptions() {
    if (!eloModeSelect || !Elo) return;
    const current = Elo.normalizeMode(settings.eloMode);
    const options = Elo.options(eloProfile, (key) => t(key));
    eloModeSelect.replaceChildren(
      ...options.map((option) => {
        const el = document.createElement('option');
        el.value = option.value;
        el.textContent = option.label;
        return el;
      })
    );
    eloModeSelect.value = current;
  }

  function dimOpacity() {
    return Settings.dimOpacity(settings.dimStrength);
  }

  function applyPreview() {
    const activeMode = settings.compactMode ? 'compact' : 'full';
    const fit = settings.colorScheme === 'lichess';
    const hoverColors = Settings.HOVER_COLORS || ['red', 'purple', 'blue', 'green'];

    for (const color of hoverColors) {
      document.documentElement.classList.toggle(
        'lcp-hover-' + color,
        settings.hoverColor === color
      );
    }
    document.documentElement.classList.toggle('lcp-color-lichess', fit);
    document.documentElement.classList.toggle('lcp-color-classic', !fit);
    document.documentElement.classList.toggle('lcp-scheme-dark', true);
    document.documentElement.classList.toggle('lcp-scheme-light', false);
    document.documentElement.classList.toggle('lcp-auto-width', !!settings.autoWidth);
    document.documentElement.classList.toggle(
      'lcp-schematic-pieces',
      !!(settings.schematicPieces && Schematic)
    );

    for (const item of previewGlyphs) {
      item.glyph.innerHTML =
        settings.schematicPieces && Schematic ? Schematic.svg(item.role) : item.original;
    }

    if (dimSetting) {
      dimSetting.classList.toggle('is-active', !!settings.dimMatched);
    }
    if (dimSliderFill) {
      dimSliderFill.style.width = Math.max(0, Math.min(100, Number(settings.dimStrength) || 0)) + '%';
    }

    for (const [mode, panel] of Object.entries(previewPanels)) {
      if (!panel) continue;
      panel.hidden = mode !== activeMode;
      panel.classList.toggle('lcp-preview--off', !settings.enabled);
      panel.classList.toggle('lcp-has-surplus', settings.highlightSurplus);
      panel.classList.toggle('lcp-dim-matched', settings.dimMatched);
      panel.classList.toggle('lcp-preview--newest-left', !settings.newestOnRight);
      panel.classList.toggle('lcp-preview--align-left', !!settings.alignLeft);
      panel.classList.toggle('lcp-preview--align-right', !settings.alignLeft);
      // The preview position shows the player as White (bottom of the board).
      panel.classList.toggle('lcp-rows-flipped', !!settings.topMatchesBoard);
      panel.classList.toggle('lcp-dot-left', !!settings.compactDot);
      panel.style.setProperty('--lcp-dim-opacity', String(dimOpacity()));

      const roles = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
      panel.querySelectorAll('.lcp-tray').forEach((tray) => {
        let previousRole = null;
        [...tray.querySelectorAll('.lcp-piece')].forEach((piece) => {
          piece.classList.remove('lcp-piece--stacked', 'lcp-piece--group-start');
          const role =
            roles.find((candidate) => piece.classList.contains('lcp-piece--' + candidate)) || '';
          if (settings.pieceOrder === 'chesscom') {
            if (previousRole === role) piece.classList.add('lcp-piece--stacked');
            else if (previousRole !== null) piece.classList.add('lcp-piece--group-start');
          }
          previousRole = role;
        });
      });

      panel.querySelectorAll('.lcp-row-score').forEach((score) => {
        score.hidden = !settings.showScores;
      });
      const status = panel.querySelector('.lcp-status');
      if (status) status.textContent = t('statusWhiteLead', { n: 6 });
      const compactScore = panel.querySelector('.lcp-compact-score');
      if (compactScore) {
        const title = t('badgePlayerLead', { n: 6 });
        compactScore.title = title;
        compactScore.setAttribute('aria-label', title);
      }

      const legend = panel.querySelector('.lcp-legend');
      if (legend) {
        const advantage = legend.querySelector('[data-preview-legend="advantage"]');
        const latest = legend.querySelector('[data-preview-legend="latest"]');
        legend.hidden = !settings.showLegend;
        if (advantage) advantage.hidden = !settings.highlightSurplus;
        if (latest) latest.hidden = false;
      }
    }

    previewHint.textContent = activeMode === 'compact' ? t('previewCompact') : t('previewFull');
    newestHint.textContent = settings.newestOnRight ? t('newestRightDesc') : t('newestLeftDesc');
  }

  function readControl(control) {
    if (control.type === 'checkbox') return !!control.checked;
    if (control.type === 'range') return Number(control.value);
    return String(control.value);
  }

  function writeControl(control, value) {
    if (control.type === 'checkbox') control.checked = !!value;
    else control.value = String(value);
  }

  function render() {
    renderEloOptions();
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
    if (control.type === 'range') {
      control.addEventListener('input', () => {
        settings.dimStrength = Settings.normalize(
          Object.assign({}, settings, { dimStrength: Number(control.value) })
        ).dimStrength;
        applyPreview();
      });
    }
    control.addEventListener('change', () => {
      const key = control.dataset.setting;
      settings[key] = readControl(control);
      render();
      persist(t('saved'));
    });
  }

  // Clicking the "Dim matched" label area controls the slider while the
  // option is on (so disabling requires clicking the switch itself). While it
  // is off the same text area still toggles the option on.
  if (dimSetting) {
    const copy = dimSetting.querySelector('.setting-copy--dim');
    copy.addEventListener('click', (event) => {
      if (event.target && event.target.closest && event.target.closest('.dim-slider')) return;
      if (settings.dimMatched) return;
      if (!dimToggle) return;
      dimToggle.checked = !dimToggle.checked;
      settings.dimMatched = dimToggle.checked;
      render();
      persist(t('saved'));
    });
  }

  resetButton.addEventListener('click', () => {
    settings = Settings.cloneDefaults();
    render();
    persist(t('defaultsRestored'));
  });

  // The expand/collapse buttons on the tray change compactMode in storage;
  // reflect that here if the popup is open at the same time.
  Settings.subscribe((next) => {
    settings = Settings.normalize(next);
    render();
  });

  function refreshLanguage() {
    if (!I18n) return;
    I18n.applyToDocument(document);
    defaultNote = I18n.t('footerNote');
    if (!noteTimer) saveNote.textContent = defaultNote;
    renderEloOptions();
  }

  Promise.all([
    Settings.load(),
    I18n ? I18n.loadPopupLang() : Promise.resolve('en'),
    Elo ? Elo.loadStoredProfile() : Promise.resolve(null)
  ]).then(([loaded, , profile]) => {
    settings = loaded;
    eloProfile = profile;
    refreshLanguage();
    render();
  });

  if (Elo && typeof Elo.subscribeStoredProfile === 'function') {
    Elo.subscribeStoredProfile((profile) => {
      eloProfile = profile;
      renderEloOptions();
    });
  }

  if (I18n && typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== 'local' || !changes || !changes[I18n.STORAGE_KEY]) return;
      I18n.setLanguage(changes[I18n.STORAGE_KEY].newValue);
      refreshLanguage();
      render();
    });
  }
})();
