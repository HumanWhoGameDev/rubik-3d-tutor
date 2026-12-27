import { describe, expect, it } from 'vitest';
import {
  applyMoves,
  createSolvedCube,
  cubeToFacelets,
  describeMoveTh,
  faceletsToCube,
  generateRandomScramble,
  invertAlgorithm,
  isCubeSolved,
} from '../src/engine/cube';
import { validateFacelets } from '../src/engine/validator';

describe('3x3 Cube Model & Validator', () => {
  it('round-trips solved cube <-> 54 facelets cleanly', () => {
    const cube = createSolvedCube();
    const facelets = cubeToFacelets(cube);
    expect(facelets).toHaveLength(54);
    const rebuilt = faceletsToCube(facelets);
    expect(isCubeSolved(rebuilt)).toBe(true);
    expect(validateFacelets(facelets).valid).toBe(true);
  });

  it('satisfies order 4 for single quarter turns and order 2 for double turns', () => {
    const moves = ['R', "R'", 'L', 'U', 'D', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z', 'r', 'f'];
    for (const m of moves) {
      let c = createSolvedCube();
      c = applyMoves(c, [m, m, m, m]);
      expect(isCubeSolved(c)).toBe(true);
    }
    const doubles = ['R2', 'L2', 'U2', 'D2', 'F2', 'B2', 'M2'];
    for (const m of doubles) {
      let c = createSolvedCube();
      c = applyMoves(c, [m, m]);
      expect(isCubeSolved(c)).toBe(true);
    }
  });

  it('inverts random scrambles accurately', () => {
    for (let i = 0; i < 30; i++) {
      const scramble = generateRandomScramble(20);
      const scrambled = applyMoves(createSolvedCube(), scramble);
      expect(isCubeSolved(scrambled)).toBe(false);
      const restored = applyMoves(scrambled, invertAlgorithm(scramble));
      expect(isCubeSolved(restored)).toBe(true);
      expect(validateFacelets(cubeToFacelets(scrambled)).valid).toBe(true);
    }
  });

  it('rejects corner twist, edge flip, and parity errors with Thai explanations', () => {
    // 1. Corner twist: swap URF (index 8) and RUF (index 9) and F (index 20)
    const base = cubeToFacelets(createSolvedCube());
    const twisted = [...base];
    const tmp = twisted[8];
    twisted[8] = twisted[9];
    twisted[9] = twisted[20];
    twisted[20] = tmp;
    const resTwist = validateFacelets(twisted);
    expect(resTwist.valid).toBe(false);
    expect(resTwist.detailTh).toContain('Corner Twist');

    // 2. Edge flip: flip UF (7 <-> 19)
    const flipped = [...base];
    [flipped[7], flipped[19]] = [flipped[19], flipped[7]];
    const resFlip = validateFacelets(flipped);
    expect(resFlip.valid).toBe(false);
    expect(resFlip.detailTh).toContain('Edge Flip');

    // 3. Permutation parity error: swap two corners URF and UFL preserving orientations
    const parity = [...base];
    [parity[8], parity[6]] = [parity[6], parity[8]];
    [parity[9], parity[18]] = [parity[18], parity[9]];
    [parity[20], parity[38]] = [parity[38], parity[20]];
    const resParity = validateFacelets(parity);
    expect(resParity.valid).toBe(false);
    expect(resParity.detailTh).toContain('Parity');
  });

  it('generates clean Thai descriptions without duplicate prefixes for all move notations', () => {
    const allBases = ['R', 'L', 'U', 'D', 'F', 'B', 'M', 'E', 'S', 'x', 'y', 'z', 'r', 'l', 'u', 'd', 'f', 'b'];
    for (const base of allBases) {
      for (const suffix of ['', "'", '2', "2'"]) {
        const desc = describeMoveTh(`${base}${suffix}`);
        expect(desc).toBeTruthy();
        expect(desc).not.toContain('หมุนหมุน');
      }
    }
  });
});
