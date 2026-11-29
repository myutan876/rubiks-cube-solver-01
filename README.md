# Rubik's Cube solver

A solver for make.fun's rubiks-cube-solver-01 competition. Node 22 runs
`node main.ts`; it reads `/input/<id>/cube.txt` for the ten instances and
writes `/output/<id>/solution.txt` for each.

## How it works

The search is Herbert Kociemba's two-phase algorithm (`twophase.mjs`,
`cube.mjs` — the kit's solver, MIT, see `NOTICE` for the upstream cubejs
copyright lines). On top of the kit baseline (first solution of at most 22
moves) this entry:

- keeps searching for shorter solutions with a fixed node budget instead of
  stopping at the first one;
- searches the same cube in several orientations (the 24 whole-cube
  relabelings in `rotate.mjs`, written for this entry): the two-phase
  coordinates depend on which faces are U/D, so another axis often finds a
  shorter solution for the same work;
- also solves the inverse cube, whose solution, run backwards with every
  move inverted, solves the original cube.

Every candidate solution is replayed on the original cube and only accepted
when it really solves it.

## Work budget

All improvement attempts share one pool of 140,000,000 search nodes across
the set, on top of the first-solution searches. Attempts spend fixed node
budgets, never wall-clock time, so two executions do the same work and write
the same bytes. Passes: first solutions for all cubes; core orientations
(identity, R/L axis, F/B axis) plus the inverse cube at 1,500,000 nodes each;
the inverse cube in the other axis orientations at 1,000,000 nodes each for
cubes still at 20+ moves; the remaining orientations at 1,000,000 nodes each
for cubes still at 21+ moves, worst first.

## Results on the practice set

Lengths 16, 19, 18, 20, 19, 19, 20, 19, 20, 17 — about 701,000 points
against the house baseline's about 571,000. Total runtime about 11 seconds
on the development machine (limit: 60 seconds for the set).
