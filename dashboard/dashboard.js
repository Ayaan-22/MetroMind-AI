(() => {
  'use strict';

  const byId = id => document.getElementById(id);
  const { Grid, SearchSession, algorithms, terrain: terrainTypes, rushHour } = window.MetroEngine;
  const grid = new Grid(rushHour.size).generate(rushHour.preset);
  const gridCanvas = byId('grid-canvas');
  const gridContext = gridCanvas.getContext('2d');
  const cityCanvas = byId('city-canvas');
  const demoBar = byId('demo-bar');
  const algorithm = byId('demo-algorithm');
  const traffic = byId('demo-traffic');
  const play = byId('demo-play');
  const note = byId('demo-note');
  const algorithmRows = byId('algorithm-rows');
  const motionButton = byId('city-motion');
  const lightingButton = byId('city-light');
  const compassButton = byId('city-north');
  const lightingModes = [
    { mode: 'dusk', label: 'Blue hour', icon: 'dusk' },
    { mode: 'night', label: 'Night', icon: 'moon' },
    { mode: 'day', label: 'Daylight', icon: 'sun' }
  ];
  const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(pointer: coarse)');
  const statusLabels = {
    preview: 'Route preview',
    running: 'Searching both views',
    paused: 'Search paused',
    complete: 'Route found',
    empty: 'No route found'
  };
  const countFormat = new Intl.NumberFormat();
  const costFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });

  let city = null;
  let session;
  let state = 'preview';
  let stepsPerSecond = 28;
  let totalSteps = 1;
  let lightingIndex = 0;
  let animationFrame = 0;
  let previousTime = 0;
  let budget = 0;
  let motionPaused = motionPreference.matches;
  let dragEnabled = false;
  let orbit = true;

  function drawGrid() {
    const context = gridContext;
    if (!context) return;
    const palette = MetroTheme.colors();
    const terrain = [palette.road, palette.wall, palette.visited, '#67563c', '#47424c'];
    const { width, height } = byId('grid-preview').getBoundingClientRect();
    if (!width || !height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelsWide = Math.round(width * ratio);
    const pixelsHigh = Math.round(height * ratio);
    if (gridCanvas.width !== pixelsWide || gridCanvas.height !== pixelsHigh) {
      gridCanvas.width = pixelsWide;
      gridCanvas.height = pixelsHigh;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = palette.surface;
    context.fillRect(0, 0, width, height);

    const tileHeight = Math.floor(Math.min((height - 31) / grid.size, (width - 42) / grid.size));
    if (tileHeight < 2) return;
    const tileWidth = Math.min((width - 47) / grid.size, tileHeight * 1.9);
    const spanX = tileWidth * grid.size;
    const spanY = tileHeight * grid.size;
    const left = Math.round((width - spanX) / 2) + 5;
    const top = Math.round((height - spanY) / 2) - 5;
    const x = index => left + (index % grid.size) * tileWidth;
    const y = index => top + Math.floor(index / grid.size) * tileHeight;

    context.beginPath();
    for (let line = (left % 24 + 24) % 24; line < width; line += 24) {
      context.moveTo(line + .5, 0);
      context.lineTo(line + .5, height);
    }
    for (let line = (top % 24 + 24) % 24; line < height; line += 24) {
      context.moveTo(0, line + .5);
      context.lineTo(width, line + .5);
    }
    context.lineWidth = 1;
    context.strokeStyle = palette.grid;
    context.stroke();

    context.fillStyle = palette.background;
    context.fillRect(left - 2, top - 2, spanX + 3, spanY + 3);
    for (let i = 0; i < grid.count; i++) {
      context.fillStyle = session.frontier.has(i) ? palette.delay : session.visited.has(i) ? palette.visited : terrain[grid.types[i]];
      context.fillRect(x(i), y(i), tileWidth - .75, tileHeight - .75);
      const queued = grid.queueVehicles(i);
      if (queued || grid.isTrafficSignal(i)) {
        context.fillStyle = queued ? palette.delay : rushHour.colors.streetlight;
        const width = Math.max(2, tileWidth * (queued || 2) / 8);
        context.fillRect(x(i) + (tileWidth - width) / 2, y(i) + tileHeight * .72, width, Math.max(1, tileHeight * .14));
      }
    }
    context.strokeStyle = palette.labelBorder;
    context.strokeRect(left - 1.5, top - 1.5, spanX + 2, spanY + 2);

    context.font = '10px Consolas, monospace';
    context.fillStyle = palette.muted;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let cell = 5; cell <= grid.size; cell += 5) {
      const offset = cell - .5;
      const label = String(cell).padStart(2, '0');
      context.fillText(label, left + offset * tileWidth, top + spanY + 11);
      context.fillText(label, left - 12, top + offset * tileHeight);
    }

    if (session.path) {
      context.beginPath();
      session.path.forEach((index, step) => {
        const centerX = x(index) + (tileWidth - .75) / 2;
        const centerY = y(index) + (tileHeight - .75) / 2;
        if (step) context.lineTo(centerX, centerY);
        else context.moveTo(centerX, centerY);
      });
      context.lineJoin = 'round';
      context.lineCap = 'round';
      context.lineWidth = Math.max(2.1, tileHeight * .37);
      context.strokeStyle = palette.route;
      context.shadowColor = palette.routeEdge;
      context.shadowBlur = 7;
      context.stroke();
      context.shadowBlur = 0;
    }

    for (const [index, color] of [[grid.start, palette.route], [grid.goal, palette.closure]]) {
      context.beginPath();
      context.arc(x(index) + (tileWidth - .75) / 2, y(index) + (tileHeight - .75) / 2, Math.max(3.2, tileHeight * .62), 0, Math.PI * 2);
      context.fillStyle = color;
      context.fill();
      context.strokeStyle = palette.background;
      context.stroke();
    }
  }

  function render() {
    drawGrid();
    city?.setSearch(session.visited, session.frontier, session.path);
    const progress = session.done ? 1 : Math.min(1, session.cursor / totalSteps);
    demoBar.style.setProperty('--route-progress', (progress * 100).toFixed(1) + '%');
    const visited = countFormat.format(session.visited.size);
    const result = session.path
      ? ' · ' + rushHour.summary(session.cost, rushHour.distance(session.path, node => ({ r: node / grid.size | 0, c: node % grid.size })))
      : '';
    byId('demo-count').textContent = visited + ' visited' + result;
  }

  function setState(next) {
    state = next;
    demoBar.dataset.state = next;
    const active = state === 'running';
    play.querySelector('use').setAttribute('href', active ? '#i-pause' : '#i-play');
    play.lastElementChild.textContent = active ? 'Pause search' : state === 'paused' ? 'Resume search' : 'Replay search';
    const message = active && (!city || !gridContext) ? (city ? 'Searching city' : 'Searching grid') : statusLabels[state];
    byId('demo-status').textContent = message;
  }

  function stop() {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    previousTime = 0;
    budget = 0;
  }

  function showPreview() {
    stop();
    session = new SearchSession(grid, algorithm.value).finish();
    totalSteps = Math.max(1, session.cursor);
    note.textContent = session.note;
    note.hidden = !session.note;
    for (const row of algorithmRows.rows) {
      if (row.dataset.algorithm === algorithm.value) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    }
    setState(session.path ? 'preview' : 'empty');
    render();
  }

  function updateTraffic() {
    if (grid.setTrafficPhase(traffic.value) && city) {
      city.setGrid(grid);
      applyLighting();
    }
    const phase = grid.trafficPhase;
    byId('demo-traffic-description').textContent = rushHour.phases[phase].description;
    byId('open-grid').href = 'metromind-2d.html?rush-hour=' + phase;
    byId('open-city').href = 'metromind-3d.html?rush-hour=' + phase;
    showPreview();
  }

  function tick(now) {
    budget += Math.min(.08, (now - (previousTime || now)) / 1000) * stepsPerSecond;
    previousTime = now;
    const steps = Math.floor(budget);
    if (steps) {
      budget -= steps;
      session.step(steps);
      render();
    }
    if (session.done) {
      stop();
      setState(session.path ? 'complete' : 'empty');
    } else {
      animationFrame = requestAnimationFrame(tick);
    }
  }

  function start(restart) {
    stop();
    if (restart) {
      if (session.done) stepsPerSecond = Math.max(28, Math.round(session.cursor / 4));
      session = new SearchSession(grid, algorithm.value);
      render();
    }
    setState('running');
    animationFrame = requestAnimationFrame(tick);
  }

  function toggleSearch() {
    if (state === 'running') {
      stop();
      setState('paused');
    } else {
      start(state !== 'paused');
    }
  }

  function setMotion(paused) {
    motionPaused = paused;
    motionButton.setAttribute('aria-pressed', String(paused));
    motionButton.title = paused ? 'Resume scene motion' : 'Pause scene motion';
    motionButton.querySelector('use').setAttribute('href', paused ? '#i-play' : '#i-pause');
    if (!city) return;
    city.reducedMotion = paused;
    city.controls.enableDamping = !paused;
    city.setOrbit(orbit && !paused);
  }

  function updateDrag() {
    if (!city) return;
    const enabled = !touch.matches || dragEnabled;
    city.controls.enabled = enabled;
    cityCanvas.style.touchAction = enabled ? 'none' : 'auto';
    byId('city-hint').hidden = touch.matches;
    const button = byId('city-drag');
    button.hidden = !touch.matches;
    button.textContent = dragEnabled ? 'Done orbiting' : 'Orbit city';
  }

  function showCitySnapshot() {
    city?.destroy();
    city = null;
    cityCanvas.hidden = true;
    byId('city-loading').hidden = true;
    byId('city-preview').setAttribute('aria-busy', 'false');
    const snapshot = byId('city-snapshot');
    if (!snapshot.getAttribute('src')) snapshot.src = snapshot.dataset.src;
    snapshot.hidden = false;
    byId('city-tools').hidden = true;
    byId('city-snapshot-label').hidden = false;
    updateDemoAvailability();
    if (!gridContext) stop();
    if (session) setState(state);
  }

  function updateDemoAvailability() {
    demoBar.hidden = !gridContext && !city;
  }

  function updateCompass() {
    const bearing = city?.getBearing();
    if (Number.isFinite(bearing)) compassButton.style.setProperty('--north-rotation', -bearing + 'deg');
  }

  function applyLighting() {
    if (!city) return;
    const lighting = lightingModes[lightingIndex];
    city.setMode(lighting.mode);
    const next = lightingModes[(lightingIndex + 1) % lightingModes.length].label;
    lightingButton.querySelector('use').setAttribute('href', '#i-' + lighting.icon);
    lightingButton.title = lighting.label + ' · Switch to ' + next;
    lightingButton.setAttribute('aria-label', lighting.label + ' lighting. Switch to ' + next + '.');
  }

  function resizeCity() {
    if (!city) return;
    const { clientWidth: width, clientHeight: height } = byId('city-preview');
    if (!width || !height) return;
    city.camera.zoom = width >= 560 ? 1.22 : 1.02;
    if (width !== city.width || height !== city.height) city.resize(width, height);
    else city.camera.updateProjectionMatrix();
  }

  function initCity() {
    cityCanvas.hidden = false;
    try {
      city = new window.MetroCity(cityCanvas);
      city.setParticles(false);
      city.setLandscape(false);
      city.setTraffic(true);
      city.setGrid(grid);
      city.setLayer('search');
      city.gridLines.material.opacity = .15;
      city.sun.position.set(-24, 28, 12);
      applyLighting();
      city.setTool('view');
      city.controls.enableZoom = false;
      city.controls.autoRotateSpeed = .26;
      city.controls.addEventListener('change', updateCompass);
      city.controls.addEventListener('start', () => {
        orbit = false;
        city.setOrbit(false);
      });
      resizeCity();
      city.fitCity();
      city.fitCamera('isometric', false);
      updateCompass();
      setMotion(motionPaused);
      updateDrag();
      city.setSearch(session.visited, session.frontier, session.path);
      // The loading overlay stays on top until a frame with the selected theme
      // and current route has actually been rendered.
      city.renderer.render(city.scene, city.camera);
      byId('city-loading').hidden = true;
      byId('city-preview').setAttribute('aria-busy', 'false');
      byId('city-snapshot').hidden = true;
      byId('city-tools').hidden = false;
    } catch {
      showCitySnapshot();
    }
  }

  function addDetail(list, name, description) {
    const row = document.createElement('div');
    const title = document.createElement('dt');
    const detail = document.createElement('dd');
    title.textContent = name;
    detail.textContent = description;
    row.append(title, detail);
    list.append(row);
  }

  for (const [key, { name }] of Object.entries(algorithms)) {
    if (key !== 'astar') algorithm.add(new Option(name, key));
  }
  const terrainList = byId('terrain-list');
  for (const { name, cost } of terrainTypes) {
    addDetail(terrainList, name, Number.isFinite(cost) ? costFormat.format(cost) + '×' : 'Blocked');
  }

  play.addEventListener('click', toggleSearch);
  traffic.addEventListener('change', updateTraffic);
  algorithm.addEventListener('change', () => {
    showPreview();
    if (!motionPreference.matches) start(true);
  });
  motionButton.addEventListener('click', () => {
    if (motionPaused) orbit = true;
    setMotion(!motionPaused);
  });
  lightingButton.addEventListener('click', () => {
    lightingIndex = (lightingIndex + 1) % lightingModes.length;
    applyLighting();
  });
  compassButton.addEventListener('click', () => {
    if (city?.resetNorth()) {
      orbit = false;
      updateCompass();
    }
  });
  byId('city-drag').addEventListener('click', () => {
    dragEnabled = !dragEnabled;
    updateDrag();
  });
  motionPreference.addEventListener('change', event => setMotion(event.matches));
  touch.addEventListener('change', updateDrag);
  cityCanvas.addEventListener('webglcontextlost', showCitySnapshot);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state === 'running') toggleSearch();
  });

  MetroTheme.init(() => {
    city?.applyTheme();
    drawGrid();
  });
  updateTraffic();
  if (gridContext) {
    gridCanvas.hidden = false;
    byId('grid-snapshot').hidden = true;
  } else {
    const snapshot = byId('grid-snapshot');
    snapshot.src = snapshot.dataset.src;
    snapshot.hidden = false;
  }
  byId('grid-loading').hidden = true;
  byId('grid-preview').setAttribute('aria-busy', 'false');
  initCity();
  updateDemoAvailability();
  window.MetroSelect?.init();
  const resize = new ResizeObserver(() => {
    drawGrid();
    resizeCity();
  });
  resize.observe(byId('grid-preview'));
  resize.observe(byId('city-preview'));
})();
