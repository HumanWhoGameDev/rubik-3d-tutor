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

  // SVG coordinate system 0..100
  const pad = 13;
  const gridSize = 74;
  const cellSize = gridSize / 3;
  const barThick = 6;
  const barGap = 2.5;

  const cellCenter = (col: number, row: number): [number, number] => [
    pad + col * cellSize + cellSize / 2,
    pad + row * cellSize + cellSize / 2,
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className="shrink-0 rounded-xl bg-slate-950 border border-slate-800 p-0.5"
    >
      <defs>
        <marker
          id={`arrow-${variant}-${size}`}
          markerWidth="5"
          markerHeight="5"
          refX="3.5"
          refY="2.5"
          orient="auto"
        >
          <path d="M0,0.5 L4.5,2.5 L0,4.5 z" fill="#0f172a" />
        </marker>
        <marker
          id={`arrow-rev-${variant}-${size}`}
          markerWidth="5"
          markerHeight="5"
          refX="1"
          refY="2.5"
          orient="auto"
        >
          <path d="M4.5,0.5 L0,2.5 L4.5,4.5 z" fill="#0f172a" />
        </marker>
      </defs>

      {/* Top (B) Side Bars */}
      {data.topBars.map((colKey, i) => {
        const show = variant === 'pll' || colKey === data.uColor;
        if (!show) return null;
        return (
          <rect
            key={`t-${i}`}
            x={pad + i * cellSize + 2.5}
            y={pad - barGap - barThick}
            width={cellSize - 5}
            height={barThick}
            rx={2}
            fill={variant === 'oll' ? '#FACC15' : COLOR_META[colKey].hex}
          />
        );
      })}

      {/* Bottom (F) Side Bars */}
      {data.bottomBars.map((colKey, i) => {
        const show = variant === 'pll' || colKey === data.uColor;
        if (!show) return null;
        return (
          <rect
            key={`b-${i}`}
            x={pad + i * cellSize + 2.5}
            y={pad + gridSize + barGap}
            width={cellSize - 5}
            height={barThick}
            rx={2}
            fill={variant === 'oll' ? '#FACC15' : COLOR_META[colKey].hex}
          />
        );
      })}

      {/* Left (L) Side Bars */}
      {data.leftBars.map((colKey, i) => {
        const show = variant === 'pll' || colKey === data.uColor;
        if (!show) return null;
        return (
          <rect
            key={`l-${i}`}
            x={pad - barGap - barThick}
            y={pad + i * cellSize + 2.5}
            width={barThick}
            height={cellSize - 5}
            rx={2}
            fill={variant === 'oll' ? '#FACC15' : COLOR_META[colKey].hex}
          />
        );
      })}

      {/* Right (R) Side Bars */}
      {data.rightBars.map((colKey, i) => {
        const show = variant === 'pll' || colKey === data.uColor;
        if (!show) return null;
        return (
          <rect
            key={`r-${i}`}
            x={pad + gridSize + barGap}
            y={pad + i * cellSize + 2.5}
            width={barThick}
            height={cellSize - 5}
            rx={2}
            fill={variant === 'oll' ? '#FACC15' : COLOR_META[colKey].hex}
          />
        );
      })}

      {/* 3x3 Top Face Grid */}
      {data.uCells.map((colKey, idx) => {
        const r = Math.floor(idx / 3);
        const c = idx % 3;
        const isYellow = colKey === data.uColor;
        const fill =
          variant === 'oll'
            ? isYellow
              ? '#FACC15'
              : '#334155'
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

      {/* PLL Permutation Arrows */}
      {data.arrows.map((ar, idx) => {
        const [x1, y1] = cellCenter(ar.from[0], ar.from[1]);
        const [x2, y2] = cellCenter(ar.to[0], ar.to[1]);
        // Shorten slightly so arrowhead sits cleanly inside sticker
        const dx = x2 - x1;
        const dy = y2 - y1;
        const len = Math.hypot(dx, dy) || 1;
        const trim = 4.5;
        const sx = x1 + (dx / len) * trim;
        const sy = y1 + (dy / len) * trim;
        const ex = x2 - (dx / len) * trim;
        const ey = y2 - (dy / len) * trim;
        return (
          <line
            key={idx}
            x1={sx}
            y1={sy}
            x2={ex}
            y2={ey}
            stroke="#0f172a"
            strokeWidth={2.5}
            strokeLinecap="round"
            markerEnd={`url(#arrow-${variant}-${size})`}
            markerStart={ar.bidir ? `url(#arrow-rev-${variant}-${size})` : undefined}
          />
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
  // Center of cube at (1.5, 1.5, 1.5)
  const cx = 50;
  const cy = 51;
  const scale = 11.2;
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

  // Directional arrow hint projected cleanly onto the 3D isometric cube
  const renderNotationArrow = () => {
    if (!notationSymbol) return null;
    const isPrime = notationSymbol.includes("'");
    const base = notationSymbol.replace(/['2]/g, '');
    let p1: [number, number];
    let p2: [number, number];
    let ctrl: [number, number] | null = null;

    if (base === 'R' || base === 'r' || base === 'x') {
      const a = proj(3.02, 0.55, 2.2);
      const b = proj(3.02, 2.45, 2.2);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
    } else if (base === 'L' || base === 'l') {
      const a = proj(0.45, 2.45, 3.02);
      const b = proj(0.45, 0.55, 3.02);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
    } else if (base === 'M') {
      const a = proj(1.5, 2.45, 3.02);
      const b = proj(1.5, 0.55, 3.02);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
    } else if (base === 'U' || base === 'u' || base === 'y') {
      const a = proj(2.35, 3.02, 2.35);
      const b = proj(0.65, 3.02, 2.35);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = proj(1.5, 3.02, 2.75);
    } else if (base === 'D' || base === 'd') {
      const a = proj(0.65, 0.45, 3.02);
      const b = proj(2.35, 0.45, 3.02);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
    } else if (base === 'F' || base === 'f' || base === 'z') {
      const a = proj(0.65, 2.25, 3.02);
      const b = proj(2.35, 2.25, 3.02);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
      ctrl = proj(1.5, 2.65, 3.02);
    } else {
      // B
      const a = proj(2.35, 2.55, 0.35);
      const b = proj(0.65, 2.55, 0.35);
      p1 = isPrime ? b : a;
      p2 = isPrime ? a : b;
    }

    const d = ctrl
      ? `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} Q ${ctrl[0].toFixed(1)} ${ctrl[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
      : `M ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} L ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;

    return (
      <path
        d={d}
        fill="none"
        stroke="#22d3ee"
        strokeWidth={3.6}
        strokeLinecap="round"
        markerEnd="url(#iso-arrow)"
      />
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
          markerWidth="5"
          markerHeight="5"
          refX="3.5"
          refY="2.5"
          orient="auto"
        >
          <path d="M0,0.5 L4.5,2.5 L0,4.5 z" fill="#22d3ee" />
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
