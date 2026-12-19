/* The same Downtown street plan and traffic snapshots power both simulators. */
(() => {
  'use strict';
  const preset = 'rush-hour';
  const size = 30;
  const blockMeters = 75;
  const avenueSpeed = 50;
  const localSpeed = 30;
  const secondsPerCost = blockMeters * 3.6 / avenueSpeed;
  const avenue = 14;
  const streetRows = [5, 10, avenue, 18, 24];
  const streetColumns = [3, 8, 14, 21, 26];
  const start = { r: avenue, c: 3 };
  const goal = { r: avenue, c: 26 };
  const colors = Object.freeze({
    asphalt: '#333A40', concrete: '#B8B4AA', brick: '#8B6455', foliage: '#52654A',
    streetlight: '#FFC689', route: '#A7C7FF', routeGlow: '#DDEBFF', routeEdge: '#344E81',
    visited: '#547CAF', delay: '#E9B77A', closure: '#E99787'
  });
  const phases = Object.freeze({
    clear: { label: '15:45 · Clear', queues: [0, 0], description: 'Central Avenue is moving freely.' },
    building: { label: '16:30 · Building', queues: [5, 7], description: 'Queues are forming at the two Central Avenue signals.' },
    peak: { label: '17:15 · Peak', queues: [29, 36], description: 'Signal queues slow Central Avenue. Longer side streets can be faster.' }
  });
  const signals = [
    { c: 14, approach: 5, wait: 6 },
    { c: 21, approach: 6, wait: 8 }
  ];
  const isPhase = value => Object.hasOwn(phases, value);
  const isStreet = (r, c) => (streetRows.includes(r) && c >= start.c && c <= goal.c)
    || (streetColumns.includes(c) && r >= streetRows[0] && r <= streetRows.at(-1));
  const isSignal = (r, c) => r === avenue && signals.some(signal => signal.c === c);

  function queueAt(r, c, phase) {
    if (r !== avenue || !isPhase(phase)) return 0;
    for (const [i, signal] of signals.entries()) {
      const blocksBack = signal.c - c;
      if (blocksBack < 1 || blocksBack > signal.approach) continue;
      // Each block holds up to six queued vehicles in the simulation snapshot.
      return Math.max(0, Math.min(6, phases[phase].queues[i] - (blocksBack - 1) * 6));
    }
    return 0;
  }

  function delayAt(r, c, phase) {
    const signal = r === avenue && signals.find(item => item.c === c);
    return (signal ? signal.wait : 0) + queueAt(r, c, phase) * 3.6;
  }

  function costAt(r, c, phase, terrainMultiplier = 1) {
    const travelSeconds = blockMeters * 3.6 / (r === avenue ? avenueSpeed : localSpeed);
    return (travelSeconds * terrainMultiplier + delayAt(r, c, phase)) / secondsPerCost;
  }

  function summary(cost, blocks) {
    const seconds = Math.round(cost * secondsPerCost);
    const distance = Math.round(blocks * blockMeters);
    const distanceLabel = distance < 1000 ? distance + ' m' : (distance / 1000).toFixed(2) + ' km';
    return distanceLabel + ' · ETA ' + Math.floor(seconds / 60) + ' min ' + String(seconds % 60).padStart(2, '0') + ' s';
  }

  const distance = (path, position) => path.slice(1).reduce((sum, node, i) => {
    const from = position(path[i]), to = position(node);
    return sum + Math.hypot(to.r - from.r, to.c - from.c);
  }, 0);
  const scenario = Object.freeze({
    preset, size, start, goal, avenue, colors, phases, isPhase, isStreet, isSignal,
    costAt, delayAt, queueAt, summary, distance
  });
  globalThis.MetroRushHour = scenario;
})();
