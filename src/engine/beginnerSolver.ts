import {
  applyMove,
  applyMoves,
  cloneCube,
  COLOR_META,
  describeMoveTh,
  getCenterColors,
  isCubeSolved,
  parseAlgorithm,
} from './cube';
import type { ColorKey, Cubie, FaceKey, SolveResult, SolveStep } from './types';

function findCubieAt(cubies: Cubie[], x: number, y: number, z: number): Cubie {
  const c = cubies.find((item) => item.pos[0] === x && item.pos[1] === y && item.pos[2] === z);
  if (!c) throw new Error(`Missing cubie at ${x},${y},${z}`);
  return c;
}

function findCubieByColors(cubies: Cubie[], colors: ColorKey[]): Cubie {
  const target = [...colors].sort().join('');
  const c = cubies.find((item) => Object.values(item.stickers).sort().join('') === target);
  if (!c) throw new Error(`Missing cubie with colors ${colors.join(',')}`);
  return c;
}

function sameColorSet(a: ColorKey[], b: ColorKey[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

function rotateYCountToMoves(count: number): string[] {
  const norm = ((count % 4) + 4) % 4;
  if (norm === 1) return ['y'];
  if (norm === 2) return ['y2'];
  if (norm === 3) return ["y'"];
  return [];
}

function turnUCountToMoves(count: number): string[] {
  const norm = ((count % 4) + 4) % 4;
  if (norm === 1) return ['U'];
  if (norm === 2) return ['U2'];
  if (norm === 3) return ["U'"];
  return [];
}

// ---------- Stage 1 Fast 4-Edge BFS ----------
// Encode each edge position & orientation as 0..23:
// Slot 0..11, orientation 0..1 (primary sticker on primary face vs secondary)
const EDGE_SLOTS: Array<{ pos: [number, number, number]; faces: [FaceKey, FaceKey] }> = [
  { pos: [0, -1, 1], faces: ['D', 'F'] },   // 0: DF
  { pos: [1, -1, 0], faces: ['D', 'R'] },   // 1: DR
  { pos: [0, -1, -1], faces: ['D', 'B'] },  // 2: DB
  { pos: [-1, -1, 0], faces: ['D', 'L'] },  // 3: DL
  { pos: [0, 1, 1], faces: ['U', 'F'] },    // 4: UF
  { pos: [1, 1, 0], faces: ['U', 'R'] },    // 5: UR
  { pos: [0, 1, -1], faces: ['U', 'B'] },   // 6: UB
  { pos: [-1, 1, 0], faces: ['U', 'L'] },   // 7: UL
  { pos: [1, 0, 1], faces: ['F', 'R'] },    // 8: FR
  { pos: [-1, 0, 1], faces: ['F', 'L'] },   // 9: FL
  { pos: [-1, 0, -1], faces: ['B', 'L'] },  // 10: BL
  { pos: [1, 0, -1], faces: ['B', 'R'] },   // 11: BR
];

const CROSS_MOVES = [
  'U', "U'", 'U2',
  'D', "D'", 'D2',
  'R', "R'", 'R2',
  'L', "L'", 'L2',
  'F', "F'", 'F2',
  'B', "B'", 'B2',
] as const;

const MOVE_FACE_GROUP: Record<string, number> = {
  U: 0, "U'": 0, U2: 0,
  D: 1, "D'": 1, D2: 1,
  R: 2, "R'": 2, R2: 2,
  L: 3, "L'": 3, L2: 3,
  F: 4, "F'": 4, F2: 4,
  B: 5, "B'": 5, B2: 5,
};

// Precompute 24 -> 24 edge transition table for each of the 18 face moves
const EDGE_TRANSITION: Uint8Array[] = (() => {
  const tables: Uint8Array[] = [];
  for (const mv of CROSS_MOVES) {
    const table = new Uint8Array(24);
    for (let slot = 0; slot < 12; slot++) {
      for (let ori = 0; ori < 2; ori++) {
        const s = EDGE_SLOTS[slot];
        const primaryFace = s.faces[ori];
        const secondaryFace = s.faces[1 - ori];
        const dummyCubie: Cubie = {
          id: 'edge',
          home: s.pos,
          pos: [...s.pos] as [number, number, number],
          stickers: {
            [primaryFace]: 'W',
            [secondaryFace]: 'G',
          },
        };
        const moved = applyMove([dummyCubie], mv)[0];
        const newSlot = EDGE_SLOTS.findIndex(
          (e) =>
            e.pos[0] === moved.pos[0] &&
            e.pos[1] === moved.pos[1] &&
            e.pos[2] === moved.pos[2]
        );
        const newOri = moved.stickers[EDGE_SLOTS[newSlot].faces[0]] === 'W' ? 0 : 1;
        table[slot * 2 + ori] = newSlot * 2 + newOri;
      }
    }
    tables.push(table);
  }
  return tables;
})();

function getEdgeStateCode(cubie: Cubie, primaryColor: ColorKey): number {
  const slot = EDGE_SLOTS.findIndex(
    (e) =>
      e.pos[0] === cubie.pos[0] &&
      e.pos[1] === cubie.pos[1] &&
      e.pos[2] === cubie.pos[2]
  );
  const ori = cubie.stickers[EDGE_SLOTS[slot].faces[0]] === primaryColor ? 0 : 1;
  return slot * 2 + ori;
}

function solveSingleCrossEdgeBFS(
  currentStates: number[],
  fixedCount: number,
  targetIdx: number
): string[] {
  const goalTarget = targetIdx * 2; // slot == targetIdx, ori == 0
  const isGoal = (states: number[]) => {
    for (let i = 0; i < fixedCount; i++) {
      if (states[i] !== i * 2) return false;
    }
    return states[targetIdx] === goalTarget;
  };

  if (isGoal(currentStates)) return [];

  // Track only fixed indices [0..fixedCount-1] + targetIdx
  const trackedIndices: number[] = [];
  for (let i = 0; i < fixedCount; i++) trackedIndices.push(i);
  trackedIndices.push(targetIdx);

  const encode = (st: number[]) => {
    let code = 0;
    for (const idx of trackedIndices) {
      code = code * 24 + st[idx];
    }
    return code;
  };

  if (trackedIndices.length < 4) {
    // Forward BFS over 1..3 edges (< 2,000 visited nodes typically)
    const startStates = trackedIndices.map((idx) => currentStates[idx]);
    const visited = new Set<number>();
    const queue: Array<{ st: number[]; moves: string[]; lastGroup: number }> = [
      { st: startStates, moves: [], lastGroup: -1 },
    ];
    visited.add(encode(currentStates));

    const goalCheck = (st: number[]) => {
      for (let i = 0; i < st.length - 1; i++) {
        if (st[i] !== i * 2) return false;
      }
      return st[st.length - 1] === goalTarget;
    };

    while (queue.length > 0) {
      const node = queue.shift()!;
      for (let m = 0; m < CROSS_MOVES.length; m++) {
        const mv = CROSS_MOVES[m];
        const grp = MOVE_FACE_GROUP[mv];
        if (grp === node.lastGroup) continue;
        // Avoid redundant opposite-face ordering like D before U when same depth
        const tbl = EDGE_TRANSITION[m];
        const nextSt = node.st.map((v) => tbl[v]);
        const code = nextSt.reduce((acc, v) => acc * 24 + v, 0);
        if (visited.has(code)) continue;
        const nextMoves = [...node.moves, mv];
        if (goalCheck(nextSt)) return nextMoves;
        visited.add(code);
        queue.push({ st: nextSt, moves: nextMoves, lastGroup: grp });
      }
    }
    throw new Error(`Could not solve cross edge ${targetIdx}`);
  }

  // Bidirectional BFS when all 4 cross edges are tracked (guarantees < 1ms)
  const startTuple = [currentStates[0], currentStates[1], currentStates[2], currentStates[3]];
  const goalTuple = [0, 2, 4, 6];
  const encode4 = (t: number[]) => ((t[0] * 24 + t[1]) * 24 + t[2]) * 24 + t[3];

  const fwdVisited = new Map<number, string[]>();
  const bwdVisited = new Map<number, string[]>();
  const fwdQueue: Array<{ t: number[]; moves: string[]; lastGroup: number }> = [
    { t: startTuple, moves: [], lastGroup: -1 },
  ];
  const bwdQueue: Array<{ t: number[]; moves: string[]; lastGroup: number }> = [
    { t: goalTuple, moves: [], lastGroup: -1 },
  ];
  fwdVisited.set(encode4(startTuple), []);
  bwdVisited.set(encode4(goalTuple), []);

  const invertMv = (mv: string) => {
    if (mv.endsWith('2')) return mv;
    if (mv.endsWith("'")) return mv.slice(0, -1);
    return `${mv}'`;
  };

  while (fwdQueue.length > 0 && bwdQueue.length > 0) {
    // Expand smaller frontier
    if (fwdQueue.length <= bwdQueue.length) {
      const levelSize = fwdQueue.length;
      for (let i = 0; i < levelSize; i++) {
        const cur = fwdQueue.shift()!;
        for (let m = 0; m < CROSS_MOVES.length; m++) {
          const mv = CROSS_MOVES[m];
          const grp = MOVE_FACE_GROUP[mv];
          if (grp === cur.lastGroup) continue;
          const tbl = EDGE_TRANSITION[m];
          const nt = [tbl[cur.t[0]], tbl[cur.t[1]], tbl[cur.t[2]], tbl[cur.t[3]]];
          const code = encode4(nt);
          if (fwdVisited.has(code)) continue;
          const nextMoves = [...cur.moves, mv];
          const bwdMatch = bwdVisited.get(code);
          if (bwdMatch) {
            return [...nextMoves, ...[...bwdMatch].reverse().map(invertMv)];
          }
          fwdVisited.set(code, nextMoves);
          fwdQueue.push({ t: nt, moves: nextMoves, lastGroup: grp });
        }
      }
    } else {
      const levelSize = bwdQueue.length;
      for (let i = 0; i < levelSize; i++) {
        const cur = bwdQueue.shift()!;
        for (let m = 0; m < CROSS_MOVES.length; m++) {
          const mv = CROSS_MOVES[m];
          const grp = MOVE_FACE_GROUP[mv];
          if (grp === cur.lastGroup) continue;
          const tbl = EDGE_TRANSITION[m];
          const nt = [tbl[cur.t[0]], tbl[cur.t[1]], tbl[cur.t[2]], tbl[cur.t[3]]];
          const code = encode4(nt);
          if (bwdVisited.has(code)) continue;
          const nextMoves = [...cur.moves, mv];
          const fwdMatch = fwdVisited.get(code);
          if (fwdMatch) {
            return [...fwdMatch, ...[...nextMoves].reverse().map(invertMv)];
          }
          bwdVisited.set(code, nextMoves);
          bwdQueue.push({ t: nt, moves: nextMoves, lastGroup: grp });
        }
      }
    }
  }

  throw new Error('Could not solve 4th cross edge');
}

export function solveBeginnerLayerByLayer(initialCubies: Cubie[]): SolveResult {
  const startMs = performance.now();
  let cube = cloneCube(initialCubies);

  if (isCubeSolved(cube)) {
    return {
      mode: 'beginner',
      steps: [],
      totalMoves: 0,
      alreadySolved: true,
      durationMs: Math.round((performance.now() - startMs) * 100) / 100,
    };
  }

  const steps: SolveStep[] = [];

  const pushMoves = (
    movesInput: string[] | string,
    meta: Omit<SolveStep, 'index' | 'move' | 'explanationTh'> & {
      explanationFn?: (move: string, idx: number, total: number) => string;
    }
  ) => {
    const list = typeof movesInput === 'string' ? parseAlgorithm(movesInput) : movesInput;
    list.forEach((mv, idx) => {
      cube = applyMove(cube, mv);
      const baseDesc = describeMoveTh(mv);
      const custom = meta.explanationFn ? meta.explanationFn(mv, idx, list.length) : '';
      steps.push({
        index: steps.length,
        move: mv,
        stageId: meta.stageId,
        stageTitle: meta.stageTitle,
        substepTitle: meta.substepTitle,
        algorithmName: meta.algorithmName,
        formulaPattern: meta.formulaPattern,
        explanationTh: custom ? `${baseDesc} — ${custom}` : baseDesc,
        highlightCubieIds: meta.highlightCubieIds,
        recommendedView: meta.recommendedView,
      });
    });
  };

  // Step 0: Ensure White center (or D center if no White) is on Bottom (D)
  const centers0 = getCenterColors(cube);
  if (centers0.D !== 'W') {
    let orientMoves: string[] = [];
    if (centers0.U === 'W') orientMoves = ['x2'];
    else if (centers0.F === 'W') orientMoves = ["x'"];
    else if (centers0.B === 'W') orientMoves = ['x'];
    else if (centers0.R === 'W') orientMoves = ['z'];
    else if (centers0.L === 'W') orientMoves = ["z'"];

    if (orientMoves.length > 0) {
      pushMoves(orientMoves, {
        stageId: 1,
        stageTitle: 'ชั้นที่ 1 (1/7): กากบาทขาว (White Cross)',
        substepTitle: 'ตั้งลูกบาศก์ให้สีขาวอยู่ด้านล่าง',
        explanationFn: () => 'พลิกลูกบาศก์ให้จุดกลางสีขาวอยู่ด้านล่าง (D) และสีตรงข้ามอยู่ด้านบน (U) เพื่อเริ่มแก้ทีละชั้น',
        recommendedView: 'bottom-front',
      });
    }
  }

  let centers = getCenterColors(cube);
  const cD = centers.D;
  const cU = centers.U;

  // ==================== STAGE 1: WHITE CROSS ====================
  const crossTargets: Array<{ face: FaceKey; color: ColorKey }> = [
    { face: 'F', color: centers.F },
    { face: 'R', color: centers.R },
    { face: 'B', color: centers.B },
    { face: 'L', color: centers.L },
  ];

  for (let i = 0; i < 4; i++) {
    const target = crossTargets[i];
    const edgeCubies = crossTargets.map((t) => findCubieByColors(cube, [cD, t.color]));
    const states = edgeCubies.map((ec) => getEdgeStateCode(ec, cD));
    const moves = solveSingleCrossEdgeBFS(states, i, i);
    if (moves.length > 0) {
      const targetCubie = edgeCubies[i];
      pushMoves(moves, {
        stageId: 1,
        stageTitle: 'ชั้นที่ 1 (1/7): กากบาทขาว (White Cross)',
        substepTitle: `วางขอบ ${COLOR_META[cD].nameTh}-${COLOR_META[target.color].nameTh} (${i + 1}/4)`,
        formulaPattern: moves.join(' '),
        highlightCubieIds: [targetCubie.id],
        recommendedView: 'bottom-front',
        explanationFn: (_mv, idx, total) =>
          idx === total - 1
            ? `นำชิ้นขอบ${COLOR_META[cD].nameTh}-${COLOR_META[target.color].nameTh} ลงตำแหน่งตรงกลางด้านล่างสำเร็จ`
            : `เลื่อนชิ้นขอบ${COLOR_META[cD].nameTh}-${COLOR_META[target.color].nameTh} เข้าหาตำแหน่งฐานกากบาท`,
      });
    }
  }

  // ==================== STAGE 2: WHITE CORNERS ====================
  const dCornerSlots: Array<{ pos: [number, number, number]; faces: [FaceKey, FaceKey] }> = [
    { pos: [1, -1, 1], faces: ['F', 'R'] },
    { pos: [-1, -1, 1], faces: ['L', 'F'] },
    { pos: [-1, -1, -1], faces: ['B', 'L'] },
    { pos: [1, -1, -1], faces: ['R', 'B'] },
  ];

  for (let pass = 0; pass < 8; pass++) {
    centers = getCenterColors(cube);
    const unsolvedSlots = dCornerSlots.filter((slot) => {
      const cur = findCubieAt(cube, ...slot.pos);
      const expectedColors = [cD, centers[slot.faces[0]], centers[slot.faces[1]]];
      const inPlace =
        cur.stickers.D === cD &&
        cur.stickers[slot.faces[0]] === centers[slot.faces[0]] &&
        cur.stickers[slot.faces[1]] === centers[slot.faces[1]];
      return !inPlace || !sameColorSet(Object.values(cur.stickers), expectedColors);
    });

    if (unsolvedSlots.length === 0) break;

    // Prefer a white corner currently in the U layer
    const whiteCorners = cube.filter(
      (c) => Object.keys(c.stickers).length === 3 && Object.values(c.stickers).includes(cD)
    );

    const inTop = whiteCorners.find((c) => c.pos[1] === 1);
    if (!inTop) {
      // Pop an unsolved D-layer corner out to U using R U R' U'
      const stuckSlot = unsolvedSlots[0];
      const cornerIdxAtD = dCornerSlots.findIndex(
        (s) => s.pos[0] === stuckSlot.pos[0] && s.pos[2] === stuckSlot.pos[2]
      );
      // dCornerSlots index 0 is DFR, 1 is DLF, 2 is DBL, 3 is DRB
      // Wait: y rotates F->L->B->R (so y moves DFR -> DLF -> DBL -> DRB!)
      // Thus to bring cornerIdxAtD to DFR: if idx=1 (DLF), need y' (3); idx=2 (DBL), y2 (2); idx=3 (DRB), y (1)
      const ySteps = (4 - cornerIdxAtD) % 4;
      const yMoves = rotateYCountToMoves(ySteps);
      const stuckCubie = findCubieAt(cube, ...stuckSlot.pos);
      if (yMoves.length > 0) {
        pushMoves(yMoves, {
          stageId: 2,
          stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
          substepTitle: 'หมุนหามุมที่อยู่ผิดตำแหน่งด้านล่าง',
          highlightCubieIds: [stuckCubie.id],
          recommendedView: 'bottom-front',
          explanationFn: () => 'หมุนทั้งลูกให้มุมที่ต้องการแก้ไขมาอยู่มุมล่าง-หน้า-ขวา (DFR)',
        });
      }
      pushMoves("R U R' U'", {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: 'ดันมุมที่ค้างด้านล่างขึ้นมาชั้นบน',
        algorithmName: 'Sexy Move (ดันมุมขึ้น)',
        formulaPattern: "R U R' U'",
        highlightCubieIds: [stuckCubie.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'ใช้สูตรขวา R U R\' U\' เพื่อยกมุมที่ค้างอยู่ด้านล่างขึ้นมาชั้นบน',
      });
      continue;
    }

    // Rotate y so this corner's HOME slot is at DFR (1, -1, 1)
    centers = getCenterColors(cube);
    const otherColors = (Object.values(inTop.stickers) as ColorKey[]).filter((c) => c !== cD);
    // Find which adjacent face pair matches otherColors
    const pairFaces = (Object.entries(centers) as Array<[FaceKey, ColorKey]>)
      .filter(([, col]) => otherColors.includes(col))
      .map(([f]) => f);

    const targetSlotIdx = dCornerSlots.findIndex(
      (s) => s.faces.includes(pairFaces[0]) && s.faces.includes(pairFaces[1])
    );
    const ySteps = (4 - targetSlotIdx) % 4;
    const yMoves = rotateYCountToMoves(ySteps);
    if (yMoves.length > 0) {
      pushMoves(yMoves, {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: `หมุนหาตำแหน่งมุม ${otherColors.map((c) => COLOR_META[c].nameTh).join('-')}`,
        highlightCubieIds: [inTop.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'หมุนทั้งลูกให้ช่องมุมเป้าหมายมาอยู่ด้านล่าง-หน้า-ขวา (DFR)',
      });
    }

    // Bring corner to URF (1, 1, 1) via U turns
    const refreshed = cube.find((c) => c.id === inTop.id)!;
    // U positions clockwise from URF(1,1,1): URF -> UFL(-1,1,1) -> ULB(-1,1,-1) -> UBR(1,1,-1)
    // U turns clockwise move URF -> UFL -> ULB -> UBR
    let uTurns = 0;
    if (refreshed.pos[0] === -1 && refreshed.pos[2] === 1) uTurns = 3; // UFL -> URF via U'
    else if (refreshed.pos[0] === -1 && refreshed.pos[2] === -1) uTurns = 2; // ULB -> URF via U2
    else if (refreshed.pos[0] === 1 && refreshed.pos[2] === -1) uTurns = 1; // UBR -> URF via U

    const uMoves = turnUCountToMoves(uTurns);
    if (uMoves.length > 0) {
      pushMoves(uMoves, {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: 'เลื่อนมุมมาจ่อเหนือช่องเป้าหมาย (URF)',
        highlightCubieIds: [inTop.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'หมุนชั้นบน (U) ให้มุมเป้าหมายมาอยู่ด้านบน-หน้า-ขวา ตรงกับช่องด้านล่าง',
      });
    }

    const atURF = findCubieAt(cube, 1, 1, 1);
    const labelColors = (Object.values(atURF.stickers) as ColorKey[])
      .map((c) => COLOR_META[c].nameTh)
      .join('-');

    if (atURF.stickers.R === cD) {
      pushMoves("R U R'", {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: `ใส่มุม ${labelColors} (ขาวหันขวา)`,
        algorithmName: 'Right Insert',
        formulaPattern: "R U R'",
        highlightCubieIds: [atURF.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'สีขาวหันด้านขวา ใช้สูตร 3 จังหวะ R U R\' เก็บเข้ามุมชั้นล่าง',
      });
    } else if (atURF.stickers.F === cD) {
      pushMoves("U R U' R'", {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: `ใส่มุม ${labelColors} (ขาวหันหน้า)`,
        algorithmName: 'Inverse Trigger',
        formulaPattern: "U R U' R'",
        highlightCubieIds: [atURF.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'สีขาวหันด้านหน้า ใช้สูตร U R U\' R\' เก็บเข้ามุมชั้นล่าง',
      });
    } else {
      pushMoves("R U2 R' U' R U R'", {
        stageId: 2,
        stageTitle: 'ชั้นที่ 1 (2/7): มุมขาวชั้นที่ 1 (White Corners)',
        substepTitle: `พลิกและใส่มุม ${labelColors} (ขาวหันขึ้นบน)`,
        algorithmName: 'Top White Corner Insert',
        formulaPattern: "R U2 R' U' R U R'",
        highlightCubieIds: [atURF.id],
        recommendedView: 'bottom-front',
        explanationFn: () => 'สีขาวหันขึ้นด้านบน พลิกสีขาวลงข้างแล้วเก็บเข้ามุมในชุดเดียว',
      });
    }
  }

  // ==================== STAGE 3: MIDDLE LAYER EDGES ====================
  const midSlots: Array<{ pos: [number, number, number]; faces: [FaceKey, FaceKey] }> = [
    { pos: [1, 0, 1], faces: ['F', 'R'] },
    { pos: [-1, 0, 1], faces: ['F', 'L'] },
    { pos: [-1, 0, -1], faces: ['B', 'L'] },
    { pos: [1, 0, -1], faces: ['B', 'R'] },
  ];

  const uEdgeCoords: Array<{ pos: [number, number, number]; side: FaceKey }> = [
    { pos: [0, 1, 1], side: 'F' },
    { pos: [1, 1, 0], side: 'R' },
    { pos: [0, 1, -1], side: 'B' },
    { pos: [-1, 1, 0], side: 'L' },
  ];

  for (let pass = 0; pass < 10; pass++) {
    centers = getCenterColors(cube);
    const unsolvedMid = midSlots.filter((s) => {
      const c = findCubieAt(cube, ...s.pos);
      return c.stickers[s.faces[0]] !== centers[s.faces[0]] || c.stickers[s.faces[1]] !== centers[s.faces[1]];
    });
    if (unsolvedMid.length === 0) break;

    // Look for middle-layer edge (neither sticker is cU nor cD) in U layer
    let candidateInU: { cubie: Cubie; side: FaceKey } | null = null;
    for (const ue of uEdgeCoords) {
      const c = findCubieAt(cube, ...ue.pos);
      const cols = Object.values(c.stickers) as ColorKey[];
      if (!cols.includes(cU) && !cols.includes(cD)) {
        candidateInU = { cubie: c, side: ue.side };
        break;
      }
    }

    if (!candidateInU) {
      // Pop an unsolved middle slot out to U
      const stuck = unsolvedMid[0];
      const stuckCubie = findCubieAt(cube, ...stuck.pos);
      // Put stuck slot at FR (1, 0, 1):
      // FR=0, FL=1(y'), BL=2(y2), BR=3(y)
      let yTurns = 0;
      if (stuck.pos[0] === -1 && stuck.pos[2] === 1) yTurns = 3;
      else if (stuck.pos[0] === -1 && stuck.pos[2] === -1) yTurns = 2;
      else if (stuck.pos[0] === 1 && stuck.pos[2] === -1) yTurns = 1;
      const yMoves = rotateYCountToMoves(yTurns);
      if (yMoves.length > 0) {
        pushMoves(yMoves, {
          stageId: 3,
          stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
          substepTitle: 'หันหาขอบชั้น 2 ที่ใส่ผิดตำแหน่ง',
          highlightCubieIds: [stuckCubie.id],
          recommendedView: 'default',
          explanationFn: () => 'หมุนทั้งลูกให้ขอบที่อยู่ผิดตำแหน่งมาอยู่ทางหน้า-ขวา (FR)',
        });
      }
      pushMoves("U R U' R' U' F' U F", {
        stageId: 3,
        stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
        substepTitle: 'ดันขอบที่ค้างชั้น 2 ขึ้นมาชั้นบน',
        algorithmName: 'Middle Edge Pop (สูตรขวา)',
        formulaPattern: "U R U' R' U' F' U F",
        highlightCubieIds: [stuckCubie.id],
        recommendedView: 'default',
        explanationFn: () => 'ใช้สูตรใส่ขอบด้านขวาเพื่อสับเปลี่ยนเอาชิ้นที่ค้างชั้น 2 ขึ้นมาชั้นบน',
      });
      continue;
    }

    // Align candidateInU's side color to its matching center, then face that center with y
    const sideColor = candidateInU.cubie.stickers[candidateInU.side]!;
    const topColor = candidateInU.cubie.stickers.U!;
    // Find which face currently has center === sideColor
    centers = getCenterColors(cube);
    const faceOrderCW: FaceKey[] = ['F', 'L', 'B', 'R']; // U turns move F -> L -> B -> R!
    const currentIdx = faceOrderCW.indexOf(candidateInU.side);
    const matchingFace = (['F', 'L', 'B', 'R'] as FaceKey[]).find((f) => centers[f] === sideColor)!;
    const targetIdx = faceOrderCW.indexOf(matchingFace);

    const uTurns = (targetIdx - currentIdx + 4) % 4;
    const uMoves = turnUCountToMoves(uTurns);
    if (uMoves.length > 0) {
      pushMoves(uMoves, {
        stageId: 3,
        stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
        substepTitle: `จับคู่สี ${COLOR_META[sideColor].nameTh} กับจุดกลาง`,
        highlightCubieIds: [candidateInU.cubie.id],
        recommendedView: 'default',
        explanationFn: () => `หมุนชั้นบน (U) ให้สี${COLOR_META[sideColor].nameTh}เรียงตรงกับจุดกลางสีเดียวกัน`,
      });
    }

    // Rotate y so matchingFace becomes F!
    // In faceOrderCW = [F, L, B, R], y turns move F->L->B->R, wait: y moves R->F, F->L, L->B, B->R!
    // So to bring L to F: y' (3); B to F: y2 (2); R to F: y (1)
    const yMap: Record<FaceKey, number> = { F: 0, R: 1, B: 2, L: 3, U: 0, D: 0 };
    const yMoves = rotateYCountToMoves(yMap[matchingFace]);
    if (yMoves.length > 0) {
      pushMoves(yMoves, {
        stageId: 3,
        stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
        substepTitle: `หันหน้า ${COLOR_META[sideColor].nameTh} เข้าหาตัว`,
        highlightCubieIds: [candidateInU.cubie.id],
        recommendedView: 'default',
        explanationFn: () => `หมุนทั้งลูกให้หน้าสี${COLOR_META[sideColor].nameTh}มาอยู่ด้านหน้า (F)`,
      });
    }

    centers = getCenterColors(cube);
    const pieceDesc = `${COLOR_META[sideColor].nameTh}-${COLOR_META[topColor].nameTh}`;
    if (topColor === centers.R) {
      pushMoves("U R U' R' U' F' U F", {
        stageId: 3,
        stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
        substepTitle: `ใส่ขอบ ${pieceDesc} ไปด้านขวา (FR)`,
        algorithmName: 'Middle Layer Right',
        formulaPattern: "U R U' R' U' F' U F",
        highlightCubieIds: [candidateInU.cubie.id],
        recommendedView: 'default',
        explanationFn: () => 'สีด้านบนตรงกับฝั่งขวา ใช้สูตรใส่ขอบชั้น 2 ด้านขวา',
      });
    } else {
      pushMoves("U' L' U L U F U' F'", {
        stageId: 3,
        stageTitle: 'ชั้นที่ 2 (3/7): ขอบชั้นกลาง (Middle Layer)',
        substepTitle: `ใส่ขอบ ${pieceDesc} ไปด้านซ้าย (FL)`,
        algorithmName: 'Middle Layer Left',
        formulaPattern: "U' L' U L U F U' F'",
        highlightCubieIds: [candidateInU.cubie.id],
        recommendedView: 'default',
        explanationFn: () => 'สีด้านบนตรงกับฝั่งซ้าย ใช้สูตรใส่ขอบชั้น 2 ด้านซ้าย',
      });
    }
  }

  // ==================== STAGE 4: YELLOW CROSS ====================
  const getYellowEdgeFlags = () => {
    const uf = findCubieAt(cube, 0, 1, 1).stickers.U === cU;
    const ur = findCubieAt(cube, 1, 1, 0).stickers.U === cU;
    const ub = findCubieAt(cube, 0, 1, -1).stickers.U === cU;
    const ul = findCubieAt(cube, -1, 1, 0).stickers.U === cU;
    return { uf, ur, ub, ul, count: [uf, ur, ub, ul].filter(Boolean).length };
  };

  for (let guard = 0; guard < 3; guard++) {
    const flags = getYellowEdgeFlags();
    if (flags.count === 4) break;
    const topEdgeIds = [
      findCubieAt(cube, 0, 1, 1).id,
      findCubieAt(cube, 1, 1, 0).id,
      findCubieAt(cube, 0, 1, -1).id,
      findCubieAt(cube, -1, 1, 0).id,
    ];

    if (flags.count === 0) {
      pushMoves("F R U R' U' F'", {
        stageId: 4,
        stageTitle: 'ชั้นสุดท้าย (4/7): กากบาทเหลือง (Yellow Cross)',
        substepTitle: 'กรณีจุดกลาง (Dot) → สร้างรูปตัว L',
        algorithmName: 'Yellow Cross (F R U R\' U\' F\')',
        formulaPattern: "F R U R' U' F'",
        highlightCubieIds: topEdgeIds,
        recommendedView: 'top-front',
        explanationFn: () => 'ยังไม่มีขอบเหลืองหงายขึ้น ใช้สูตร F R U R\' U\' F\' เพื่อสร้างรูปตัว L',
      });
    } else if ((flags.uf && flags.ub) || (flags.ur && flags.ul)) {
      // Line case -> align horizontally (UL & UR)
      if (flags.uf && flags.ub) {
        pushMoves('U', {
          stageId: 4,
          stageTitle: 'ชั้นสุดท้าย (4/7): กากบาทเหลือง (Yellow Cross)',
          substepTitle: 'จัดเส้นตรงเหลืองให้อยู่แนวนอน',
          highlightCubieIds: topEdgeIds,
          recommendedView: 'top-front',
          explanationFn: () => 'หมุน U ให้เส้นตรงสีเหลืองวางตัวในแนวนอน (ซ้าย-ขวา)',
        });
      }
      pushMoves("F R U R' U' F'", {
        stageId: 4,
        stageTitle: 'ชั้นสุดท้าย (4/7): กากบาทเหลือง (Yellow Cross)',
        substepTitle: 'กรณีเส้นตรง (Line) → สร้างกากบาทเหลือง',
        algorithmName: 'Yellow Cross (F R U R\' U\' F\')',
        formulaPattern: "F R U R' U' F'",
        highlightCubieIds: topEdgeIds,
        recommendedView: 'top-front',
        explanationFn: () => 'ใช้สูตร F R U R\' U\' F\' จากเส้นตรงแนวนอน จะได้กากบาทเหลืองสมบูรณ์',
      });
    } else {
      // L-shape -> rotate U so UB & UL are yellow (9 o'clock!)
      let uNeeded = 0;
      if (flags.ul && flags.uf) uNeeded = 1;      // U moves UF->UL, UL->UB -> UB & UL!
      else if (flags.uf && flags.ur) uNeeded = 2; // U2 -> UB & UL!
      else if (flags.ur && flags.ub) uNeeded = 3; // U' moves UR->UB, UB->UL -> UB & UL!

      if (uNeeded > 0) {
        pushMoves(turnUCountToMoves(uNeeded), {
          stageId: 4,
          stageTitle: 'ชั้นสุดท้าย (4/7): กากบาทเหลือง (Yellow Cross)',
          substepTitle: 'จัดรูปตัว L ไว้ที่มุมซ้าย-บน (9 นาฬิกา)',
          highlightCubieIds: topEdgeIds,
          recommendedView: 'top-front',
          explanationFn: () => 'หมุนชั้นบน (U) ให้รูปตัว L อยู่ด้านหลัง-ซ้าย (ตำแหน่ง 9 นาฬิกา)',
        });
      }
      pushMoves("F U R U' R' F'", {
        stageId: 4,
        stageTitle: 'ชั้นสุดท้าย (4/7): กากบาทเหลือง (Yellow Cross)',
        substepTitle: 'กรณีรูปตัว L (Hook) → สร้างกากบาทเหลือง',
        algorithmName: 'Yellow L-Shape Shortcut',
        formulaPattern: "F U R U' R' F'",
        highlightCubieIds: topEdgeIds,
        recommendedView: 'top-front',
        explanationFn: () => 'ใช้สูตรตัว L (F U R U\' R\' F\') รอบเดียวได้กากบาทเหลืองทันที',
      });
    }
  }

  // ==================== STAGE 5: ALIGN YELLOW EDGES (SUNE) ====================
  const countAlignedUEdges = (testCube: Cubie[]) => {
    const c = getCenterColors(testCube);
    const uf = findCubieAt(testCube, 0, 1, 1).stickers.F === c.F;
    const ur = findCubieAt(testCube, 1, 1, 0).stickers.R === c.R;
    const ub = findCubieAt(testCube, 0, 1, -1).stickers.B === c.B;
    const ul = findCubieAt(testCube, -1, 1, 0).stickers.L === c.L;
    return { uf, ur, ub, ul, total: [uf, ur, ub, ul].filter(Boolean).length };
  };

  for (let guard = 0; guard < 3; guard++) {
    let bestU = 0;
    let bestInfo = countAlignedUEdges(cube);
    for (let u = 1; u < 4; u++) {
      const sim = applyMoves(cube, turnUCountToMoves(u));
      const info = countAlignedUEdges(sim);
      if (info.total > bestInfo.total) {
        bestInfo = info;
        bestU = u;
      }
    }

    if (bestU > 0) {
      pushMoves(turnUCountToMoves(bestU), {
        stageId: 5,
        stageTitle: 'ชั้นสุดท้าย (5/7): จัดสีขอบเหลือง (Align Yellow Edges)',
        substepTitle: 'หมุนชั้นบนจับคู่สีขอบที่ตรงมากที่สุด',
        recommendedView: 'top-front',
        explanationFn: () => 'หมุนชั้นบน (U) เพื่อเช็กว่ามีขอบด้านข้างตรงกับสีกลางกี่คู่',
      });
    }

    const cur = countAlignedUEdges(cube);
    if (cur.total === 4) break;

    if ((cur.uf && cur.ub) || (cur.ur && cur.ul)) {
      // Opposite 2 matching edges -> Sune converts to adjacent pair
      pushMoves("R U R' U R U2 R'", {
        stageId: 5,
        stageTitle: 'ชั้นสุดท้าย (5/7): จัดสีขอบเหลือง (Align Yellow Edges)',
        substepTitle: 'สลับขอบคู่ตรงข้ามด้วยสูตร Sune',
        algorithmName: 'Sune',
        formulaPattern: "R U R' U R U2 R'",
        recommendedView: 'top-front',
        explanationFn: () => 'เมื่อขอบตรงข้ามกันตรง 2 ด้าน ให้ใช้สูตร Sune (R U R\' U R U2 R\') เพื่อเปลี่ยนเป็นตรงติดกัน 2 ด้าน',
      });
    } else {
      // Adjacent 2 matching edges -> rotate y so matching pair is at UB & UR!
      let yNeeded = 0;
      if (cur.ub && cur.ur) yNeeded = 0;
      else if (cur.ul && cur.ub) yNeeded = 1; // y moves L->B, B->R -> UB & UR!
      else if (cur.uf && cur.ul) yNeeded = 2; // y2 -> UB & UR!
      else if (cur.ur && cur.uf) yNeeded = 3; // y' moves F->R, R->B -> UB & UR!

      if (yNeeded > 0) {
        pushMoves(rotateYCountToMoves(yNeeded), {
          stageId: 5,
          stageTitle: 'ชั้นสุดท้าย (5/7): จัดสีขอบเหลือง (Align Yellow Edges)',
          substepTitle: 'หันด้านที่สีตรง 2 ด้านไว้ทาง ขวา และ หลัง',
          recommendedView: 'top-front',
          explanationFn: () => 'หมุนทั้งลูกให้ขอบ 2 ด้านที่สีตรงแล้วอยู่ด้านหลัง (B) และด้านขวา (R)',
        });
      }
      pushMoves("R U R' U R U2 R' U", {
        stageId: 5,
        stageTitle: 'ชั้นสุดท้าย (5/7): จัดสีขอบเหลือง (Align Yellow Edges)',
        substepTitle: 'เรียงขอบเหลืองให้ตรงครบทั้ง 4 ด้าน',
        algorithmName: 'Sune + U',
        formulaPattern: "R U R' U R U2 R' U",
        recommendedView: 'top-front',
        explanationFn: () => 'ใช้สูตร Sune ตามด้วย U เพื่อสลับขอบหน้ากับขอบซ้ายให้ตรงครบทั้ง 4 ด้าน',
      });
      break;
    }
  }

  // ==================== STAGE 6: POSITION YELLOW CORNERS (NIKLAS) ====================
  const uCornerSlots: Array<{ pos: [number, number, number]; faces: [FaceKey, FaceKey] }> = [
    { pos: [1, 1, 1], faces: ['F', 'R'] },   // URF
    { pos: [-1, 1, 1], faces: ['F', 'L'] },  // UFL
    { pos: [-1, 1, -1], faces: ['B', 'L'] }, // ULB
    { pos: [1, 1, -1], faces: ['B', 'R'] },  // UBR
  ];

  const getPositionedUCorners = () => {
    const c = getCenterColors(cube);
    return uCornerSlots.map((slot) => {
      const cubie = findCubieAt(cube, ...slot.pos);
      const ok = sameColorSet(Object.values(cubie.stickers) as ColorKey[], [
        c.U,
        c[slot.faces[0]],
        c[slot.faces[1]],
      ]);
      return { slot, cubie, ok };
    });
  };

  for (let guard = 0; guard < 4; guard++) {
    const status = getPositionedUCorners();
    const okCount = status.filter((s) => s.ok).length;
    if (okCount === 4) break;

    if (okCount === 0) {
      pushMoves("U R U' L' U R' U' L", {
        stageId: 6,
        stageTitle: 'ชั้นสุดท้าย (6/7): จัดตำแหน่งมุมเหลือง (Position Corners)',
        substepTitle: 'หามุมแรกที่เข้าตำแหน่งด้วยสูตร Niklas',
        algorithmName: 'Niklas',
        formulaPattern: "U R U' L' U R' U' L",
        recommendedView: 'top-front',
        explanationFn: () => 'ยังไม่มีมุมไหนตรงตำแหน่ง ใช้สูตร Niklas (U R U\' L\' U R\' U\' L) 1 รอบเพื่อให้เกิดมุมที่ตรงตำแหน่ง',
      });
      continue;
    }

    // Rotate y so a correctly positioned corner is at URF (index 0)
    const okIdx = status.findIndex((s) => s.ok);
    // In uCornerSlots: 0=URF, 1=UFL, 2=ULB, 3=UBR
    // y moves URF->UFL->ULB->UBR, Wait: let's check y!
    // y = cw around +Y -> (x,y,z)->(-z,y,x): (1,1,1) -> (-1,1,1) [URF -> UFL] -> (-1,1,-1) [ULB] -> (1,1,-1) [UBR]!
    // So to bring UFL(1) -> URF(0) requires y' (3); ULB(2) -> y2 (2); UBR(3) -> y (1).
    const ySteps = (4 - okIdx) % 4;
    const yMoves = rotateYCountToMoves(ySteps);
    if (yMoves.length > 0) {
      pushMoves(yMoves, {
        stageId: 6,
        stageTitle: 'ชั้นสุดท้าย (6/7): จัดตำแหน่งมุมเหลือง (Position Corners)',
        substepTitle: 'หันมุมที่ถูกตำแหน่งแล้วมาไว้ด้านหน้า-ขวา (URF)',
        highlightCubieIds: [status[okIdx].cubie.id],
        recommendedView: 'top-front',
        explanationFn: () => 'หมุนทั้งลูกให้มุมที่ตำแหน่งถูกต้องแล้วอยู่มุมบน-หน้า-ขวา (URF)',
      });
    }

    const fixedId = findCubieAt(cube, 1, 1, 1).id;
    pushMoves("U R U' L' U R' U' L", {
      stageId: 6,
      stageTitle: 'ชั้นสุดท้าย (6/7): จัดตำแหน่งมุมเหลือง (Position Corners)',
      substepTitle: 'หมุนสลับอีก 3 มุมให้ตรงตำแหน่ง (ยึดมุมหน้า-ขวาไว้)',
      algorithmName: 'Niklas',
      formulaPattern: "U R U' L' U R' U' L",
      highlightCubieIds: [fixedId],
      recommendedView: 'top-front',
      explanationFn: () => 'สูตร Niklas จะล็อกมุมหน้า-ขวาไว้ แล้วหมุนวนตำแหน่งอีก 3 มุมที่เหลือ',
    });
  }

  // ==================== STAGE 7: ORIENT YELLOW CORNERS (R' D' R D) ====================
  const getUnorientedCorners = () => {
    return uCornerSlots
      .map((s) => findCubieAt(cube, ...s.pos))
      .filter((c) => c.stickers.U !== cU);
  };

  if (getUnorientedCorners().length > 0) {
    // Rotate y once so the first unoriented corner is already at URF if possible
    const firstUnorientedIdx = uCornerSlots.findIndex(
      (s) => findCubieAt(cube, ...s.pos).stickers.U !== cU
    );
    const yMoves = rotateYCountToMoves((4 - firstUnorientedIdx) % 4);
    if (yMoves.length > 0) {
      pushMoves(yMoves, {
        stageId: 7,
        stageTitle: 'ชั้นสุดท้าย (7/7): พลิกมุมเหลืองปิดเกม (Orient Corners)',
        substepTitle: 'หันมุมที่ยังไม่หงายสีเหลืองมาไว้ด้านหน้า-ขวา (URF)',
        recommendedView: 'top-front',
        explanationFn: () => 'หมุนทั้งลูกตั้งหลักให้มุมแรกที่ต้องพลิกอยู่มุมบน-หน้า-ขวา (และห้ามหมุนทั้งลูกอีกจนกว่าจะจบขั้นนี้)',
      });
    }

    let cornerCounter = 0;
    for (let guard = 0; guard < 4; guard++) {
      if (getUnorientedCorners().length === 0) break;

      // Turn U (never y!) to bring an unoriented corner to URF
      let uNeeded = 0;
      for (let u = 0; u < 4; u++) {
        const sim = applyMoves(cube, turnUCountToMoves(u));
        if (findCubieAt(sim, 1, 1, 1).stickers.U !== cU) {
          uNeeded = u;
          break;
        }
      }

      if (uNeeded > 0) {
        pushMoves(turnUCountToMoves(uNeeded), {
          stageId: 7,
          stageTitle: 'ชั้นสุดท้าย (7/7): พลิกมุมเหลืองปิดเกม (Orient Corners)',
          substepTitle: 'หมุนเฉพาะชั้นบน (U) เลื่อนมุมถัดไปมาที่ URF',
          recommendedView: 'top-front',
          explanationFn: () => 'สำคัญ: หมุนเฉพาะชั้นบน (U) เลื่อนมุมที่ยังไม่หงายเหลืองมาไว้หน้า-ขวา (ห้ามหมุนทั้งลูก!)',
        });
      }

      cornerCounter++;
      const targetCorner = findCubieAt(cube, 1, 1, 1);
      for (let rep = 0; rep < 5; rep++) {
        if (findCubieAt(cube, 1, 1, 1).stickers.U === cU) break;
        pushMoves("R' D' R D", {
          stageId: 7,
          stageTitle: 'ชั้นสุดท้าย (7/7): พลิกมุมเหลืองปิดเกม (Orient Corners)',
          substepTitle: `พลิกมุมที่ ${cornerCounter} ด้วยสูตร R' D' R D`,
          algorithmName: "R' D' R D",
          formulaPattern: "R' D' R D",
          highlightCubieIds: [targetCorner.id],
          recommendedView: 'top-front',
          explanationFn: () =>
            'ทำซ้ำชุด R\' D\' R D จนสีเหลืองหงายขึ้นด้านบน (ชั้นล่างอาจดูเละชั่วคราว ไม่ต้องตกใจ เดี๋ยวจะกลับมาเรียงเองเมื่อพลิกครบ!)',
        });
      }
    }
  }

  // Final AUF (align U layer with F center)
  centers = getCenterColors(cube);
  for (let u = 0; u < 4; u++) {
    const sim = applyMoves(cube, turnUCountToMoves(u));
    if (findCubieAt(sim, 0, 1, 1).stickers.F === centers.F) {
      if (u > 0) {
        pushMoves(turnUCountToMoves(u), {
          stageId: 7,
          stageTitle: 'ชั้นสุดท้าย (7/7): พลิกมุมเหลืองปิดเกม (Orient Corners)',
          substepTitle: 'หมุนชั้นบนปิดท้ายให้ครบทั้ง 6 หน้า!',
          recommendedView: 'default',
          explanationFn: () => 'หมุนชั้นบน (U) ครั้งสุดท้ายให้สีทุกด้านตรงกัน สมบูรณ์ 100%!',
        });
      }
      break;
    }
  }

  if (!isCubeSolved(cube)) {
    throw new Error('Beginner solver did not reach solved state — please inspect input parity');
  }

  return {
    mode: 'beginner',
    steps,
    totalMoves: steps.length,
    alreadySolved: steps.length === 0,
    durationMs: Math.round((performance.now() - startMs) * 100) / 100,
  };
}
