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
  /** Register immediately without waiting for IntersectionObserver (ideal for hover tooltips). */
  eager?: boolean;
}

export const LiveMiniCube3D: React.FC<LiveMiniCube3DProps> = ({
  moves,
  mode,
  cameraView = 'default',
  size = 148,
  badgeText,
  eager = false,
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

    if (eager) {
      sharedMiniCubePool.register(task);
      return () => {
        sharedMiniCubePool.unregister(task);
      };
    }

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
  }, [parsedMoves, mode, cameraView, eager]);

  const isDoubleNotation = mode === 'notation' && moves.includes('2');
  const displayBadge = badgeText ?? (isDoubleNotation ? '180°' : undefined);

  return (
    <div
      style={{ width: '100%', maxWidth: size, aspectRatio: '1 / 1' }}
      className="relative shrink-0 flex items-center justify-center mx-auto"
    >
      <canvas
        ref={canvasRef}
        width={280}
        height={280}
        className="block w-full h-full"
      />
      {displayBadge && (
        <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 font-mono text-[10px] font-extrabold leading-none shadow">
          {displayBadge}
        </span>
      )}
    </div>
  );
};
