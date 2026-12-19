/* Shared appearance presets for all three MetroMind entry points. */
(() => {
  'use strict';
  const key = 'metromind-theme';
  const options = [
    { id: 'blue-hour', name: 'Blue Hour', mode: 'dark', bg: '#0B111C', surface: '#111A2A', text: '#EDF3FD', muted: '#A5B4CC', accent: '#A7C7FF', secondary: '#8EACCF', scene: '#151E36', visited: '#547CAF', detail: 'Midnight navy and ice blue' },
    { id: 'graphite', name: 'Graphite', mode: 'dark', bg: '#141518', surface: '#1D2025', text: '#F0F2F5', muted: '#B0B6C1', accent: '#C8D1DB', secondary: '#9EA9BB', scene: '#262B33', visited: '#727F93', detail: 'Neutral, industrial and minimal' },
    { id: 'black', name: 'OLED Black', mode: 'dark', bg: '#050608', surface: '#111318', text: '#F0F4FA', muted: '#A1AAB9', accent: '#79D6F6', secondary: '#91ACCF', scene: '#090F19', visited: '#3D8CA7', detail: 'True black with arctic cyan' },
    { id: 'forest', name: 'Forest', mode: 'dark', bg: '#101916', surface: '#172720', text: '#E7F4EC', muted: '#9FBBAE', accent: '#9CE7C6', secondary: '#93BCAD', scene: '#172D29', visited: '#4D9483', detail: 'Deep woodland and mint' },
    { id: 'sunset', name: 'Sunset', mode: 'dark', bg: '#21171A', surface: '#302126', text: '#FFF1E8', muted: '#D1B2A8', accent: '#FFC28F', secondary: '#E8A8A9', scene: '#34232F', visited: '#BD795A', detail: 'Warm copper and dusk rose' },
    { id: 'aurora', name: 'Aurora', mode: 'dark', bg: '#181426', surface: '#231D36', text: '#F4EEFF', muted: '#BFB0DB', accent: '#C7ADFF', secondary: '#9ABCEB', scene: '#282044', visited: '#8069BA', detail: 'Violet with cool lilac accents' },
    { id: 'ocean', name: 'Ocean', mode: 'dark', bg: '#0B1B22', surface: '#102830', text: '#E8F8FA', muted: '#9FC0C6', accent: '#81E0E7', secondary: '#8ABBCF', scene: '#183B46', visited: '#3D98A6', detail: 'Deep water and turquoise' },
    { id: 'light', name: 'Daylight', mode: 'light', bg: '#F1F5FA', surface: '#FFFFFF', text: '#203049', muted: '#53647A', accent: '#2457A5', secondary: '#3D6D95', scene: '#B6C9DF', visited: '#90AFD5', detail: 'Clean white and cobalt' },
    { id: 'paper', name: 'Paper', mode: 'light', bg: '#F7F1E6', surface: '#FFF9EE', text: '#392C25', muted: '#67554A', accent: '#925223', secondary: '#89654E', scene: '#C7B5A1', visited: '#C79D72', detail: 'Warm parchment and bronze' },
    { id: 'mist', name: 'Mist', mode: 'light', bg: '#ECF4F1', surface: '#F8FDFB', text: '#1F3936', muted: '#4C6D67', accent: '#076B69', secondary: '#3A827A', scene: '#B6D4CE', visited: '#77B4AA', detail: 'Soft sage and deep teal' }
  ];
  const byId = Object.fromEntries(options.map(theme => [theme.id, theme]));
  const defaultTheme = byId.light;
  const listeners = new Set();
  let preference = defaultTheme.id;
  let active = defaultTheme;
  let cachedTheme;
  let cachedColors;
  let system;
  let dialog;
  let restored = false;
  let pickerBound = false;

  function rgb(hex) {
    return [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
  }

  function mix(first, second, amount) {
    const a = rgb(first);
    const b = rgb(second);
    return '#' + a.map((value, index) => Math.round(value + (b[index] - value) * amount).toString(16).padStart(2, '0')).join('');
  }

  function colors(theme = active) {
    if (theme === cachedTheme) return cachedColors;
    const light = theme.mode === 'light';
    const delay = theme.id === 'paper' ? '#746019' : theme.id === 'sunset' ? '#EAD36B' : light ? '#9C5C19' : '#E9B77A';
    const closure = light ? '#A93C38' : '#E99787';
    cachedTheme = theme;
    cachedColors = {
      background: theme.bg, surface: theme.surface, text: theme.text, muted: theme.muted,
      route: theme.accent, visited: theme.visited, delay, closure,
      routeEdge: mix(theme.accent, theme.bg, .72),
      routeGlow: mix(theme.accent, light ? '#16233C' : '#FFFFFF', .38),
      mapBackground: theme.bg,
      wall: mix(theme.surface, theme.text, light ? .31 : .13),
      road: mix(theme.surface, theme.text, light ? .045 : .24),
      grid: mix(theme.surface, theme.text, .09),
      scene: theme.scene,
      labelBg: theme.surface,
      labelBorder: mix(theme.surface, theme.accent, .55),
      light
    };
    return cachedColors;
  }

  function updatePicker() {
    if (!dialog) return;
    dialog.querySelectorAll('[data-theme-choice]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-theme-choice') === preference));
    });
    dialog.querySelector('[data-theme-current]').textContent = preference === 'system' ? 'System · ' + active.name : active.name;
  }

  function apply(choice, persist = true) {
    if (choice !== 'system' && !byId[choice]) choice = defaultTheme.id;
    const previous = active;
    preference = choice;
    active = choice === 'system' ? (system?.matches ? byId['blue-hour'] : byId.light) : byId[choice];
    const palette = colors(active);
    const light = palette.light;
    const root = document.documentElement;
    root.setAttribute('data-theme', active.id);
    root.setAttribute('data-theme-mode', active.mode);
    if (root.style) {
      root.style.colorScheme = active.mode;
      root.style.backgroundColor = active.bg;
    }
    document.querySelector?.('meta[name="theme-color"]')?.setAttribute('content', active.bg);
    const favicon = document.querySelector?.('link[rel="icon"]');
    if (favicon) {
      const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${active.bg}"/><path fill="${active.accent}" d="M6 20h5v8H6zm8-9h5v15h-5zm8 3h5v10h-5z"/></svg>`;
      favicon.setAttribute('href', 'data:image/svg+xml,' + encodeURIComponent(icon));
    }
    const tokens = {
      bg: active.bg, surface: active.surface, panel: mix(active.surface, active.text, .026),
      toolbar: mix(active.surface, active.text, .045), popover: mix(active.surface, active.text, .075),
      raised: mix(active.surface, active.text, .065), 'surface-hover': mix(active.surface, active.text, .095),
      control: mix(active.surface, active.text, .075), 'control-hover': mix(active.surface, active.accent, .16),
      line: mix(active.surface, active.text, .13), 'panel-line': mix(active.surface, active.text, .20),
      'control-line': mix(active.surface, active.accent, .38), text: active.text, muted: active.muted,
      accent: active.accent, 'accent-hover': mix(active.accent, light ? '#14223C' : '#FFFFFF', .28),
      ink: light ? '#FFFFFF' : mix(active.bg, '#000000', .35), blue: active.secondary,
      amber: palette.delay, visited: active.visited, danger: palette.closure,
      'accent-rgb': rgb(active.accent).join(', '), 'blue-rgb': rgb(active.secondary).join(', '),
      'amber-rgb': rgb(palette.delay).join(', '), 'danger-rgb': rgb(palette.closure).join(', '),
      'map-bg': palette.mapBackground, 'map-wall': palette.wall
    };
    for (const [name, value] of Object.entries(tokens)) root.style?.setProperty?.('--mm-' + name, value);
    if (persist) try { localStorage.setItem(key, preference); } catch { /* Offline and private browsing can deny storage. */ }
    updatePicker();
    if (active !== previous) for (const listener of listeners) listener(active);
    return active;
  }

  function openPicker() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'mm-theme-dialog';
      dialog.setAttribute('aria-labelledby', 'mm-theme-title');
      dialog.innerHTML = `
        <header class="mm-theme-header"><div><h2 id="mm-theme-title">Appearance</h2><p>Selected theme <strong data-theme-current></strong></p></div><button type="button" class="mm-theme-close" data-theme-close aria-label="Close theme picker">×</button></header>
        <div class="mm-theme-grid">${options.map(theme => `
          <button type="button" class="mm-theme-choice" data-theme-choice="${theme.id}" aria-pressed="false" style="--sample-bg:${theme.bg};--sample-panel:${theme.surface};--sample-text:${theme.text};--sample-accent:${theme.accent}">
            <span class="mm-theme-sample" aria-hidden="true"><i></i><b></b><b></b><em></em></span>
            <span class="mm-theme-name">${theme.name}</span><small>${theme.detail}</small>
          </button>`).join('')}
        </div>
        <footer class="mm-theme-footer"><button type="button" class="mm-theme-system" data-theme-choice="system" aria-pressed="false">Follow system appearance</button><button type="button" class="mm-theme-done" data-theme-close>Done</button></footer>`;
      dialog.addEventListener('click', event => {
        const choice = event.target.closest('[data-theme-choice]');
        if (choice) apply(choice.getAttribute('data-theme-choice'));
        else if (event.target.closest('[data-theme-close]') || event.target === dialog) dialog.close();
      });
      dialog.addEventListener('keydown', event => event.stopPropagation());
      document.body.appendChild(dialog);
    }
    updatePicker();
    if (!dialog.open) dialog.showModal();
  }

  function restore() {
    if (restored || typeof document === 'undefined' || !document.documentElement) return;
    restored = true;
    if (typeof matchMedia === 'function') {
      system = matchMedia('(prefers-color-scheme: dark)');
      system.addEventListener?.('change', () => { if (preference === 'system') apply('system', false); });
    }
    let saved;
    try { saved = localStorage.getItem(key); } catch { /* Storage is optional. */ }
    apply(saved || defaultTheme.id, false);
    globalThis.addEventListener?.('storage', event => {
      if (event.key === key) apply(event.newValue || defaultTheme.id, false);
    });
  }

  function init(onChange) {
    restore();
    if (onChange) listeners.add(onChange);
    if (pickerBound) return;
    const trigger = document.getElementById('theme-picker');
    if (trigger) {
      trigger.addEventListener('click', openPicker);
      pickerBound = true;
    }
  }

  globalThis.MetroTheme = { init, apply, colors, mix, get active() { return active; }, get preference() { return preference; } };
  // The head script runs before styles, content, or the simulator loader can paint.
  restore();
})();
