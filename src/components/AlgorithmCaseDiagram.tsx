import React, { useMemo } from 'react';
import {
  applyMoves,
  COLOR_META,
  createSolvedCube,
  cubeToFacelets,
  getCenterColors,
  invertAlgorithm,
} from '../engine/cube';
import type { ColorKey, Cubie, FaceKey } from '../engine/types';

// Grid cell coordinates (col 0..2, row 0..2) for each U-layer (x, z)
function xzToCell(x: number, z: number): { col: number; row: number } {
  return { col: x + 1, row: z + 1 };
}

function sameColors(a: ColorKey[], b: ColorKey[]): boolean {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((v, i) => v === sb[i]);
}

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

interface TopCaseDiagramProps {
  moves: string;
  variant: 'oll' | 'pll';
  size?: number;
}

export const TopCaseDiagram: React.FC<TopCaseDiagramProps> = ({
  moves,
  variant,
  size = 64,
}) => {
  const data = useMemo(() => {
    const setupCubies = applyMoves(createSolvedCube(), invertAlgorithm(moves));
    const facelets = cubeToFacelets(setupCubies);
    const centers = getCenterColors(setupCubies);
    const uColor = facelets[4];

    // Top 3x3 U facelets (0..8)
    const uCells = facelets.slice(0, 9);

    // Side sticker bars matching U edges:
    // Top (B): 47,46,45 | Right (R): 11,10,9 | Bottom (F): 18,19,20 | Left (L): 36,37,38
    const topBars = [facelets[47], facelets[46], facelets[45]];
    const rightBars = [facelets[11], facelets[10], facelets[9]];
    const bottomBars = [facelets[18], facelets[19], facelets[20]];
    const leftBars = [facelets[36], facelets[37], facelets[38]];

    // Compute PLL permutation arrows
    const arrows: Array<{
      from: [number, number];
      to: [number, number];
      bidir: boolean;
    }> = [];

    if (variant === 'pll') {
      const pairs: Array<{ fromKey: string; toKey: string; from: [number, number]; to: [number, number] }> = [];
      for (const slot of U_SLOTS) {
        const cubie = setupCubies.find(
          (c) => c.pos[0] === slot.pos[0] && c.pos[1] === 1 && c.pos[2] === slot.pos[2]
        );
        if (!cubie) continue;
        const cubieColors = Object.values(cubie.stickers) as ColorKey[];
        const targetSlot = U_SLOTS.find((ts) =>
          sameColors(cubieColors, [
            centers.U,
            ...ts.sideFaces.map((f) => centers[f]),
          ])
        );
        if (!targetSlot) continue;
        if (
          targetSlot.pos[0] === slot.pos[0] &&
          targetSlot.pos[2] === slot.pos[2]
        ) {
          continue;
        }
        const fromC = xzToCell(slot.pos[0], slot.pos[2]);
        const toC = xzToCell(targetSlot.pos[0], targetSlot.pos[2]);
        pairs.push({
          fromKey: `${fromC.col},${fromC.row}`,
          toKey: `${toC.col},${toC.row}`,
          from: [fromC.col, fromC.row],
          to: [toC.col, toC.row],
        });
      }

      const handled = new Set<string>();
      for (const p of pairs) {
        const revKey = `${p.toKey}->${p.fromKey}`;
        const fwdKey = `${p.fromKey}->${p.toKey}`;
        if (handled.has(fwdKey) || handled.has(revKey)) continue;
        const hasReverse = pairs.some(
          (other) => other.fromKey === p.toKey && other.toKey === p.fromKey
        );
        handled.add(fwdKey);
        if (hasReverse) handled.add(revKey);
        arrows.push({ from: p.from, to: p.to, bidir: hasReverse });
      }
    }

    return { uColor, uCells, topBars, rightBars, bottomBars, leftBars, arrows };
  }, [moves, variant]);

  // SVG coordinate system 0..100 (extra outer padding for merged bars & headlight brackets)
  const pad = 16;
  const gridSize = 68;
  const cellSize = gridSize / 3;
  const barGap = 2.2;

  const cellCenter = (col: number, row: number): [number, number] => [
    pad + col * cellSize + cellSize / 2,
    pad + row * cellSize + cellSize / 2,
  ];

  // Render one side's 3 stickers for PLL with visual landmarks:
  // - Full 3-Bar (c0===c1===c2): merged giant bar + crisp outline
  // - 2-Block (c0===c1 or c1===c2): merged 2-cell thick bar
  // - Headlights (c0===c2!==c1): prominent corners + subtle outer connecting bracket
  // - Unmatched singletons: slim & subdued so landmarks stand out immediately
  const renderPllSideStrip = (
    side: 'top' | 'bottom' | 'left' | 'right',
    colors: [ColorKey, ColorKey, ColorKey]
  ) => {
    const [c0, c1, c2] = colors;
    const isFullBar = c0 === c1 && c1 === c2;
    const isLeftBlock = !isFullBar && c0 === c1;
    const isRightBlock = !isFullBar && c1 === c2;
    const isHeadlights = !isFullBar && c0 === c2;

    const isHorizontal = side === 'top' || side === 'bottom';
    const makeRect = (
      key: string,
      startIdx: number,
      spanCells: number,
      thick: number,
      colKey: ColorKey,
      emphasized: boolean,
      dimmed: boolean
    ) => {
      const spanLen = spanCells * cellSize - 3.6;
      const alongStart = pad + startIdx * cellSize + 1.8;
      let x = 0;
      let y = 0;
      let w = 0;
      let h = 0;
      if (isHorizontal) {
        x = alongStart;
        w = spanLen;
        h = thick;
        y = side === 'top' ? pad - barGap - thick : pad + gridSize + barGap;
      } else {
        y = alongStart;
        h = spanLen;
        w = thick;
        x = side === 'left' ? pad - barGap - thick : pad + gridSize + barGap;
      }
      return (
        <rect
          key={key}
          x={x}
          y={y}
          width={w}
          height={h}
          rx={emphasized ? 2.6 : 1.8}
          fill={COLOR_META[colKey].hex}
          fillOpacity={dimmed ? 0.58 : 1}
          stroke={emphasized ? '#f8fafc' : 'none'}
          strokeOpacity={emphasized ? (spanCells === 3 ? 0.85 : 0.55) : 0}
          strokeWidth={spanCells === 3 ? 0.9 : 0.65}
        />
      );
    };

    if (isFullBar) {
      return makeRect(`${side}-full`, 0, 3, 8.6, c0, true, false);
    }

    if (isLeftBlock) {
      return (
        <g key={`${side}-lb`}>
          {makeRect(`${side}-b01`, 0, 2, 7.6, c0, true, false)}
          {makeRect(`${side}-s2`, 2, 1, 4.2, c2, false, true)}
        </g>
      );
    }

    if (isRightBlock) {
      return (
        <g key={`${side}-rb`}>
          {makeRect(`${side}-s0`, 0, 1, 4.2, c0, false, true)}
          {makeRect(`${side}-b12`, 1, 2, 7.6, c1, true, false)}
        </g>
      );
    }

    if (isHeadlights) {
      // Connect the two matching corner headlights with a clean outer bracket
      const hlThick = 6.4;
      const cA = pad + 0.5 * cellSize;
      const cB = pad + 2.5 * cellSize;
      let bracketD = '';
      if (side === 'top') {
        const yIn = pad - barGap - hlThick - 0.5;
        const yOut = yIn - 2.4;
        bracketD = `M ${cA} ${yIn} L ${cA} ${yOut} L ${cB} ${yOut} L ${cB} ${yIn}`;
      } else if (side === 'bottom') {
        const yIn = pad + gridSize + barGap + hlThick + 0.5;
        const yOut = yIn + 2.4;
        bracketD = `M ${cA} ${yIn} L ${cA} ${yOut} L ${cB} ${yOut} L ${cB} ${yIn}`;
      } else if (side === 'left') {
        const xIn = pad - barGap - hlThick - 0.5;
        const xOut = xIn - 2.4;
        bracketD = `M ${xIn} ${cA} L ${xOut} ${cA} L ${xOut} ${cB} L ${xIn} ${cB}`;
      } else {
        const xIn = pad + gridSize + barGap + hlThick + 0.5;
        const xOut = xIn + 2.4;
        bracketD = `M ${xIn} ${cA} L ${xOut} ${cA} L ${xOut} ${cB} L ${xIn} ${cB}`;
      }
      return (
        <g key={`${side}-hl`}>
          {makeRect(`${side}-h0`, 0, 1, hlThick, c0, true, false)}
          {makeRect(`${side}-m1`, 1, 1, 3.8, c1, false, true)}
          {makeRect(`${side}-h2`, 2, 1, hlThick, c2, true, false)}
          <path
            d={bracketD}
            fill="none"
            stroke="#cbd5e1"
            strokeWidth={1.05}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.78}
          />
        </g>
      );
    }

    return (
      <g key={`${side}-all3`}>
        {makeRect(`${side}-0`, 0, 1, 4.4, c0, false, true)}
        {makeRect(`${side}-1`, 1, 1, 4.4, c1, false, true)}
        {makeRect(`${side}-2`, 2, 1, 4.4, c2, false, true)}
      </g>
    );
  };

  const renderOllSideStrip = (
    side: 'top' | 'bottom' | 'left' | 'right',
    colors: [ColorKey, ColorKey, ColorKey]
  ) => {
    const flags = colors.map((c) => c === data.uColor);
    const [b0, b1, b2] = flags;
    const isHorizontal = side === 'top' || side === 'bottom';
    const thick = 6.2;

    const makeOllBar = (key: string, startIdx: number, spanCells: number) => {
      const spanLen = spanCells * cellSize - 3.6;
      const alongStart = pad + startIdx * cellSize + 1.8;
      const x = isHorizontal ? alongStart : side === 'left' ? pad - barGap - thick : pad + gridSize + barGap;
      const y = isHorizontal ? (side === 'top' ? pad - barGap - thick : pad + gridSize + barGap) : alongStart;
      return (
        <rect
          key={key}
          x={x}
          y={y}
          width={isHorizontal ? spanLen : thick}
          height={isHorizontal ? thick : spanLen}
          rx={2.2}
          fill="#d4a72c"
        />
      );
    };

    if (b0 && b1 && b2) return makeOllBar(`${side}-all`, 0, 3);
    if (b0 && b1) return makeOllBar(`${side}-01`, 0, 2);
    if (b1 && b2) return makeOllBar(`${side}-12`, 1, 2);
    return (
      <g key={`${side}-ind`}>
        {b0 && makeOllBar(`${side}-0`, 0, 1)}
        {b1 && makeOllBar(`${side}-1`, 1, 1)}
        {b2 && makeOllBar(`${side}-2`, 2, 1)}
      </g>
    );
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0"
    >
      <defs>
        <marker
          id={`arrow-${variant}-${size}`}
          markerWidth="3.2"
          markerHeight="3.2"
          refX="2.4"
          refY="1.6"
          orient="auto"
        >
          <path d="M0,0.3 L2.9,1.6 L0,2.9 z" fill="#f8fafc" stroke="#020617" strokeWidth="0.45" strokeLinejoin="round" />
        </marker>
        <marker
          id={`arrow-rev-${variant}-${size}`}
          markerWidth="3.2"
          markerHeight="3.2"
          refX="0.8"
          refY="1.6"
          orient="auto"
        >
          <path d="M2.9,0.3 L0,1.6 L2.9,2.9 z" fill="#f8fafc" stroke="#020617" strokeWidth="0.45" strokeLinejoin="round" />
        </marker>
      </defs>

      {/* Side Bars (PLL uses landmark grouping: 3-bar, 2-block, headlights; OLL uses yellow orientation bars) */}
      {variant === 'pll' ? (
        <>
          {renderPllSideStrip('top', data.topBars as [ColorKey, ColorKey, ColorKey])}
          {renderPllSideStrip('bottom', data.bottomBars as [ColorKey, ColorKey, ColorKey])}
          {renderPllSideStrip('left', data.leftBars as [ColorKey, ColorKey, ColorKey])}
          {renderPllSideStrip('right', data.rightBars as [ColorKey, ColorKey, ColorKey])}
        </>
      ) : (
        <>
          {renderOllSideStrip('top', data.topBars as [ColorKey, ColorKey, ColorKey])}
          {renderOllSideStrip('bottom', data.bottomBars as [ColorKey, ColorKey, ColorKey])}
          {renderOllSideStrip('left', data.leftBars as [ColorKey, ColorKey, ColorKey])}
          {renderOllSideStrip('right', data.rightBars as [ColorKey, ColorKey, ColorKey])}
        </>
      )}

      {/* 3x3 Top Face Grid (soft muted gold so side colors & arrows stay effortless to read) */}
      {data.uCells.map((colKey, idx) => {
        const r = Math.floor(idx / 3);
        const c = idx % 3;
        const isYellow = colKey === data.uColor;
        const fill =
          variant === 'oll'
            ? isYellow
              ? '#ca9e28'
              : '#283344'
            : isYellow
              ? '#8a7024'
              : COLOR_META[colKey].hex;
        return (
          <rect
            key={idx}
            x={pad + c * cellSize + 1.5}
            y={pad + r * cellSize + 1.5}
            width={cellSize - 3}
            height={cellSize - 3}
            rx={3}
            fill={fill}
            stroke="#020617"
            strokeWidth={1.2}
          />
        );
      })}

      {/* PLL Permutation Arrows (slim, clean, low-clutter) */}
      {data.arrows.map((ar, idx) => {
        const [x1, y1] = cellCenter(ar.from[0], ar.from[1]);
        const [x2, y2] = cellCenter(ar.to[0], ar.to[1]);
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const trim = 6.2;
        const sx = x1 + (dx / len) * trim;
        const sy = y1 + (dy / len) * trim;
        const ex = x2 - (dx / len) * trim;
        const ey = y2 - (dy / len) * trim;
        return (
          <g key={idx}>
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke="#020617"
              strokeWidth={2.7}
              strokeLinecap="round"
              opacity={0.78}
            />
            <line
              x1={sx}
              y1={sy}
              x2={ex}
              y2={ey}
              stroke="#f8fafc"
              strokeWidth={1.35}
              strokeLinecap="round"
              markerEnd={`url(#arrow-${variant}-${size})`}
              markerStart={ar.bidir ? `url(#arrow-rev-${variant}-${size})` : undefined}
            />
          </g>
        );
      })}
    </svg>
  );
};

interface IsometricCubeDiagramProps {
  cubies?: Cubie[];
  movesToInvert?: string;
  dimNonTop?: boolean;
  highlightLayer?: FaceKey | 'M' | 'x' | 'y' | 'z';
  notationSymbol?: string;
  size?: number;
}

/**
 * Clean 3D isometric SVG projection showing U, F, R faces of a Rubik's Cube
 * (for Beginner, F2L, Stage Roadmap, and Notation symbols).
 */
export const IsometricCubeDiagram: React.FC<IsometricCubeDiagramProps> = ({
  cubies,
  movesToInvert,
  highlightLayer,
  notationSymbol,
  size = 64,
}) => {
  const facelets = useMemo(() => {
    if (cubies) return cubeToFacelets(cubies);
    if (movesToInvert) {
      return cubeToFacelets(applyMoves(createSolvedCube(), invertAlgorithm(movesToInvert)));
    }
    return cubeToFacelets(createSolvedCube());
  }, [cubies, movesToInvert]);

  // Isometric projection from (x, y, z) in [0..3] cube space to 2D SVG
  // Slightly smaller scale leaves clean margin around cube for high-contrast 3D arrows
  const cx = 50;
  const cy = notationSymbol ? 53 : 51;
  const scale = notationSymbol ? 9.6 : 11.0;
  const cos30 = Math.cos(Math.PI / 6);
  const sin30 = 0.5;

  // Map 3D cube coordinates: u (right +x), v (up +y), w (front +z)
  // Looking from Front-Top-Right:
  // Front (+z) goes down-left, Right (+x) goes down-right, Up (+y) goes up!
  const proj = (x: number, y: number, z: number): [number, number] => {
    const dx = x - 1.5;
    const dy = y - 1.5;
    const dz = z - 1.5;
    const sx = cx + (dx - dz) * cos30 * scale;
    const sy = cy - dy * scale + (dx + dz) * sin30 * scale;
    return [sx, sy];
  };

  const polyPoints = (pts: Array<[number, number]>) =>
    pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');

  const quads: Array<{ points: string; fill: string; highlight: boolean }> = [];
  const gap = 0.08;

  const isHighlighted = (face: FaceKey, ix: number, iy: number, iz: number) => {
    if (!highlightLayer) return true;
    if (highlightLayer === 'x' || highlightLayer === 'y' || highlightLayer === 'z') return true;
    if (highlightLayer === 'U') return iy === 2;
    if (highlightLayer === 'D') return iy === 0;
    if (highlightLayer === 'R') return ix === 2;
    if (highlightLayer === 'L') return ix === 0;
    if (highlightLayer === 'F') return iz === 2;
    if (highlightLayer === 'B') return iz === 0;
    if (highlightLayer === 'M') return ix === 1;
    return face === highlightLayer;
  };

  // U face (y = 3): row z = 0..2, col x = 0..2 -> facelets 0..8
  for (let iz = 0; iz < 3; iz++) {
    for (let ix = 0; ix < 3; ix++) {
      const colKey = facelets[iz * 3 + ix];
      const p = [
        proj(ix + gap, 3, iz + gap),
        proj(ix + 1 - gap, 3, iz + gap),
        proj(ix + 1 - gap, 3, iz + 1 - gap),
        proj(ix + gap, 3, iz + 1 - gap),
      ];
      quads.push({
        points: polyPoints(p),
        fill: COLOR_META[colKey].hex,
        highlight: isHighlighted('U', ix, 2, iz),
      });
    }
  }

  // F face (z = 3) on Left-Front of isometric view: row y = 2..0, col x = 0..2 -> facelets 18..26
  // Wait: in proj, +x goes down-right and +z goes down-left!
  // Let's keep F (+z) facing Front-Left (x=0..3, y=0..3, z=3) and R (+x) facing Front-Right (x=3, y=0..3, z=3..0)!
  // Let's check: at z=3, x goes 0..3 -> from left to front-center! That's F face on left side of iso cube!
  for (let r = 0; r < 3; r++) {
    const iy = 2 - r;
    for (let ix = 0; ix < 3; ix++) {
      const colKey = facelets[18 + r * 3 + ix];
      const p = [
        proj(ix + gap, iy + 1 - gap, 3),
        proj(ix + 1 - gap, iy + 1 - gap, 3),
        proj(ix + 1 - gap, iy + gap, 3),
        proj(ix + gap, iy + gap, 3),
      ];
      quads.push({
        points: polyPoints(p),
        fill: COLOR_META[colKey].hex,
        highlight: isHighlighted('F', ix, iy, 2),
      });
    }
  }

  // R face (x = 3) on Right-Front of isometric view: row y = 2..0, z = 2..0 -> facelets 9..17
  for (let r = 0; r < 3; r++) {
    const iy = 2 - r;
    for (let c = 0; c < 3; c++) {
      const iz = 2 - c;
      const colKey = facelets[9 + r * 3 + c];
      const p = [
        proj(3, iy + 1 - gap, iz + 1 - gap),
        proj(3, iy + 1 - gap, iz + gap),
        proj(3, iy + gap, iz + gap),
        proj(3, iy + gap, iz + 1 - gap),
      ];
      quads.push({
        points: polyPoints(p),
        fill: COLOR_META[colKey].hex,
        highlight: isHighlighted('R', 2, iy, iz),
      });
    }
  }

  // Outline silhouette of cube
  const outlinePts = polyPoints([
    proj(0, 3, 0),
    proj(3, 3, 0),
    proj(3, 0, 0),
    proj(3, 0, 3),
    proj(0, 0, 3),
    proj(0, 3, 3),
  ]);

  // High-contrast curved 3D directional arrow with dark halo + 180° double-turn indicator
  const renderNotationArrow = () => {
    if (!notationSymbol) return null;
    const isPrime = notationSymbol.includes("'");
    const isDouble = notationSymbol.includes('2');
    const base = notationSymbol.replace(/['2]/g, '');

    let p1: [number, number];
    let p2: [number, number];
    let ctrl: [number, number];

    if (base === 'R' || base === 'r' || base === 'x') {
      const a = proj(2.7, 0.35, 3.15);
      const b = proj(2.7, 2.85, 1.65);
      const mid = proj(3.25, 1.85, 2.7);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'L' || base === 'l') {
      // Wrap cleanly along outer-left edge so it's unmistakable
      const a = proj(-0.25, 2.65, 1.65);
      const b = proj(-0.25, 0.25, 2.75);
      const mid = proj(-0.55, 1.45, 2.35);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'M') {
      const a = proj(1.5, 2.95, 1.65);
      const b = proj(1.5, 0.35, 3.2);
      const mid = proj(1.5, 2.35, 3.1);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'U' || base === 'u' || base === 'y') {
      const a = proj(2.8, 3.18, 0.75);
      const b = proj(0.65, 3.18, 2.85);
      const mid = proj(2.9, 3.18, 2.9);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'D' || base === 'd') {
      const a = proj(0.65, -0.25, 2.85);
      const b = proj(2.8, -0.25, 0.75);
      const mid = proj(2.9, -0.25, 2.9);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'F' || base === 'f' || base === 'z') {
      const a = proj(0.45, 2.35, 3.25);
      const b = proj(2.45, 0.85, 3.25);
      const mid = proj(2.45, 2.45, 3.35);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'S') {
      const a = proj(0.45, 2.85, 1.5);
      const b = proj(2.85, 1.15, 1.5);
      const mid = proj(2.35, 2.75, 1.5);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else if (base === 'E') {
      const a = proj(0.35, 1.5, 3.15);
      const b = proj(2.85, 1.5, 2.35);
      const mid = proj(1.85, 1.45, 3.35);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    } else {
      // B
      const a = proj(2.55, 2.85, -0.25);
      const b = proj(0.35, 2.35, -0.25);
      const mid = proj(1.45, 3.35, -0.45);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = mid;
    }

    const d = `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q ${ctrl[0].toFixed(1)} ${ctrl[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
    const strokeColor = isDouble ? '#fbbf24' : '#ffffff';
    const markerId = isDouble ? 'iso-arrow-double' : 'iso-arrow';

    return (
      <g>
        {/* Thick dark halo so arrow pops on ALL sticker colors */}
        <path
          d={d}
          fill="none"
          stroke="#020617"
          strokeWidth={7.5}
          strokeLinecap="round"
        />
        <path
          d={d}
          fill="none"
          stroke={strokeColor}
          strokeWidth={3.8}
          strokeLinecap="round"
          markerEnd={`url(#${markerId})`}
        />
        {isDouble && (
          <g transform="translate(72, 6)">
            <rect
              x="0"
              y="0"
              width="23"
              height="14"
              rx="4"
              fill="#fbbf24"
              stroke="#020617"
              strokeWidth="1.5"
            />
            <text
              x="11.5"
              y="10.2"
              textAnchor="middle"
              fontSize="9"
              fontWeight="800"
              fill="#020617"
              fontFamily="JetBrains Mono, monospace"
            >
              180°
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0 rounded-xl bg-slate-950 border border-slate-800"
    >
      <defs>
        <marker
          id="iso-arrow"
          markerWidth="5.2"
          markerHeight="5.2"
          refX="3.6"
          refY="2.6"
          orient="auto"
        >
          <path
            d="M0,0.4 L4.8,2.6 L0,4.8 z"
            fill="#ffffff"
            stroke="#020617"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        </marker>
        <marker
          id="iso-arrow-double"
          markerWidth="5.2"
          markerHeight="5.2"
          refX="3.6"
          refY="2.6"
          orient="auto"
        >
          <path
            d="M0,0.4 L4.8,2.6 L0,4.8 z"
            fill="#fbbf24"
            stroke="#020617"
            strokeWidth="0.7"
            strokeLinejoin="round"
          />
        </marker>
      </defs>
      <polygon points={outlinePts} fill="#0f172a" stroke="#1e293b" strokeWidth={1.5} />
      {quads.map((q, i) => (
        <polygon
          key={i}
          points={q.points}
          fill={q.fill}
          fillOpacity={q.highlight ? 1 : 0.28}
          stroke="#020617"
          strokeWidth={0.9}
        />
      ))}
      {renderNotationArrow()}
    </svg>
  );
};
