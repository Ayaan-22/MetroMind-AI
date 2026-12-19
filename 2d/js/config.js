import './rush-hour.js';

export const RushHour = globalThis.MetroRushHour;

export const COLS_INITIAL = 50;
export const ROWS_INITIAL = 30;
export const CELL_MIN = 8;
export const CELL_MAX = 28;
export const MAX_DELAY = 110;

export const EMPTY = 0;
export const WALL = 1;
export const START = 2;
export const GOAL = 3;
export const OPEN = 4;
export const CLOSED = 5;
export const PATH = 6;
export const HIGHWAY = 7;
export const TRAFFIC = 8;
export const MUD = 9;

export const TERRAIN_COST = {
  [HIGHWAY]: 0.5,
  [TRAFFIC]: 3.0,
  [MUD]: 10.0,
};

export function terrainCostAt(terrain, r, c) {
  const base = TERRAIN_COST[terrain[r]?.[c]] ?? 1;
  return terrain.trafficPhase ? RushHour.costAt(r, c, terrain.trafficPhase, base) : base;
}

export const TOAST_ICONS = {
  success: "✓",
  warn: "⚠",
  error: "✕",
  info: "ℹ",
};

export function getColors() {
  const theme = globalThis.MetroTheme;
  const palette = theme.colors();
  return {
    [EMPTY]: palette.road,
    [WALL]: palette.wall,
    wallStroke: theme.mix(palette.wall, palette.background, .45),
    [START]: palette.route,
    [GOAL]: palette.closure,
    [OPEN]: palette.delay + 'c9',
    frontierStroke: palette.delay + 'af',
    [CLOSED]: palette.visited + (palette.light ? '85' : 'a0'),
    closedStroke: palette.visited,
    [PATH]: palette.route,
    [HIGHWAY]: theme.mix(palette.road, palette.route, .25),
    highwayStroke: theme.mix(palette.road, palette.route, .55),
    [TRAFFIC]: theme.mix(palette.road, palette.delay, .36),
    trafficStroke: palette.delay,
    [MUD]: theme.mix(palette.road, '#846D59', .32),
    mudStroke: '#9B826E',
    grid: palette.grid,
    gridStroke: palette.text + '20',
    pathLine: palette.route + 'F2',
    routeGlow: palette.routeGlow,
    delay: palette.delay
  };
}

export const PORTRAIT_CONFIGS = {
  dstarlite: {
    label: "D* LITE",
    col: "#e9b77a",
    col2: "#a7c7ff",
    style: "bidir",
  },
  astar: {
    label: "A* SEARCH",
    col: "#a7c7ff",
    col2: "#8eaccf",
    style: "wave",
  },
  dijkstra: {
    label: "DIJKSTRA",
    col: "#8eaccf",
    col2: "#b5a2dd",
    style: "rings",
  },
  greedy: {
    label: "GREEDY BFS",
    col: "#e9b77a",
    col2: "#dba7bf",
    style: "arrow",
  },
  bfs: {
    label: "BREADTH-FIRST",
    col: "#8eaccf",
    col2: "#a7c7ff",
    style: "layers",
  },
  dfs: {
    label: "DEPTH-FIRST",
    col: "#b5a2dd",
    col2: "#dba7bf",
    style: "spiral",
  },
  bidirectional: {
    label: "BIDIR. A*",
    col: "#a7c7ff",
    col2: "#dba7bf",
    style: "bidir",
  },
  jps: {
    label: "JUMP PT SEARCH",
    col: "#a7c7ff",
    col2: "#e9b77a",
    style: "jump",
  },
  thetastar: {
    label: "THETA*",
    col: "#b5a2dd",
    col2: "#8eaccf",
    style: "angle",
  },
};
