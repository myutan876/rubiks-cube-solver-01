// Whole-cube rotations and the inverse cube, written for this entry.
//
// A "rotation" here relabels the cube: the solver's two-phase coordinates are
// defined with respect to the U/D axis, so solving the same state with a
// different pair of opposite faces as U/D (and different spins about that
// axis) searches a different part of the space and often finds a shorter
// solution. There are 24 such relabelings, generated below as 3x3 signed
// permutation matrices from 90-degree turns about the U axis and the F axis.
//
// A sticker is identified by (cubie centre, outward face normal). A rotation
// R moves both; the relabeled facelet string is built by reading, for each
// new sticker position, the old sticker R^-1 maps it to, and renaming its
// colour letter by the face map of R. Colours are renamed (not kept), because
// facelet strings name faces by their centre colours. A move found on the
// relabeled cube maps back through the inverse face map.
//
// The inverse cube is also useful: a solution for the inverse state, run
// backwards with every move inverted, solves the original state, and the
// two-phase search behaves differently on it.

export const FACES = 'URFDLB';

const NORMAL = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];

/** Cubie-centre coordinates of the sticker at face f, row r, column c (0-based). */
function cubie(f, r, c) {
  switch (f) {
    case 0: return [c - 1, 1, r - 1]; // U
    case 1: return [1, 1 - r, 1 - c]; // R
    case 2: return [c - 1, 1 - r, 1]; // F
    case 3: return [c - 1, -1, 1 - r]; // D
    case 4: return [-1, 1 - r, c - 1]; // L
    case 5: return [1 - c, 1 - r, -1]; // B
    default: throw new Error('bad face');
  }
}

/** (face, row, column) of the sticker on cubie (x, y, z) with outward normal n. */
function locate(x, y, z, n) {
  const f = NORMAL.findIndex((v) => v[0] === n[0] && v[1] === n[1] && v[2] === n[2]);
  let r;
  let c;
  switch (f) {
    case 0: r = z + 1; c = x + 1; break;
    case 1: r = 1 - y; c = 1 - z; break;
    case 2: r = 1 - y; c = x + 1; break;
    case 3: r = 1 - z; c = x + 1; break;
    case 4: r = 1 - y; c = z + 1; break;
    case 5: r = 1 - y; c = 1 - x; break;
    default: throw new Error('bad normal');
  }
  return [f, r, c];
}

const matApply = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const matMul = (A, B) => A.map((row) => [0, 1, 2].map((j) => row[0] * B[0][j] + row[1] * B[1][j] + row[2] * B[2][j]));
const matInv = (M) => [[M[0][0], M[1][0], M[2][0]], [M[0][1], M[1][1], M[2][1]], [M[0][2], M[1][2], M[2][2]]];
const matKey = (M) => JSON.stringify(M);
const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const ROT_Y = [[0, 0, -1], [0, 1, 0], [1, 0, 0]]; // 90 degrees about the U axis: R -> F
const ROT_Z = [[0, 1, 0], [-1, 0, 0], [0, 0, 1]]; // 90 degrees about the F axis: U -> R

function faceOfDir(d) {
  return NORMAL.findIndex((v) => v[0] === d[0] && v[1] === d[1] && v[2] === d[2]);
}

/** The 24 rotations of the cube, identity first, in breadth-first generator order. */
export const ROTS24 = (() => {
  const seen = new Map();
  const queue = [I3];
  seen.set(matKey(I3), I3);
  while (queue.length > 0) {
    const M = queue.shift();
    for (const G of [ROT_Y, ROT_Z]) {
      const N = matMul(G, M);
      if (!seen.has(matKey(N))) {
        seen.set(matKey(N), N);
        queue.push(N);
      }
    }
  }
  return [...seen.values()].map((M) => {
    const Mi = matInv(M);
    let pi = '';
    for (let f = 0; f < 6; f++) pi += FACES[faceOfDir(matApply(M, NORMAL[f]))];
    const invPi = {};
    for (let i = 0; i < 6; i++) invPi[pi[i]] = FACES[i];
    return { M, Mi, pi, invPi };
  });
})();

/** The facelet string of the cube relabeled by rotation `rot`. */
export function rotateFacelets(s, rot) {
  const out = new Array(54);
  for (let f = 0; f < 6; f++) {
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const [x, y, z] = cubie(f, r, c);
        const [ox, oy, oz] = matApply(rot.Mi, [x, y, z]);
        const on = matApply(rot.Mi, NORMAL[f]);
        const [of, orr, oc] = locate(ox, oy, oz, on);
        out[f * 9 + r * 3 + c] = rot.pi[FACES.indexOf(s[of * 9 + orr * 3 + oc])];
      }
    }
  }
  return out.join('');
}

/** Moves of the relabeled cube mapped back to moves of the original cube. */
export function unrotateMoves(moves, rot) {
  return moves.map((m) => FACES.indexOf(rot.invPi[FACES[(m / 3) | 0]]) * 3 + (m % 3));
}

/** The inverse of a Cube (cp/co/ep/eo), as a fresh Cube of the same class. */
export function inverseCube(cube) {
  const inv = new cube.constructor();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = (2 - cube.eo[i]) % 2;
  }
  return inv;
}

/** The move list that undoes `moves`: reversed order, every move inverted. */
export function invertMoves(moves) {
  return moves.slice().reverse().map((m) => (m % 3 === 1 ? m : m - (m % 3) + (2 - (m % 3))));
}
