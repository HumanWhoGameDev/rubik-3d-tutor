import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { describeMoveTh } from '../engine/cube';
import { LiveMiniCube3D } from './LiveMiniCube3D';

export interface HoverMovePreviewState {
  move: string;
  stepBadge?: string;
  subtitle?: string;
  hint?: string;
  rect: {
    top: number;
    bottom: number;
    left: number;
    width: number;
  };
}

/**
 * Shared hover state hook for floating 3D move preview tooltips.
 * Automatically dismisses on scroll or window resize so fixed portals never drift.
 */
export function useMoveHoverTooltip() {
  const [hoverState, setHoverState] = useState<HoverMovePreviewState | null>(null);

  const showTooltip = useCallback(
    (
      anchorEl: HTMLElement,
      payload: Omit<HoverMovePreviewState, 'rect'>
    ) => {
      const r = anchorEl.getBoundingClientRect();
      setHoverState({
        ...payload,
        rect: {
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          width: r.width,
        },
      });
    },
    []
  );

  const hideTooltip = useCallback(() => {
    setHoverState(null);
  }, []);

  useEffect(() => {
    if (!hoverState) return;
    const handleDismiss = () => setHoverState(null);
    window.addEventListener('scroll', handleDismiss, true);
    window.addEventListener('resize', handleDismiss);
    return () => {
      window.removeEventListener('scroll', handleDismiss, true);
      window.removeEventListener('resize', handleDismiss);
    };
  }, [hoverState]);

  return { hoverState, showTooltip, hideTooltip };
}

const TOOLTIP_WIDTH = 216;
const VIEWPORT_PADDING = 12;

export const MoveHoverTooltip3D: React.FC<{ state: HoverMovePreviewState | null }> = ({
  state,
}) => {
  if (!state || typeof document === 'undefined') return null;

  const vw = window.innerWidth;
  const centerX = state.rect.left + state.rect.width / 2;
  const left = Math.max(
    VIEWPORT_PADDING,
    Math.min(vw - TOOLTIP_WIDTH - VIEWPORT_PADDING, centerX - TOOLTIP_WIDTH / 2)
  );
  const caretLeft = Math.max(18, Math.min(TOOLTIP_WIDTH - 18, centerX - left));

  // Prefer placing above the hovered move chip (or whichever side has more room)
  const placeAbove =
    state.rect.top >= 255 || state.rect.top >= window.innerHeight - state.rect.bottom;
  const top = placeAbove ? state.rect.top - 10 : state.rect.bottom + 10;

  const directionTag = state.move.includes('2')
    ? '180°'
    : state.move.includes("'")
      ? 'ทวนเข็ม 90°'
      : 'ตามเข็ม 90°';

  const node = (
    <div
      role="tooltip"
      style={{
        position: 'fixed',
        top,
        left,
        width: TOOLTIP_WIDTH,
        transform: placeAbove ? 'translateY(-100%)' : 'translateY(0)',
      }}
      className="pointer-events-none z-[9999]"
    >
      <div className="relative rounded-2xl border border-cyan-400/50 bg-slate-900/95 backdrop-blur-md p-2.5 shadow-2xl shadow-black/75 flex flex-col gap-2">
        {/* Pointer caret */}
        <div
          style={{ left: caretLeft - 6 }}
          className={`absolute w-3 h-3 rotate-45 bg-slate-900 border-cyan-400/50 ${
            placeAbove
              ? '-bottom-1.5 border-r border-b'
              : '-top-1.5 border-l border-t'
          }`}
        />

        {/* Header: move symbol + step number + direction badge */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-lg bg-amber-400/20 border border-amber-400/50 font-mono text-sm font-extrabold text-amber-300 leading-none">
              {state.move}
            </span>
            {state.stepBadge && (
              <span className="text-[10px] font-mono text-slate-400">
                {state.stepBadge}
              </span>
            )}
          </div>
          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
            {directionTag}
          </span>
        </div>

        {/* Live rotating 3D preview cube */}
        <div className="rounded-xl bg-slate-950/90 border border-slate-800/90 py-1.5 flex items-center justify-center">
          <LiveMiniCube3D moves={state.move} mode="notation" size={126} eager />
        </div>

        {/* Thai description */}
        <div className="flex flex-col gap-0.5">
          <div className="text-[11px] font-semibold text-white leading-snug">
            {describeMoveTh(state.move)}
          </div>
          {state.subtitle && (
            <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
              {state.subtitle}
            </div>
          )}
          {state.hint && (
            <div className="text-[10px] text-cyan-300/90 mt-0.5">
              {state.hint}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(node, document.body);
};
