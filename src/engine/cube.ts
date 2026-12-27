import type { AxisKey, ColorKey, ColorMeta, Cubie, FaceKey, FaceOrientationHint } from './types';

export const FACE_ORDER: FaceKey[] = ['U', 'R', 'F', 'D', 'L', 'B'];

export const COLOR_META: Record<ColorKey, ColorMeta> = {
  W: {
    key: 'W',
    nameTh: 'ขาว',
    nameEn: 'White',
    hex: '#F8FAFC',
    borderHex: '#CBD5E1',
    textContrast: 'dark',
  },
  Y: {
    key: 'Y',
    nameTh: 'เหลือง',
    nameEn: 'Yellow',
    hex: '#FACC15',
    borderHex: '#CA8A04',
    textContrast: 'dark',
  },
  G: {
    key: 'G',
    nameTh: 'เขียว',
    nameEn: 'Green',
    hex: '#22C55E',
    borderHex: '#15803D',
    textContrast: 'dark',
  },
  B: {
    key: 'B',
    nameTh: 'น้ำเงิน',
    nameEn: 'Blue',
    hex: '#2563EB',
    borderHex: '#1D4ED8',
    textContrast: 'light',
  },
  R: {
    key: 'R',
    nameTh: 'แดง',
    nameEn: 'Red',
    hex: '#EF4444',
    borderHex: '#B91C1C',
    textContrast: 'light',
  },
  O: {
    key: 'O',
    nameTh: 'ส้ม',
    nameEn: 'Orange',
    hex: '#F97316',
    borderHex: '#C2410C',
    textContrast: 'dark',
  },
};

/**
 * Standard Western Rubik's Cube with Yellow on Top (U), White on Bottom (D),
 * Green in Front (F), Orange on Right (R), Blue in Back (B), Red on Left (L).
 * (Identical to WCA White-Top Green-Front rotated by z2.)
 */
export const DEFAULT_FACE_COLORS: Record<FaceKey, ColorKey> = {
  U: 'Y',
  D: 'W',
  F: 'G',
  B: 'B',
  R: 'O',
  L: 'R',
};

export const FACE_ORIENTATION_HINTS: Record<FaceKey, FaceOrientationHint> = {
  U: {
    face: 'U',
    labelTh: 'หน้าบน (U — เหลือง)',
    shortTh: 'บน (U)',
    topHintFace: 'B',
    bottomHintFace: 'F',
    leftHintFace: 'L',
    rightHintFace: 'R',
  },
  F: {
    face: 'F',
    labelTh: 'หน้าหลัก (F — เขียว)',
    shortTh: 'หน้า (F)',
    topHintFace: 'U',
    bottomHintFace: 'D',
    leftHintFace: 'L',
    rightHintFace: 'R',
  },
  R: {
    face: 'R',
    labelTh: 'หน้าขวา (R — ส้ม)',
    shortTh: 'ขวา (R)',
    topHintFace: 'U',
    bottomHintFace: 'D',
    leftHintFace: 'F',
    rightHintFace: 'B',
  },
  B: {
    face: 'B',
    labelTh: 'หน้าหลัง (B — น้ำเงิน)',
    shortTh: 'หลัง (B)',
    topHintFace: 'U',
    bottomHintFace: 'D',
    leftHintFace: 'R',
    rightHintFace: 'L',
  },
  L: {
    face: 'L',
    labelTh: 'หน้าซ้าย (L — แดง)',
    shortTh: 'ซ้าย (L)',
    topHintFace: 'U',
    bottomHintFace: 'D',
    leftHintFace: 'B',
    rightHintFace: 'F',
  },
  D: {
    face: 'D',
    labelTh: 'หน้าล่าง (D — ขาว)',
    shortTh: 'ล่าง (D)',
    topHintFace: 'F',
    bottomHintFace: 'B',
    leftHintFace: 'L',
    rightHintFace: 'R',
  },
};

export interface MoveSpec {
  axis: AxisKey;
  /** Sign for Three.js rotateOnAxis: +1 or -1 for 90 deg, multiplied by quarters */
  dir: 1 | -1;
  quarters: 1 | 2;
  /** Predicate picking cubies affected by this move */
  layerFilter: (x: number, y: number, z: number) => boolean;
  /** Face label for visual 3D directional ring (null for whole-cube / middle slices if needed) */
  visualFace: FaceKey | null;
  isWholeCube?: boolean;
}

const FACE_NORMALS: Record<FaceKey, [number, number, number]> = {
  U: [0, 1, 0],
  D: [0, -1, 0],
  R: [1, 0, 0],
  L: [-1, 0, 0],
  F: [0, 0, 1],
  B: [0, 0, -1],
};

function normalToFace(nx: number, ny: number, nz: number): FaceKey {
  if (ny === 1) return 'U';
  if (ny === -1) return 'D';
  if (nx === 1) return 'R';
  if (nx === -1) return 'L';
  if (nz === 1) return 'F';
  return 'B';
}

function rotateCoord90(
  [x, y, z]: [number, number, number],
  axis: AxisKey,
  dir: 1 | -1
): [number, number, number] {
  // Right-handed rotation by dir * 90 deg:
  // x: (x, -dir*z, dir*y)
  // y: (dir*z, y, -dir*x)
  // z: (-dir*y, dir*x, z)
  if (axis === 'x') return [x, -dir * z, dir * y];
  if (axis === 'y') return [dir * z, y, -dir * x];
  return [-dir * y, dir * x, z];
}

const BASE_MOVES: Record<
  string,
  { axis: AxisKey; cwDir: 1 | -1; layerFilter: (x: number, y: number, z: number) => boolean; visualFace: FaceKey | null; isWholeCube?: boolean }
> = {
  R: { axis: 'x', cwDir: -1, layerFilter: (x) => x === 1, visualFace: 'R' },
  L: { axis: 'x', cwDir: 1, layerFilter: (x) => x === -1, visualFace: 'L' },
  U: { axis: 'y', cwDir: -1, layerFilter: (_x, y) => y === 1, visualFace: 'U' },
  D: { axis: 'y', cwDir: 1, layerFilter: (_x, y) => y === -1, visualFace: 'D' },
  F: { axis: 'z', cwDir: -1, layerFilter: (_x, _y, z) => z === 1, visualFace: 'F' },
  B: { axis: 'z', cwDir: 1, layerFilter: (_x, _y, z) => z === -1, visualFace: 'B' },
  M: { axis: 'x', cwDir: 1, layerFilter: (x) => x === 0, visualFace: 'L' },
  E: { axis: 'y', cwDir: 1, layerFilter: (_x, y) => y === 0, visualFace: 'D' },
  S: { axis: 'z', cwDir: -1, layerFilter: (_x, _y, z) => z === 0, visualFace: 'F' },
  x: { axis: 'x', cwDir: -1, layerFilter: () => true, visualFace: 'R', isWholeCube: true },
  y: { axis: 'y', cwDir: -1, layerFilter: () => true, visualFace: 'U', isWholeCube: true },
  z: { axis: 'z', cwDir: -1, layerFilter: () => true, visualFace: 'F', isWholeCube: true },
  r: { axis: 'x', cwDir: -1, layerFilter: (x) => x >= 0, visualFace: 'R' },
  l: { axis: 'x', cwDir: 1, layerFilter: (x) => x <= 0, visualFace: 'L' },
  u: { axis: 'y', cwDir: -1, layerFilter: (_x, y) => y >= 0, visualFace: 'U' },
  d: { axis: 'y', cwDir: 1, layerFilter: (_x, y) => y <= 0, visualFace: 'D' },
  f: { axis: 'z', cwDir: -1, layerFilter: (_x, _y, z) => z >= 0, visualFace: 'F' },
  b: { axis: 'z', cwDir: 1, layerFilter: (_x, _y, z) => z <= 0, visualFace: 'B' },
};

const WIDE_ALIASES: Record<string, string> = {
  Rw: 'r',
  Lw: 'l',
  Uw: 'u',
  Dw: 'd',
  Fw: 'f',
  Bw: 'b',
};

export function normalizeMoveToken(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.endsWith("2'")) {
    const base = trimmed.slice(0, -2);
    return `${WIDE_ALIASES[base] ?? base}2`;
  }
  const suffix = trimmed.endsWith("'") ? "'" : trimmed.endsWith('2') ? '2' : '';
  const base = suffix ? trimmed.slice(0, -1) : trimmed;
  const mapped = WIDE_ALIASES[base] ?? base;
  return `${mapped}${suffix}`;
}

export function parseMoveSpec(rawMove: string): MoveSpec {
  const move = normalizeMoveToken(rawMove);
  const suffix = move.endsWith("'") ? "'" : move.endsWith('2') ? '2' : '';
  const base = suffix ? move.slice(0, -1) : move;
  const def = BASE_MOVES[base];
  if (!def) {
    throw new Error(`Invalid Rubik move notation: "${rawMove}"`);
  }
  const dir: 1 | -1 = suffix === "'" ? ((-def.cwDir) as 1 | -1) : def.cwDir;
  const quarters: 1 | 2 = suffix === '2' ? 2 : 1;
  return {
    axis: def.axis,
    dir,
    quarters,
    layerFilter: def.layerFilter,
    visualFace: def.visualFace,
    isWholeCube: def.isWholeCube,
  };
}

export function parseAlgorithm(alg: string): string[] {
  return alg
    .replace(/[()]/g, ' ')
    .trim()
    .split(/\s+/)
    .map(normalizeMoveToken)
    .filter(Boolean);
}

export function invertMove(rawMove: string): string {
  const move = normalizeMoveToken(rawMove);
  if (!move) return '';
  if (move.endsWith('2')) return move;
  if (move.endsWith("'")) return move.slice(0, -1);
  return `${move}'`;
}

export function invertAlgorithm(moves: string[] | string): string[] {
  const list = typeof moves === 'string' ? parseAlgorithm(moves) : moves;
  return [...list].reverse().map(invertMove);
}

export function createSolvedCube(faceColors: Record<FaceKey, ColorKey> = DEFAULT_FACE_COLORS): Cubie[] {
  const cubies: Cubie[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const stickers: Partial<Record<FaceKey, ColorKey>> = {};
        if (y === 1) stickers.U = faceColors.U;
        if (y === -1) stickers.D = faceColors.D;
        if (x === 1) stickers.R = faceColors.R;
        if (x === -1) stickers.L = faceColors.L;
        if (z === 1) stickers.F = faceColors.F;
        if (z === -1) stickers.B = faceColors.B;
        cubies.push({
          id: `${x},${y},${z}`,
          home: [x, y, z],
          pos: [x, y, z],
          stickers,
        });
      }
    }
  }
  return cubies;
}

export function cloneCube(cubies: Cubie[]): Cubie[] {
  return cubies.map((c) => ({
    id: c.id,
    home: [...c.home] as [number, number, number],
    pos: [...c.pos] as [number, number, number],
    stickers: { ...c.stickers },
  }));
}

export function applyMove(cubies: Cubie[], rawMove: string): Cubie[] {
  const spec = parseMoveSpec(rawMove);
  return cubies.map((cubie) => {
    const [x, y, z] = cubie.pos;
    if (!spec.layerFilter(x, y, z)) {
      return {
        ...cubie,
        pos: [x, y, z],
        stickers: { ...cubie.stickers },
      };
    }
    let nextPos: [number, number, number] = [x, y, z];
    let nextStickers: Partial<Record<FaceKey, ColorKey>> = { ...cubie.stickers };
    for (let q = 0; q < spec.quarters; q++) {
      nextPos = rotateCoord90(nextPos, spec.axis, spec.dir);
      const rotatedStickers: Partial<Record<FaceKey, ColorKey>> = {};
      for (const [face, color] of Object.entries(nextStickers) as Array<[FaceKey, ColorKey]>) {
        const normal = FACE_NORMALS[face];
        const [rx, ry, rz] = rotateCoord90(normal, spec.axis, spec.dir);
        rotatedStickers[normalToFace(rx, ry, rz)] = color;
      }
      nextStickers = rotatedStickers;
    }
    return {
      ...cubie,
      pos: nextPos,
      stickers: nextStickers,
    };
  });
}

export function applyMoves(cubies: Cubie[], moves: string[] | string): Cubie[] {
  const list = typeof moves === 'string' ? parseAlgorithm(moves) : moves;
  let state = cloneCube(cubies);
  for (const m of list) {
    state = applyMove(state, m);
  }
  return state;
}

/**
 * Facelet coordinates for the 54-sticker array in U, R, F, D, L, B order (9 each, row-major).
 */
export const FACELET_POSITIONS: Array<{ pos: [number, number, number]; face: FaceKey }> = (() => {
  const out: Array<{ pos: [number, number, number]; face: FaceKey }> = [];
  // U (y = +1): z = -1..+1, x = -1..+1
  for (let z = -1; z <= 1; z++) {
    for (let x = -1; x <= 1; x++) out.push({ pos: [x, 1, z], face: 'U' });
  }
  // R (x = +1): y = +1..-1, z = +1..-1
  for (let y = 1; y >= -1; y--) {
    for (let z = 1; z >= -1; z--) out.push({ pos: [1, y, z], face: 'R' });
  }
  // F (z = +1): y = +1..-1, x = -1..+1
  for (let y = 1; y >= -1; y--) {
    for (let x = -1; x <= 1; x++) out.push({ pos: [x, y, 1], face: 'F' });
  }
  // D (y = -1): z = +1..-1, x = -1..+1
  for (let z = 1; z >= -1; z--) {
    for (let x = -1; x <= 1; x++) out.push({ pos: [x, -1, z], face: 'D' });
  }
  // L (x = -1): y = +1..-1, z = -1..+1
  for (let y = 1; y >= -1; y--) {
    for (let z = -1; z <= 1; z++) out.push({ pos: [-1, y, z], face: 'L' });
  }
  // B (z = -1): y = +1..-1, x = +1..-1
  for (let y = 1; y >= -1; y--) {
    for (let x = 1; x >= -1; x--) out.push({ pos: [x, y, -1], face: 'B' });
  }
  return out;
})();

export function cubeToFacelets(cubies: Cubie[]): ColorKey[] {
  const byPos = new Map<string, Cubie>();
  for (const c of cubies) {
    byPos.set(`${c.pos[0]},${c.pos[1]},${c.pos[2]}`, c);
  }
  return FACELET_POSITIONS.map(({ pos, face }) => {
    const c = byPos.get(`${pos[0]},${pos[1]},${pos[2]}`);
    const color = c?.stickers[face];
    if (!color) {
      throw new Error(`Missing sticker at (${pos.join(',')}) face ${face}`);
    }
    return color;
  });
}

export function faceletsToCube(facelets: ColorKey[]): Cubie[] {
  if (facelets.length !== 54) {
    throw new Error(`Expected 54 facelets, got ${facelets.length}`);
  }
  const centerColors: Record<FaceKey, ColorKey> = {
    U: facelets[4],
    R: facelets[13],
    F: facelets[22],
    D: facelets[31],
    L: facelets[40],
    B: facelets[49],
  };

  // Map sorted color-signature -> home coordinates for identity tracking
  const homeBySignature = new Map<string, [number, number, number]>();
  for (const solved of createSolvedCube(centerColors)) {
    const sig = Object.values(solved.stickers).sort().join('');
    homeBySignature.set(sig, solved.home);
  }

  const map = new Map<string, Cubie>();
  FACELET_POSITIONS.forEach(({ pos, face }, idx) => {
    const key = `${pos[0]},${pos[1]},${pos[2]}`;
    let cubie = map.get(key);
    if (!cubie) {
      cubie = {
        id: key,
        home: [...pos] as [number, number, number],
        pos: [...pos] as [number, number, number],
        stickers: {},
      };
      map.set(key, cubie);
    }
    cubie.stickers[face] = facelets[idx];
  });

  const result = Array.from(map.values());
  for (const c of result) {
    const sig = Object.values(c.stickers).sort().join('');
    const home = homeBySignature.get(sig);
    if (home) {
      c.home = [...home] as [number, number, number];
      c.id = home.join(',');
    }
  }
  return result;
}

export function getCenterColors(cubies: Cubie[]): Record<FaceKey, ColorKey> {
  const facelets = cubeToFacelets(cubies);
  return {
    U: facelets[4],
    R: facelets[13],
    F: facelets[22],
    D: facelets[31],
    L: facelets[40],
    B: facelets[49],
  };
}

export function isCubeSolved(cubies: Cubie[]): boolean {
  const facelets = cubeToFacelets(cubies);
  for (let f = 0; f < 6; f++) {
    const start = f * 9;
    const center = facelets[start + 4];
    for (let i = 0; i < 9; i++) {
      if (facelets[start + i] !== center) return false;
    }
  }
  return true;
}

export function describeMoveTh(rawMove: string): string {
  const m = normalizeMoveToken(rawMove);
  const suffix = m.endsWith("'") ? "'" : m.endsWith('2') ? '2' : '';
  const base = suffix ? m.slice(0, -1) : m;
  const faceNames: Record<string, string> = {
    R: 'ด้านขวา (R)',
    L: 'ด้านซ้าย (L)',
    U: 'ชั้นบน (U)',
    D: 'ชั้นล่าง (D)',
    F: 'ด้านหน้า (F)',
    B: 'ด้านหลัง (B)',
    M: 'แถวกลางแนวตั้ง (M)',
    E: 'แถวกลางแนวนอน (E)',
    S: 'แถวกลางแนวหน้า-หลัง (S)',
    x: 'หมุนทั้งลูกแกนขวา-ซ้าย (x)',
    y: 'หมุนทั้งลูกแนวนอน (y)',
    z: 'หมุนทั้งลูกตามเข็มหน้า (z)',
    r: 'หมุน 2 ชั้นขวา (r)',
    l: 'หมุน 2 ชั้นซ้าย (l)',
    u: 'หมุน 2 ชั้นบน (u)',
    d: 'หมุน 2 ชั้นล่าง (d)',
    f: 'หมุน 2 ชั้นหน้า (f)',
    b: 'หมุน 2 ชั้นหลัง (b)',
  };
  const label = faceNames[base] ?? base;
  if (suffix === '2') return `หมุน${label} 180° (2 ครั้ง)`;
  if (suffix === "'") return `หมุน${label} ทวนเข็มนาฬิกา 90°`;
  return `หมุน${label} ตามเข็มนาฬิกา 90°`;
}

export function generateRandomScramble(length = 20): string[] {
  const faces = ['U', 'D', 'L', 'R', 'F', 'B'] as const;
  const modifiers = ['', "'", '2'] as const;
  const axisOf: Record<string, string> = {
    U: 'y',
    D: 'y',
    L: 'x',
    R: 'x',
    F: 'z',
    B: 'z',
  };
  const moves: string[] = [];
  let prevFace = '';
  let prevAxis = '';
  let prevPrevFace = '';

  for (let i = 0; i < length; i++) {
    const candidates = faces.filter((f) => {
      if (f === prevFace) return false;
      if (axisOf[f] === prevAxis && f === prevPrevFace) return false;
      return true;
    });
    const face = candidates[Math.floor(Math.random() * candidates.length)];
    const mod = modifiers[Math.floor(Math.random() * modifiers.length)];
    moves.push(`${face}${mod}`);
    prevPrevFace = prevFace;
    prevFace = face;
    prevAxis = axisOf[face];
  }
  return moves;
}

export function encodeFaceletsToShareParam(facelets: ColorKey[]): string {
  return facelets.join('');
}

export function decodeFaceletsFromShareParam(raw: string): ColorKey[] | null {
  const clean = raw.trim().toUpperCase();
  if (clean.length !== 54) return null;
  const validSet = new Set<string>(['W', 'Y', 'G', 'B', 'R', 'O']);
  const out: ColorKey[] = [];
  for (const ch of clean) {
    if (!validSet.has(ch)) return null;
    out.push(ch as ColorKey);
  }
  return out;
}
