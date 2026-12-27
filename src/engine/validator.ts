import { COLOR_META } from './cube';
import type { ColorKey, FaceKey, ValidationResult } from './types';

// Exact Kociemba facelet indices matching cubejs and cube.ts FACELET_POSITIONS
const CORNER_FACELETS: Array<[number, number, number]> = [
  [8, 9, 20],   // URF
  [6, 18, 38],  // UFL
  [0, 36, 47],  // ULB
  [2, 45, 11],  // UBR
  [29, 26, 15], // DFR
  [27, 44, 24], // DLF
  [33, 53, 42], // DBL
  [35, 17, 51], // DRB
];

const CORNER_NAMES_TH = [
  'มุมบน-หน้า-ขวา (URF)',
  'มุมบน-หน้า-ซ้าย (UFL)',
  'มุมบน-หลัง-ซ้าย (ULB)',
  'มุมบน-หลัง-ขวา (UBR)',
  'มุมล่าง-หน้า-ขวา (DFR)',
  'มุมล่าง-หน้า-ซ้าย (DLF)',
  'มุมล่าง-หลัง-ซ้าย (DBL)',
  'มุมล่าง-หลัง-ขวา (DRB)',
];

const CORNER_EXPECTED_FACES: Array<[FaceKey, FaceKey, FaceKey]> = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

const EDGE_FACELETS: Array<[number, number]> = [
  [5, 10],  // UR
  [7, 19],  // UF
  [3, 37],  // UL
  [1, 46],  // UB
  [32, 16], // DR
  [28, 25], // DF
  [30, 43], // DL
  [34, 52], // DB
  [23, 12], // FR
  [21, 41], // FL
  [50, 39], // BL
  [48, 14], // BR
];

const EDGE_NAMES_TH = [
  'ขอบบน-ขวา (UR)',
  'ขอบบน-หน้า (UF)',
  'ขอบบน-ซ้าย (UL)',
  'ขอบบน-หลัง (UB)',
  'ขอบล่าง-ขวา (DR)',
  'ขอบล่าง-หน้า (DF)',
  'ขอบล่าง-ซ้าย (DL)',
  'ขอบล่าง-หลัง (DB)',
  'ขอบกลาง-หน้า-ขวา (FR)',
  'ขอบกลาง-หน้า-ซ้าย (FL)',
  'ขอบกลาง-หลัง-ซ้าย (BL)',
  'ขอบกลาง-หลัง-ขวา (BR)',
];

const EDGE_EXPECTED_FACES: Array<[FaceKey, FaceKey]> = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

function parityOfPermutation(perm: number[]): number {
  let inversions = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inversions++;
    }
  }
  return inversions % 2;
}

export function validateFacelets(facelets: Array<ColorKey | null>): ValidationResult {
  const colorCounts: Record<ColorKey, number> = {
    W: 0,
    Y: 0,
    G: 0,
    B: 0,
    R: 0,
    O: 0,
  };

  let emptyCount = 0;
  for (const c of facelets) {
    if (!c) {
      emptyCount++;
    } else {
      colorCounts[c]++;
    }
  }

  const errors: string[] = [];

  if (facelets.length !== 54) {
    errors.push(`จำนวนช่องสีไม่ครบ 54 ช่อง (พบ ${facelets.length})`);
  }

  if (emptyCount > 0) {
    errors.push(`ยังมีช่องสีที่ยังไม่ได้ระบายอีก ${emptyCount} ช่อง`);
  }

  // Check color counts
  const wrongCounts = (Object.keys(colorCounts) as ColorKey[])
    .filter((k) => colorCounts[k] !== 9)
    .map((k) => `${COLOR_META[k].nameTh}: ${colorCounts[k]}/9`);

  if (wrongCounts.length > 0 && emptyCount === 0) {
    errors.push(`จำนวนสีแต่ละสีต้องมีอย่างละ 9 ช่อง (${wrongCounts.join(', ')})`);
  }

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      colorCounts,
      detailTh: errors[0],
    };
  }

  const filled = facelets as ColorKey[];
  const centerByFace: Record<FaceKey, ColorKey> = {
    U: filled[4],
    R: filled[13],
    F: filled[22],
    D: filled[31],
    L: filled[40],
    B: filled[49],
  };

  const centerToFace = new Map<ColorKey, FaceKey>();
  for (const [face, col] of Object.entries(centerByFace) as Array<[FaceKey, ColorKey]>) {
    if (centerToFace.has(col)) {
      errors.push(`จุดศูนย์กลาง (Center) 6 หน้าต้องมี 6 สีไม่ซ้ำกัน (สี${COLOR_META[col].nameTh}ซ้ำ)`);
      return {
        valid: false,
        errors,
        colorCounts,
        detailTh: errors[0],
      };
    }
    centerToFace.set(col, face);
  }

  // Map every sticker color to its target solved FaceKey
  const faceletFaces = filled.map((c) => centerToFace.get(c)!);

  // Validate Corners (existence + orientation + uniqueness)
  const cornerPerm: number[] = [];
  let cornerTwistSum = 0;
  const seenCorners = new Set<number>();

  for (let i = 0; i < 8; i++) {
    const [a, b, c] = CORNER_FACELETS[i];
    const colA = faceletFaces[a];
    const colB = faceletFaces[b];
    const colC = faceletFaces[c];
    const tuple = [colA, colB, colC];

    let matchedIdx = -1;
    let matchedOri = -1;

    for (let target = 0; target < 8; target++) {
      const exp = CORNER_EXPECTED_FACES[target];
      for (let ori = 0; ori < 3; ori++) {
        if (
          tuple[ori] === exp[0] &&
          tuple[(ori + 1) % 3] === exp[1] &&
          tuple[(ori + 2) % 3] === exp[2]
        ) {
          matchedIdx = target;
          matchedOri = ori;
          break;
        }
      }
      if (matchedIdx !== -1) break;
    }

    if (matchedIdx === -1) {
      const colorNames = [filled[a], filled[b], filled[c]]
        .map((k) => COLOR_META[k].nameTh)
        .join('-');
      errors.push(
        `ชิ้น${CORNER_NAMES_TH[i]} มีสี (${colorNames}) ที่ไม่สามารถประกอบอยู่ด้วยกันหรือเรียงสลับเข็มนาฬิกา`
      );
      return {
        valid: false,
        errors,
        colorCounts,
        detailTh: errors[0],
      };
    }

    if (seenCorners.has(matchedIdx)) {
      errors.push(`พบชิ้นมุมซ้ำกัน (${CORNER_NAMES_TH[matchedIdx]}) กรุณาตรวจสอบสีชิ้นมุมอีกครั้ง`);
      return {
        valid: false,
        errors,
        colorCounts,
        detailTh: errors[0],
      };
    }

    seenCorners.add(matchedIdx);
    cornerPerm.push(matchedIdx);
    cornerTwistSum += matchedOri;
  }

  // Validate Edges
  const edgePerm: number[] = [];
  let edgeFlipSum = 0;
  const seenEdges = new Set<number>();

  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGE_FACELETS[i];
    const fA = faceletFaces[a];
    const fB = faceletFaces[b];

    let matchedIdx = -1;
    let matchedOri = -1;

    for (let target = 0; target < 12; target++) {
      const exp = EDGE_EXPECTED_FACES[target];
      if (fA === exp[0] && fB === exp[1]) {
        matchedIdx = target;
        matchedOri = 0;
        break;
      }
      if (fA === exp[1] && fB === exp[0]) {
        matchedIdx = target;
        matchedOri = 1;
        break;
      }
    }

    if (matchedIdx === -1) {
      const colorNames = `${COLOR_META[filled[a]].nameTh}-${COLOR_META[filled[b]].nameTh}`;
      errors.push(`ชิ้น${EDGE_NAMES_TH[i]} มีคู่สี (${colorNames}) ซึ่งเป็นด้านตรงข้ามกัน ไม่สามารถเป็นขอบเดียวกันได้`);
      return {
        valid: false,
        errors,
        colorCounts,
        detailTh: errors[0],
      };
    }

    if (seenEdges.has(matchedIdx)) {
      errors.push(`พบชิ้นขอบซ้ำกัน (${EDGE_NAMES_TH[matchedIdx]}) กรุณาตรวจสอบสีชิ้นขอบอีกครั้ง`);
      return {
        valid: false,
        errors,
        colorCounts,
        detailTh: errors[0],
      };
    }

    seenEdges.add(matchedIdx);
    edgePerm.push(matchedIdx);
    edgeFlipSum += matchedOri;
  }

  if (cornerTwistSum % 3 !== 0) {
    errors.push(
      'มุมลูกบาศก์ถูกบิดผิดทิศทาง (Corner Twist Error) — ตรวจสอบสีมุมทั้ง 8 มุม หรือบิดชิ้นมุมในลูกจริง 1 ชิ้นกลับ'
    );
  }

  if (edgeFlipSum % 2 !== 0) {
    errors.push(
      'ชิ้นขอบกลับด้านไม่ลงตัว (Edge Flip Parity Error) — มีชิ้นขอบ 1 ชิ้นถูกใส่สลับด้านหรือกรอกสีสลับคู่กัน'
    );
  }

  if (parityOfPermutation(cornerPerm) !== parityOfPermutation(edgePerm)) {
    errors.push(
      'ตำแหน่งชิ้นส่วนสลับกันผิดคู่ (Permutation Parity Error) — อาจกรอกสีสลับกัน 2 ชิ้น หรือลูกบาศก์ถูกแกะประกอบสลับคู่'
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    colorCounts,
    detailTh: errors.length === 0 ? 'ลูกบาศก์ถูกต้อง พร้อมคำนวณวิธีแก้!' : errors[0],
  };
}

/**
 * Converts a 54-color array into the standard URFDLB facelet string expected by cubejs.
 */
export function faceletsToKociembaString(facelets: ColorKey[]): string {
  const centerToFace = new Map<ColorKey, FaceKey>([
    [facelets[4], 'U'],
    [facelets[13], 'R'],
    [facelets[22], 'F'],
    [facelets[31], 'D'],
    [facelets[40], 'L'],
    [facelets[49], 'B'],
  ]);
  return facelets.map((c) => centerToFace.get(c)!).join('');
}
