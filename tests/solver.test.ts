import { describe, expect, it } from 'vitest';
import {
  applyMoves,
  createSolvedCube,
  cubeToFacelets,
  faceletsToCube,
  generateRandomScramble,
  isCubeSolved,
} from '../src/engine/cube';
import { solveBeginnerLayerByLayer } from '../src/engine/beginnerSolver';
import { solveOptimalSync } from '../src/engine/optimalSolver';

describe('7-Stage Beginner Layer-by-Layer Solver', () => {
  it('returns empty steps when cube is already solved', () => {
    const res = solveBeginnerLayerByLayer(createSolvedCube());
    expect(res.alreadySolved).toBe(true);
    expect(res.steps).toHaveLength(0);
  });

  it('solves 200 random scrambles 100% accurately', () => {
    for (let i = 0; i < 200; i++) {
      const scramble = generateRandomScramble(25);
      const scrambled = applyMoves(createSolvedCube(), scramble);
      const res = solveBeginnerLayerByLayer(scrambled);
      expect(res.alreadySolved).toBe(false);
      expect(res.steps.length).toBeGreaterThan(0);

      const finalCube = applyMoves(
        scrambled,
        res.steps.map((s) => s.move)
      );
      expect(isCubeSolved(finalCube)).toBe(true);
    }
  });

  it('solves cubes entered with White on Top (WCA orientation)', () => {
    const wcaSolved = createSolvedCube({
      U: 'W',
      D: 'Y',
      F: 'G',
      R: 'R',
      B: 'B',
      L: 'O',
    });
    const scrambled = applyMoves(wcaSolved, generateRandomScramble(20));
    const rebuilt = faceletsToCube(cubeToFacelets(scrambled));
    const res = solveBeginnerLayerByLayer(rebuilt);
    const solved = applyMoves(
      rebuilt,
      res.steps.map((s) => s.move)
    );
    expect(isCubeSolved(solved)).toBe(true);
  });
});

describe('Optimal Kociemba Two-Phase Solver', () => {
  it('solves random scrambles within <= 24 moves', () => {
    for (let i = 0; i < 10; i++) {
      const scramble = generateRandomScramble(22);
      const scrambled = applyMoves(createSolvedCube(), scramble);
      const res = solveOptimalSync(scrambled);
      expect(res.steps.length).toBeLessThanOrEqual(24);
      const solved = applyMoves(
        scrambled,
        res.steps.map((s) => s.move)
      );
      expect(isCubeSolved(solved)).toBe(true);
    }
  });
});
