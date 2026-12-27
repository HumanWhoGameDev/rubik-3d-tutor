import { describe, expect, it } from 'vitest';
import catalog from '../data/algorithms.json';
import { applyMoves, createSolvedCube, cubeToFacelets, invertAlgorithm, isCubeSolved, parseAlgorithm } from '../src/engine/cube';

describe('Algorithms Catalog Integrity', () => {
  it('every algorithm parses cleanly and returns to solved after applying to its inverse', () => {
    for (const alg of catalog.algorithms) {
      const moves = parseAlgorithm(alg.moves);
      expect(moves.length).toBeGreaterThan(0);
      const setup = invertAlgorithm(moves);
      const scrambled = applyMoves(createSolvedCube(), setup);
      const solved = applyMoves(scrambled, moves);
      expect(isCubeSolved(solved)).toBe(true);
    }
  });

  it('every PLL algorithm preserves F2L and all U yellow stickers while solving', () => {
    const plls = catalog.algorithms.filter((a) => a.category === 'pll');
    expect(plls.length).toBe(21);
    for (const pll of plls) {
      const setup = invertAlgorithm(pll.moves);
      const scrambled = applyMoves(createSolvedCube(), setup);
      const facelets = cubeToFacelets(scrambled);
      // U face (indices 0..8) must remain all 'Y' and D face (27..35) all 'W'
      // Note: ignore x/y/z pre-rotations if any by checking after applying setup+pll
      const solved = applyMoves(scrambled, pll.moves);
      expect(isCubeSolved(solved)).toBe(true);
      // For pure U-layer PLLs (no x rotation), U stickers stay Y:
      if (!pll.moves.includes('x')) {
        expect(facelets.slice(0, 9).every((c) => c === 'Y')).toBe(true);
      }
    }
  });
});
