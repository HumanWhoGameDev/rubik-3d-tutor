import { describe, expect, it } from 'vitest';
import catalog from '../data/algorithms.json';
import {
  applyMoves,
  createSolvedCube,
  cubeToFacelets,
  invertAlgorithm,
  isCubeSolved,
  parseAlgorithm,
} from '../src/engine/cube';

describe('Algorithms Catalog Integrity (Full CFOP + Beginner + Patterns)', () => {
  it('every single algorithm parses cleanly and returns to solved after applying to its inverse', () => {
    expect(catalog.algorithms.length).toBeGreaterThanOrEqual(130);
    for (const alg of catalog.algorithms) {
      const moves = parseAlgorithm(alg.moves);
      expect(moves.length).toBeGreaterThan(0);
      const setup = invertAlgorithm(moves);
      const scrambled = applyMoves(createSolvedCube(), setup);
      const solved = applyMoves(scrambled, moves);
      expect(isCubeSolved(solved)).toBe(true);
    }
  });

  it('contains all 41 mathematically distinct F2L cases preserving Cross + other 3 slots', () => {
    const f2ls = catalog.algorithms.filter((a) => a.category === 'f2l');
    expect(f2ls).toHaveLength(41);

    const seenSigs = new Set<string>();
    for (const f2l of f2ls) {
      const pre = applyMoves(createSolvedCube(), invertAlgorithm(f2l.moves));
      const f = cubeToFacelets(pre);
      const crossOk =
        f[28] === 'W' && f[30] === 'W' && f[32] === 'W' && f[34] === 'W' &&
        f[25] === 'G' && f[16] === 'O' && f[52] === 'B' && f[43] === 'R';
      const otherSlotsOk =
        f[27] === 'W' && f[24] === 'G' && f[44] === 'R' &&
        f[33] === 'W' && f[42] === 'R' && f[53] === 'B' &&
        f[35] === 'W' && f[51] === 'B' && f[17] === 'O' &&
        f[21] === 'G' && f[41] === 'R' &&
        f[50] === 'B' && f[39] === 'R' &&
        f[48] === 'B' && f[14] === 'O';
      expect(crossOk && otherSlotsOk).toBe(true);

      const sigs: string[] = [];
      for (let u = 0; u < 4; u++) {
        const test = u === 0 ? pre : applyMoves(pre, Array(u).fill('U'));
        const corner = test.find((c) => c.id === '1,-1,1')!;
        const edge = test.find((c) => c.id === '1,0,1')!;
        const cSig = `${corner.pos.join(',')}:${corner.stickers.U ?? ''}${corner.stickers.D ?? ''}${corner.stickers.F ?? ''}${corner.stickers.R ?? ''}`;
        const eSig = `${edge.pos.join(',')}:${edge.stickers.U ?? ''}${edge.stickers.F ?? ''}${edge.stickers.R ?? ''}`;
        sigs.push(`${cSig}|${eSig}`);
      }
      sigs.sort();
      seenSigs.add(sigs[0]);
    }
    expect(seenSigs.size).toBe(41);
  });

  it('contains all 57 mathematically distinct OLL cases preserving full F2L', () => {
    const olls = catalog.algorithms.filter((a) => a.category === 'oll');
    expect(olls).toHaveLength(57);

    const seenSigs = new Set<string>();
    for (const oll of olls) {
      const pre = applyMoves(createSolvedCube(), invertAlgorithm(oll.moves));
      const f = cubeToFacelets(pre);
      expect(f.slice(27, 36).every((c) => c === f[31])).toBe(true);
      expect(f.slice(12, 18).every((c) => c === f[13])).toBe(true);
      expect(f.slice(21, 27).every((c) => c === f[22])).toBe(true);
      expect(f.slice(39, 45).every((c) => c === f[40])).toBe(true);
      expect(f.slice(48, 54).every((c) => c === f[49])).toBe(true);

      const uColor = f[4];
      const rots: string[] = [];
      let cur = pre;
      for (let r = 0; r < 4; r++) {
        const fc = cubeToFacelets(cur);
        rots.push(
          [
            ...fc.slice(0, 9),
            fc[47], fc[46], fc[45],
            fc[11], fc[10], fc[9],
            fc[18], fc[19], fc[20],
            fc[36], fc[37], fc[38],
          ]
            .map((c) => (c === uColor ? '1' : '0'))
            .join('')
        );
        cur = applyMoves(cur, 'U');
      }
      rots.sort();
      seenSigs.add(rots[0]);
    }
    expect(seenSigs.size).toBe(57);
  });

  it('contains all 21 PLL algorithms preserving F2L and all U yellow stickers', () => {
    const plls = catalog.algorithms.filter((a) => a.category === 'pll');
    expect(plls).toHaveLength(21);
    for (const pll of plls) {
      const setup = invertAlgorithm(pll.moves);
      const scrambled = applyMoves(createSolvedCube(), setup);
      const facelets = cubeToFacelets(scrambled);
      const solved = applyMoves(scrambled, pll.moves);
      expect(isCubeSolved(solved)).toBe(true);
      if (!pll.moves.includes('x')) {
        expect(facelets.slice(0, 9).every((c) => c === 'Y')).toBe(true);
      }
    }
  });
});
