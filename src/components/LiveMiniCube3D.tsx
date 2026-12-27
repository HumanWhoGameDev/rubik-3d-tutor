import React, { useEffect, useMemo, useRef } from 'react';
import {
  type MiniCubeTask,
  parseMovesForMiniCube,
  sharedMiniCubePool,
} from '../engine/miniCubeRenderer';

interface LiveMiniCube3DProps {
  moves: string;
  mode: 'notation' | 'sequence';
  cameraView?: 'default' | 'bottom-front';
  size?: number;
  badgeText?: string;
}

export const LiveMiniCube3D: React.FC<LiveMiniCube3DProps> = ({
  moves,
  mode,
  cameraView = 'default',
  size = 96,
  badgeText,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parsedMoves = useMemo(() => parseMovesForMiniCube(moves), [moves]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || parsedMoves.length === 0) return;

    const task: MiniCubeTask = {
      canvas,
      moves: parsedMoves,
      mode,
      cameraView,
      startTime: performance.now(),
    };

    let registered = false;

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((e) => e.isIntersecting);
        if (isVisible && !registered) {
          registered = true;
          task.startTime = performance.now();
          sharedMiniCubePool.register(task);
        } else if (!isVisible && registered) {
          registered = false;
          sharedMiniCubePool.unregister(task);
        }
      },
      { threshold: 0.05 }
    );

    observer.observe(canvas);

    return () => {
      observer.disconnect();
      if (registered) {
        sharedMiniCubePool.unregister(task);
      }
    };
  }, [parsedMoves, mode, cameraView]);

  const isDoubleNotation = mode === 'notation' && moves.includes('2');
  const displayBadge = badgeText ?? (isDoubleNotation ? '180°' : undefined);

  return (
    <div
      style={{ width: size, height: size }}
      className="relative shrink-0 rounded-xl bg-slate-950/90 border border-slate-800/90 flex items-center justify-center overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        width={192}
        height={192}
        style={{ width: size, height: size }}
        className="block"
      />
      {displayBadge && (
        <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[9px] font-extrabold leading-none shadow">
          {displayBadge}
        </span>
      )}
    </div>
  );
};
