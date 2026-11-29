// Rubik's Cube solver: Kociemba two-phase search, run in many orientations.
//
// Strategy
// --------
// The kit's two-phase solver (twophase.mjs, cube.mjs; MIT, see NOTICE) finds a
// first solution of at most 22 moves. This entry keeps searching for shorter
// ones, and it searches in several orientations of the same cube, because the
// two-phase coordinates are defined with respect to the U/D axis and a
// different axis (or the inverse cube) often yields a shorter solution for
// the same work. Every candidate is replayed on the original cube and only
// accepted when it really solves it.
//
// Work budget (deterministic, never the wall clock)
// -------------------------------------------------
// The whole set shares one pool of 140,000,000 search nodes on top of the
// first-solution searches. Each improvement attempt spends a fixed node
// budget, so two executions always do the same work and write the same bytes.
// Passes, in order:
//   0. First solution (unbounded nodes, as the kit baseline does) for every cube.
//   1. Core orientations — identity, R/L axis, F/B axis — plus the inverse
//      cube, 1,500,000 nodes each, only while the best is longer than 17.
//   2. The remaining 21 orientations, 1,000,000 nodes each, for the worst
//      cubes (21 moves or longer), worst first.
//   3. The inverse cube in the R/L and F/B orientations, 1,000,000 nodes
//      each, for cubes still at 20 moves or longer.
// A pass-3 cube that is still long is left at its best solution; every cube
// always has at least its first solution, so every instance is answered.
//
// On the practice set this scores about 701,000 against the house baseline's
// about 571,000 (lengths 16, 19, 18, 20, 19, 19, 20, 19, 20, 17).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { initTables, solve } from './twophase.mjs';
import { ROTS24, rotateFacelets, unrotateMoves, inverseCube, invertMoves, FACES } from './rotate.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const B_CORE = 1500000;
const B_EXTRA = 1000000;
const STOP_CORE = 17; // stop improving a cube once it is this short or shorter
const STOP_REST = 18; // stop the expensive passes once it is this short
const POOL_NODES = 140000000;

const byPi = new Map(ROTS24.map((rot, i) => [rot.pi, i]));
const IDX_ID = byPi.get('URFDLB');
const IDX_AXIS_R = byPi.get('RDFLUB'); // new U/D axis = old R/L
const IDX_AXIS_F = byPi.get('FRDBLU'); // new U/D axis = old F/B
const CORE = [IDX_ID, IDX_AXIS_R, IDX_AXIS_F];
const REST = ROTS24.map((_, i) => i).filter((i) => !CORE.includes(i));

let pool = POOL_NODES;

initTables();

const ids = readdirSync(I).sort();
const cubes = ids.map((id) => {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  return { id, facelets, cube: Cube.fromFacelets(facelets), best: null };
});

function consider(entry, cand, mapFn) {
  if (cand === null || cand === undefined) return;
  if (entry.best !== null && cand.length >= entry.best.length) return;
  const back = mapFn(cand);
  const chk = Cube.fromFacelets(entry.facelets);
  chk.apply(back);
  if (chk.isSolved()) entry.best = back;
}

// One improvement attempt on a relabeled version of the cube. `mapFn` turns
// moves found for the relabeled cube back into moves for the original cube.
function attempt(entry, relabeled, budget, mapFn) {
  if (entry.best === null || entry.best.length <= STOP_CORE) return;
  if (pool < budget) return;
  const relCube = Cube.fromFacelets(relabeled);
  if (relCube === null) return;
  const { moves, nodes } = solve(relCube, { maxLength: entry.best.length - 1, nodes: budget });
  pool -= nodes;
  consider(entry, moves, mapFn);
}

function attemptOriented(entry, rot, budget) {
  attempt(entry, rotateFacelets(entry.facelets, rot), budget, (mv) => unrotateMoves(mv, rot));
}

function attemptInverse(entry, rot, budget) {
  const invFacelets = inverseCube(entry.cube).toFacelets();
  if (rot === null) {
    attempt(entry, invFacelets, budget, invertMoves);
  } else {
    attempt(entry, rotateFacelets(invFacelets, rot), budget, (mv) => invertMoves(unrotateMoves(mv, rot)));
  }
}

// Pass 0: a first solution for every cube, as the kit baseline does.
for (const entry of cubes) {
  if (entry.cube === null) continue;
  const { moves } = solve(entry.cube, { maxLength: 22, first: true });
  if (moves !== null) entry.best = moves;
}

// Pass 1: core orientations, then the inverse cube.
for (const entry of cubes) {
  if (entry.best === null) continue;
  for (const oi of CORE) attemptOriented(entry, ROTS24[oi], B_CORE);
  if (entry.best !== null && entry.best.length > STOP_CORE) attemptInverse(entry, null, B_CORE);
}

// Pass 2: the remaining orientations, worst cubes first, for cubes still at
// 21 moves or longer. (This runs before the inverse-axis pass: an inverse
// improvement to 20 would otherwise hide a cube that the remaining
// orientations could still take to 19.)
const worst = cubes
  .filter((e) => e.best !== null && e.best.length >= 21)
  .sort((a, b) => b.best.length - a.best.length || (a.id < b.id ? -1 : 1));
for (const entry of worst) {
  for (const oi of REST) {
    if (entry.best === null || entry.best.length <= STOP_REST) break;
    attemptOriented(entry, ROTS24[oi], B_EXTRA);
  }
}

// Pass 3: the inverse cube in the other two axis orientations, for cubes
// still at 20 moves or longer.
for (const entry of cubes) {
  if (entry.best === null || entry.best.length < 20) continue;
  for (const oi of [IDX_AXIS_R, IDX_AXIS_F]) {
    if (entry.best.length <= STOP_REST) break;
    attemptInverse(entry, ROTS24[oi], B_EXTRA);
  }
}

for (const entry of cubes) {
  mkdirSync(join(O, entry.id), { recursive: true });
  writeFileSync(
    join(O, entry.id, 'solution.txt'),
    (entry.best === null ? [] : entry.best.map(moveName)).join(' ') + '\n',
  );
}
