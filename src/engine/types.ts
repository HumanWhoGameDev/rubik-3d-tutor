export type FaceKey = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export type ColorKey = 'W' | 'Y' | 'G' | 'B' | 'R' | 'O';

export type AxisKey = 'x' | 'y' | 'z';

export interface Cubie {
  /** Immutable home coordinate identifier e.g. "1,-1,1" */
  id: string;
  /** Original home position when solved */
  home: [number, number, number];
  /** Current position in {-1, 0, 1}^3 */
  pos: [number, number, number];
  /** Sticker colors currently facing each world direction */
  stickers: Partial<Record<FaceKey, ColorKey>>;
}

export interface ColorMeta {
  key: ColorKey;
  nameTh: string;
  nameEn: string;
  hex: string;
  borderHex: string;
  textContrast: 'dark' | 'light';
}

export interface FaceOrientationHint {
  face: FaceKey;
  labelTh: string;
  shortTh: string;
  topHintFace: FaceKey;
  rightHintFace: FaceKey;
  leftHintFace: FaceKey;
  bottomHintFace: FaceKey;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  colorCounts: Record<ColorKey, number>;
  detailTh: string;
}

export interface SolveStep {
  index: number;
  move: string;
  stageId: number;
  stageTitle: string;
  substepTitle: string;
  algorithmName?: string;
  formulaPattern?: string;
  explanationTh: string;
  highlightCubieIds?: string[];
  recommendedView?: 'default' | 'bottom-front' | 'top-front';
}

export interface SolveResult {
  mode: 'beginner' | 'optimal';
  steps: SolveStep[];
  totalMoves: number;
  alreadySolved: boolean;
  durationMs: number;
}

export interface AlgorithmAlternative {
  label: string;
  moves: string;
  noteTh?: string;
}

export interface AlgorithmEntry {
  id: string;
  category: 'notation' | 'beginner' | 'f2l' | 'oll' | 'pll' | 'pattern';
  shapeGroup?: string;
  sortOrder?: number;
  name: string;
  nameTh: string;
  moves: string;
  alternatives?: AlgorithmAlternative[];
  setupMoves?: string;
  triggerHint?: string;
  whenToUseTh: string;
  tipsTh: string;
  difficulty: 'เริ่มต้น' | 'กลาง' | 'โปร';
  popular?: boolean;
}

export interface AlgorithmsCatalog {
  version: string;
  updatedAt: string;
  source: string;
  notations: Array<{
    symbol: string;
    titleTh: string;
    faceTh: string;
    directionTh: string;
    degrees: number;
    category: 'basic' | 'slice' | 'rotation' | 'wide';
  }>;
  stages: Array<{
    id: number;
    titleTh: string;
    subtitleTh: string;
    goalTh: string;
    keyFormula: string;
    demoMoves?: string;
  }>;
  algorithms: AlgorithmEntry[];
}
