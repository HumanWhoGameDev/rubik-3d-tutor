import Cube from 'cubejs';
import { cubeToFacelets, describeMoveTh, isCubeSolved, parseAlgorithm } from './cube';
import type { Cubie, SolveResult, SolveStep } from './types';
import { faceletsToKociembaString } from './validator';

let solverInitialized = false;

export function ensureCubeJsInitialized(): void {
  if (!solverInitialized) {
    Cube.initSolver();
    solverInitialized = true;
  }
}

export function solveOptimalSync(cubies: Cubie[]): SolveResult {
  const startMs = performance.now();
  if (isCubeSolved(cubies)) {
    return {
      mode: 'optimal',
      steps: [],
      totalMoves: 0,
      alreadySolved: true,
      durationMs: Math.round((performance.now() - startMs) * 100) / 100,
    };
  }

  ensureCubeJsInitialized();
  const facelets = cubeToFacelets(cubies);
  const kociemba = faceletsToKociembaString(facelets);
  const c = Cube.fromString(kociemba);
  const rawSolution: string = c.solve();
  const moves = parseAlgorithm(rawSolution);

  const steps: SolveStep[] = moves.map((mv, idx) => ({
    index: idx,
    move: mv,
    stageId: 0,
    stageTitle: 'โหมดแก้ไวที่สุด (Kociemba Two-Phase)',
    substepTitle: `ขั้นที่ ${idx + 1} จาก ${moves.length}`,
    algorithmName: 'Optimal Solver',
    formulaPattern: moves.join(' '),
    explanationTh: `${describeMoveTh(mv)} — เส้นทางสั้นที่สุดในการกลับสู่หน้าสมบูรณ์`,
    recommendedView: 'default',
  }));

  return {
    mode: 'optimal',
    steps,
    totalMoves: steps.length,
    alreadySolved: steps.length === 0,
    durationMs: Math.round((performance.now() - startMs) * 100) / 100,
  };
}
