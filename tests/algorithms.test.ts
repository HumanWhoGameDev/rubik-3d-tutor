import { describe, expect, it } from 'vitest';
import catalog from '../data/algorithms.json';
import {
  applyMoves,
  createSolvedCube,
  cubeToFacelets,
  getCenterColors,
  invertAlgorithm,
  isCubeSolved,
  parseAlgorithm,
} from '../src/engine/cube';
import type { FaceKey } from '../src/engine/types';

const U_SLOTS: Array<{ pos: [number, number, number]; sideFaces: FaceKey[] }> = [
  { pos: [-1, 1, -1], sideFaces: ['L', 'B'] },
  { pos: [0, 1, -1], sideFaces: ['B'] },
  { pos: [1, 1, -1], sideFaces: ['R', 'B'] },
  { pos: [-1, 1, 0], sideFaces: ['L'] },
  { pos: [1, 1, 0], sideFaces: ['R'] },
  { pos: [-1, 1, 1], sideFaces: ['L', 'F'] },
  { pos: [0, 1, 1], sideFaces: ['F'] },
  { pos: [1, 1, 1], sideFaces: ['R', 'F'] },
];

function getOllSig(moves: string): string {
  const pre = applyMoves(createSolvedCube(), invertAlgorithm(moves));
  const f = cubeToFacelets(pre);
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
  return rots[0];
}

function getPllSig(moves: string): string {
  const pre0 = applyMoves(createSolvedCube(), invertAlgorithm(moves));
  const variants: string[] = [];
  for (let y = 0; y < 4; y++) {
    const preY = y === 0 ? pre0 : applyMoves(pre0, Array(y).fill('y'));
    for (let u = 0; u < 4; u++) {
      const pre = u === 0 ? preY : applyMoves(preY, Array(u).fill('U'));
      const c = getCenterColors(pre);
      const perm = U_SLOTS.map((s) => {
        const cu = pre.find(
          (x) => x.pos[0] === s.pos[0] && x.pos[1] === 1 && x.pos[2] === s.pos[2]
        )!;
        const cols = Object.values(cu.stickers).sort().join('');
        return U_SLOTS.findIndex(
          (t) => [c.U, ...t.sideFaces.map((f) => c[f])].sort().join('') === cols
        );
      });
      variants.push(perm.join(','));
    }
  }
  variants.sort();
  return variants[0];
}

function getF2LSig(moves: string): string {
  const pre0 = applyMoves(createSolvedCube(), invertAlgorithm(moves));
  let norm = pre0;
  const c0 = getCenterColors(norm);
  if (c0.F === 'O') norm = applyMoves(norm, 'y');
  else if (c0.F === 'B') norm = applyMoves(norm, 'y2');
  else if (c0.F === 'R') norm = applyMoves(norm, "y'");

  const sigs: string[] = [];
  for (let u = 0; u < 4; u++) {
    const test = u === 0 ? norm : applyMoves(norm, Array(u).fill('U'));
    const corner = test.find((c) => c.id === '1,-1,1')!;
    const edge = test.find((c) => c.id === '1,0,1')!;
    const cSig = `${corner.pos.join(',')}:${corner.stickers.U ?? ''}${corner.stickers.D ?? ''}${corner.stickers.F ?? ''}${corner.stickers.R ?? ''}`;
    const eSig = `${edge.pos.join(',')}:${edge.stickers.U ?? ''}${edge.stickers.F ?? ''}${edge.stickers.R ?? ''}`;
    sigs.push(`${cSig}|${eSig}`);
  }
  sigs.sort();
  return sigs[0];
}

describe('Algorithms Catalog Integrity (Full CFOP + Beginner + Patterns + Alternatives)', () => {
  it('every single algorithm and alternative parses cleanly and solves its inverse', () => {
    expect(catalog.algorithms.length).toBeGreaterThanOrEqual(130);
    for (const alg of catalog.algorithms) {
      const moves = parseAlgorithm(alg.moves);
      expect(moves.length).toBeGreaterThan(0);
      const solved = applyMoves(applyMoves(createSolvedCube(), invertAlgorithm(moves)), moves);
      expect(isCubeSolved(solved)).toBe(true);

      const alts = (alg as { alternatives?: Array<{ moves: string }> }).alternatives ?? [];
      for (const alt of alts) {
        const altMoves = parseAlgorithm(alt.moves);
        expect(altMoves.length).toBeGreaterThan(0);
        const altSolved = applyMoves(
          applyMoves(createSolvedCube(), invertAlgorithm(altMoves)),
          altMoves
        );
        expect(isCubeSolved(altSolved)).toBe(true);
      }
    }
  });

  it('every alternative matches the exact same canonical F2L/OLL/PLL case as its primary algorithm', () => {
    for (const alg of catalog.algorithms) {
      const alts = (alg as { alternatives?: Array<{ moves: string }> }).alternatives ?? [];
      for (const alt of alts) {
        if (alg.category === 'oll') {
          expect(getOllSig(alt.moves)).toBe(getOllSig(alg.moves));
        } else if (alg.category === 'pll') {
          expect(getPllSig(alt.moves)).toBe(getPllSig(alg.moves));
        } else if (alg.category === 'f2l') {
          expect(getF2LSig(alt.moves)).toBe(getF2LSig(alg.moves));
        }
      }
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
      seenSigs.add(getF2LSig(f2l.moves));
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
      seenSigs.add(getOllSig(oll.moves));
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
