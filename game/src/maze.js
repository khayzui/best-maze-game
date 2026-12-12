// Maze generation and pathfinding. Mazes are cell grids: each cell knows
// which of its four walls stand. Three generators give the seven chambers
// three different characters (long winding corridors, many short branches,
// even grids), then a braid pass knocks out a few walls so a run has loops
// to escape through instead of only dead ends.

export const DIR = [
  { dx: 0, dy: -1, wall: 0, opposite: 2 }, // north
  { dx: 1, dy: 0, wall: 1, opposite: 3 }, // east
  { dx: 0, dy: 1, wall: 2, opposite: 0 }, // south
  { dx: -1, dy: 0, wall: 3, opposite: 1 }, // west
];

function blankGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      cells.push({ x, y, walls: [true, true, true, true], visited: false });
    }
  }
  return cells;
}

function at(cells, cols, x, y) {
  return cells[y * cols + x];
}

function carve(cells, cols, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  for (const d of DIR) {
    if (d.dx === dx && d.dy === dy) {
      a.walls[d.wall] = false;
      b.walls[d.opposite] = false;
    }
  }
}

function neighbours(cells, cols, rows, cell) {
  const out = [];
  for (const d of DIR) {
    const nx = cell.x + d.dx;
    const ny = cell.y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows) out.push(at(cells, cols, nx, ny));
  }
  return out;
}

/** Recursive backtracker: long winding corridors, few branches. */
function genBacktracker(cells, cols, rows, random) {
  const stack = [at(cells, cols, 0, 0)];
  stack[0].visited = true;
  while (stack.length > 0) {
    const current = stack[stack.length - 1];
    const options = neighbours(cells, cols, rows, current).filter((c) => !c.visited);
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(random() * options.length)];
    carve(cells, cols, current, next);
    next.visited = true;
    stack.push(next);
  }
}

/** Prim's algorithm: many short branches, a bushier maze. */
function genPrim(cells, cols, rows, random) {
  const start = at(cells, cols, Math.floor(random() * cols), Math.floor(random() * rows));
  start.visited = true;
  const frontier = neighbours(cells, cols, rows, start);
  while (frontier.length > 0) {
    const i = Math.floor(random() * frontier.length);
    const cell = frontier.splice(i, 1)[0];
    if (cell.visited) continue;
    const inside = neighbours(cells, cols, rows, cell).filter((c) => c.visited);
    if (inside.length === 0) continue;
    carve(cells, cols, cell, inside[Math.floor(random() * inside.length)]);
    cell.visited = true;
    for (const n of neighbours(cells, cols, rows, cell)) if (!n.visited) frontier.push(n);
  }
}

/** Kruskal's algorithm: an even, regular maze with no long runs. */
function genKruskal(cells, cols, rows, random) {
  const parent = cells.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const edges = [];
  for (const cell of cells) {
    for (const d of [DIR[1], DIR[2]]) {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      if (nx < cols && ny < rows) edges.push([cell, at(cells, cols, nx, ny)]);
    }
  }
  for (let i = edges.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [edges[i], edges[j]] = [edges[j], edges[i]];
  }
  for (const [a, b] of edges) {
    const ra = find(a.y * cols + a.x);
    const rb = find(b.y * cols + b.x);
    if (ra !== rb) {
      parent[ra] = rb;
      carve(cells, cols, a, b);
    }
  }
}

/** Knock out a share of dead-end walls so the maze gains loops. */
function braid(cells, cols, rows, random, share) {
  for (const cell of cells) {
    const standing = cell.walls.filter(Boolean).length;
    if (standing < 3 || random() > share) continue;
    const options = DIR.filter((d) => {
      const nx = cell.x + d.dx;
      const ny = cell.y + d.dy;
      return cell.walls[d.wall] && nx >= 0 && ny >= 0 && nx < cols && ny < rows;
    });
    if (options.length === 0) continue;
    const d = options[Math.floor(random() * options.length)];
    carve(cells, cols, cell, at(cells, cols, cell.x + d.dx, cell.y + d.dy));
  }
}

/** Open passages out of a cell: the neighbours reachable without a wall. */
export function openNeighbours(maze, cell) {
  const out = [];
  for (const d of DIR) {
    if (cell.walls[d.wall]) continue;
    const nx = cell.x + d.dx;
    const ny = cell.y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) {
      out.push(maze.cells[ny * maze.cols + nx]);
    }
  }
  return out;
}

/** Breadth-first distances from a cell, plus the parent chain for paths. */
export function bfs(maze, from) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const parent = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[from.y * maze.cols + from.x] = 0;
  for (let head = 0; head < queue.length; head += 1) {
    const cell = queue[head];
    for (const next of openNeighbours(maze, cell)) {
      const i = next.y * maze.cols + next.x;
      if (dist[i] !== -1) continue;
      dist[i] = dist[cell.y * maze.cols + cell.x] + 1;
      parent[i] = cell.y * maze.cols + cell.x;
      queue.push(next);
    }
  }
  return { dist, parent };
}

/** A* path between two cells as a list of cells (start excluded), or null. */
export function findPath(maze, from, to) {
  const cols = maze.cols;
  const goal = to.y * cols + to.x;
  const start = from.y * cols + from.x;
  if (start === goal) return [];
  const g = new Float64Array(cols * maze.rows).fill(Infinity);
  const parent = new Int32Array(cols * maze.rows).fill(-1);
  const closed = new Uint8Array(cols * maze.rows);
  const h = (i) => Math.abs((i % cols) - to.x) + Math.abs(Math.floor(i / cols) - to.y);
  const open = [start];
  g[start] = 0;
  while (open.length > 0) {
    let best = 0;
    for (let i = 1; i < open.length; i += 1) {
      if (g[open[i]] + h(open[i]) < g[open[best]] + h(open[best])) best = i;
    }
    const current = open.splice(best, 1)[0];
    if (current === goal) break;
    if (closed[current]) continue;
    closed[current] = 1;
    const cell = maze.cells[current];
    for (const next of openNeighbours(maze, cell)) {
      const i = next.y * cols + next.x;
      if (g[current] + 1 < g[i]) {
        g[i] = g[current] + 1;
        parent[i] = current;
        open.push(i);
      }
    }
  }
  if (parent[goal] === -1 && goal !== start) return null;
  const path = [];
  for (let i = goal; i !== start; i = parent[i]) path.push(maze.cells[i]);
  return path.reverse();
}

/**
 * Build one chamber: generate, braid, then place the exit at the farthest
 * cell from the start, keys at far dead ends, coins and lanterns spread by
 * distance, and guardians far from the start. Everything placed is
 * reachable by construction (one connected maze), and the solution length
 * (start -> keys -> exit) sets honest par values.
 */
export function buildMaze(level, random) {
  const { cols, rows } = level;
  const cells = blankGrid(cols, rows);
  if (level.algo === 'prim') genPrim(cells, cols, rows, random);
  else if (level.algo === 'kruskal') genKruskal(cells, cols, rows, random);
  else genBacktracker(cells, cols, rows, random);
  braid(cells, cols, rows, random, level.braid);
  const maze = { cols, rows, cells };

  const start = at(cells, cols, 0, rows - 1);
  const { dist } = bfs(maze, start);
  let exit = start;
  for (const cell of cells) {
    if (dist[cell.y * cols + cell.x] > dist[exit.y * cols + exit.x]) exit = cell;
  }

  const deadEnds = cells
    .filter((c) => c !== start && c !== exit && c.walls.filter(Boolean).length === 3)
    .sort((a, b) => dist[b.y * cols + b.x] - dist[a.y * cols + a.x]);
  const used = new Set([start.y * cols + start.x, exit.y * cols + exit.x]);
  const take = (pool) => {
    for (const c of pool) {
      const i = c.y * cols + c.x;
      if (!used.has(i)) {
        used.add(i);
        return c;
      }
    }
    return null;
  };

  const keys = [];
  for (let k = 0; k < level.keys; k += 1) {
    const key = take(deadEnds) ?? take([...cells].sort((a, b) => dist[b.y * cols + b.x] - dist[a.y * cols + a.x]));
    if (key) keys.push(key);
  }

  // Coins and lanterns: shuffled mid-to-far cells, spread apart.
  const spread = cells
    .filter((c) => dist[c.y * cols + c.x] >= 4)
    .sort(() => random() - 0.5);
  const coins = [];
  for (let k = 0; k < level.coins; k += 1) {
    const coin = take(spread.filter((c) => coins.every((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) >= 3)));
    if (coin) coins.push(coin);
  }
  const lanterns = [];
  for (let k = 0; k < level.lanterns; k += 1) {
    const lantern = take(spread);
    if (lantern) lanterns.push(lantern);
  }

  const guardSpawns = [];
  const far = [...cells].sort((a, b) => dist[b.y * cols + b.x] - dist[a.y * cols + a.x]);
  for (let k = 0; k < level.guards; k += 1) {
    const spawn = take(far.filter((c) => guardSpawns.every((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) >= 5)));
    if (spawn) guardSpawns.push(spawn);
  }

  // The honest solution: start -> each key (nearest first) -> exit.
  let solutionSteps = 0;
  let cursor = start;
  const remaining = [...keys];
  while (remaining.length > 0) {
    remaining.sort((a, b) => (findPath(maze, cursor, a)?.length ?? 1e9) - (findPath(maze, cursor, b)?.length ?? 1e9));
    const next = remaining.shift();
    solutionSteps += findPath(maze, cursor, next)?.length ?? 0;
    cursor = next;
  }
  solutionSteps += findPath(maze, cursor, exit)?.length ?? 0;

  return { ...maze, start, exit, keys, coins, lanterns, guardSpawns, solutionSteps };
}
