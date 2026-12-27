import React, { useEffect, useMemo } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type { SolveResult, SolveStep } from '../engine/types';
import { MoveHoverTooltip3D, useMoveHoverTooltip } from './MoveHoverTooltip3D';

interface StepControllerPanelProps {
  solveResult: SolveResult | null;
  currentStepIdx: number; // -1 = initial state before step 0
  isPlaying: boolean;
  speedMultiplier: number;
  isOptimalLoading: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onJumpToStep: (idx: number) => void;
  onChangeSpeed: (speed: number) => void;
  onSolveCurrent: (mode: 'beginner' | 'optimal') => void;
  onQuickScrambleAndSolve: () => void;
  onCopyShareLink: () => void;
  copiedShare: boolean;
}

export const StepControllerPanel: React.FC<StepControllerPanelProps> = ({
  solveResult,
  currentStepIdx,
  isPlaying,
  speedMultiplier,
  isOptimalLoading,
  onPrev,
  onNext,
  onTogglePlay,
  onJumpToStep,
  onChangeSpeed,
  onSolveCurrent,
  onQuickScrambleAndSolve,
  onCopyShareLink,
  copiedShare,
}) => {
  const steps = solveResult?.steps ?? [];
  const total = steps.length;
  const activeStep: SolveStep | null =
    currentStepIdx >= 0 && currentStepIdx < total ? steps[currentStepIdx] : null;
  const upcomingStep: SolveStep | null =
    currentStepIdx + 1 < total ? steps[currentStepIdx + 1] : null;

  // Group steps by stageId for Stage Jump pills
  const stageGroups = useMemo(() => {
    const map = new Map<number, { stageId: number; title: string; startIdx: number; endIdx: number }>();
    steps.forEach((s, idx) => {
      const existing = map.get(s.stageId);
      if (!existing) {
        map.set(s.stageId, {
          stageId: s.stageId,
          title: s.stageTitle,
          startIdx: idx,
          endIdx: idx,
        });
      } else {
        existing.endIdx = idx;
      }
    });
    return Array.from(map.values());
  }, [steps]);

  const displayStep = upcomingStep ?? activeStep;
  const isFinished = total > 0 && currentStepIdx >= total - 1;
  const { hoverState, showTooltip, hideTooltip } = useMoveHoverTooltip();

  useEffect(() => {
    hideTooltip();
  }, [solveResult, hideTooltip]);

  if (!solveResult) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-4 text-center flex flex-col items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center">
            <Sparkles className="w-5 h-5 text-cyan-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">พร้อมสอนแก้รูบิกทีละขั้นแบบ 3D</h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              ลองกด <strong className="text-slate-200">&ldquo;สุ่มลูกบาศก์และสอนแก้&rdquo;</strong>{' '}
              หรือสลับไปแท็บ <strong className="text-cyan-300">&ldquo;ใส่สีทีละหน้า&rdquo;</strong>{' '}
              เพื่อกรอกสีจากลูกจริงของคุณได้เลย
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2 w-full">
            <button
              type="button"
              onClick={onQuickScrambleAndSolve}
              className="flex-1 min-w-[170px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 transition cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              สุ่มลูกบาศก์และสอนแก้
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (solveResult.alreadySolved) {
    return (
      <div className="flex flex-col gap-3">
        <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/40 p-4 text-center flex flex-col items-center gap-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          <div className="text-sm font-bold text-emerald-200">ลูกบาศก์เรียงเต็มครบทั้ง 6 หน้าแล้ว!</div>
          <p className="text-xs text-emerald-300/80">
            ลองสุ่มมั่วเพื่อดูวิธีสอนแก้ หรือกรอกสีลูกบาศก์ที่ต้องการแก้ได้เลย
          </p>
          <button
            type="button"
            onClick={onQuickScrambleAndSolve}
            className="mt-1 py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Shuffle className="w-3.5 h-3.5" />
            สุ่มโจทย์ใหม่
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {/* Mode Switch + Share */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => onSolveCurrent('beginner')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              solveResult.mode === 'beginner'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ทีละชั้น (7 ขั้น)
          </button>
          <button
            type="button"
            disabled={isOptimalLoading}
            onClick={() => onSolveCurrent('optimal')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer ${
              solveResult.mode === 'optimal'
                ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {isOptimalLoading ? 'กำลังคำนวณ...' : 'แก้ไว (~20 ขั้น)'}
          </button>
        </div>

        <button
          type="button"
          onClick={onCopyShareLink}
          className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
          title="คัดลอกลิงก์โจทย์รูบิกนี้เพื่อแชร์ให้เพื่อน"
        >
          {copiedShare ? (
            <>
              <Copy className="w-3 h-3 text-emerald-400" />
              คัดลอกลิงก์แล้ว!
            </>
          ) : (
            <>
              <Share2 className="w-3 h-3 text-cyan-400" />
              แชร์ลิงก์โจทย์
            </>
          )}
        </button>
      </div>

      {/* Stage Roadmap Pills */}
      {stageGroups.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {stageGroups.map((g) => {
            const isCurrentStage =
              displayStep?.stageId === g.stageId ||
              (currentStepIdx >= g.startIdx && currentStepIdx <= g.endIdx);
            const isDoneStage = currentStepIdx >= g.endIdx;
            return (
              <button
                key={g.stageId}
                type="button"
                onClick={() => onJumpToStep(g.startIdx - 1)}
                title={`กระโดดไปเริ่ม ${g.title}`}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition cursor-pointer ${
                  isCurrentStage
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                    : isDoneStage
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                ขั้น {g.stageId}
              </button>
            );
          })}
        </div>
      )}

      {/* Current Step Explanation Card */}
      <div className="rounded-2xl bg-slate-900/90 border border-slate-800 p-3.5 flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-cyan-300">
            {isFinished
              ? 'แก้สำเร็จ 100%!'
              : upcomingStep?.stageTitle ?? activeStep?.stageTitle}
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            ขั้น {Math.max(0, currentStepIdx + 1)} / {total}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-200"
            style={{ width: `${total > 0 ? ((currentStepIdx + 1) / total) * 100 : 0}%` }}
          />
        </div>

        {isFinished ? (
          <div className="py-2 text-center">
            <div className="text-sm font-bold text-emerald-300 flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              เรียงครบทั้ง 6 หน้าเรียบร้อย!
            </div>
            <p className="text-xs text-slate-400 mt-1">
              กดย้อนกลับเพื่อทบทวนขั้นตอน หรือสุ่มโจทย์ใหม่ได้เลย
            </p>
          </div>
        ) : (
          upcomingStep && (
            <>
              <div className="flex items-center justify-between gap-2 mt-1">
                <div className="text-xs font-semibold text-white">
                  {upcomingStep.substepTitle}
                </div>
                <div
                  onMouseEnter={(e) =>
                    showTooltip(e.currentTarget, {
                      move: upcomingStep.move,
                      stepBadge: `ขั้น ${Math.min(total, currentStepIdx + 2)}/${total}`,
                      subtitle: upcomingStep.substepTitle,
                      hint: 'ตัวอย่างการหมุน 3D ของขั้นถัดไป',
                    })
                  }
                  onMouseLeave={hideTooltip}
                  className="shrink-0 px-3 py-1 rounded-xl bg-cyan-500/20 border border-cyan-400/50 font-mono text-base font-bold text-amber-300 shadow-inner cursor-help"
                >
                  {upcomingStep.move}
                </div>
              </div>

              {upcomingStep.algorithmName && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-medium">
                    สูตร: {upcomingStep.algorithmName}
                  </span>
                  {upcomingStep.formulaPattern && (
                    <span className="font-mono text-amber-300/90 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                      {upcomingStep.formulaPattern}
                    </span>
                  )}
                </div>
              )}

              <p className="text-xs text-slate-300 leading-relaxed bg-slate-950/70 rounded-xl p-2.5 border border-slate-800/80">
                {upcomingStep.explanationTh}
              </p>
            </>
          )
        )}
      </div>

      {/* Big Transport Controls: Back / Play-Pause / Next */}
      <div className="grid grid-cols-4 gap-2">
        <button
          type="button"
          disabled={currentStepIdx < 0}
          onClick={() => onJumpToStep(-1)}
          title="กลับไปจุดเริ่มต้น"
          className="py-2.5 px-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-300 border border-slate-800 flex flex-col items-center justify-center gap-0.5 text-[10px] transition cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          เริ่มต้น
        </button>

        <button
          type="button"
          disabled={currentStepIdx < 0}
          onClick={onPrev}
          className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white border border-slate-700 flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          ย้อนกลับ
        </button>

        <button
          type="button"
          disabled={isFinished && !isPlaying}
          onClick={onTogglePlay}
          className={`py-2.5 px-3 rounded-xl flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer ${
            isPlaying
              ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
              : 'bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="w-4 h-4 fill-current" />
              หยุด
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current" />
              เล่นต่อ
            </>
          )}
        </button>

        <button
          type="button"
          disabled={isFinished}
          onClick={onNext}
          className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white flex items-center justify-center gap-1 text-xs font-bold transition cursor-pointer"
        >
          ถัดไป
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Speed Slider */}
      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-slate-800 px-3 py-2">
        <span className="text-[11px] text-slate-400 inline-flex items-center gap-1.5">
          <FastForward className="w-3.5 h-3.5 text-cyan-400" />
          ความเร็วหมุน:
        </span>
        <div className="flex items-center gap-1">
          {[0.5, 1, 1.5, 2].map((spd) => (
            <button
              key={spd}
              type="button"
              onClick={() => onChangeSpeed(spd)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition cursor-pointer ${
                speedMultiplier === spd
                  ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-500/40'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {spd}x
            </button>
          ))}
        </div>
      </div>

      {/* Clickable Move Chips Timeline */}
      <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-2.5">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-slate-400">
            ลำดับรหัสหมุนทั้งหมด ({total} ขั้น) — กดข้ามได้:
          </span>
          <span className="text-[10px] text-slate-500">
            ใช้ลูกศร ← / → ได้
          </span>
        </div>
        <div className="flex flex-wrap gap-1 max-h-[155px] overflow-y-auto pr-1">
          {steps.map((s, idx) => {
            const done = idx <= currentStepIdx;
            const isNext = idx === currentStepIdx + 1;
            return (
              <button
                key={s.index}
                type="button"
                onClick={() => onJumpToStep(idx)}
                onMouseEnter={(e) =>
                  showTooltip(e.currentTarget, {
                    move: s.move,
                    stepBadge: `ขั้น ${idx + 1}/${total}`,
                    subtitle: s.substepTitle,
                    hint: 'คลิกเพื่อกระโดดไปดูขั้นนี้บน 3D',
                  })
                }
                onMouseLeave={hideTooltip}
                aria-label={`${idx + 1}. ${s.move} — ${s.substepTitle}`}
                className={`px-2 py-1 rounded-md font-mono text-xs font-semibold border transition cursor-pointer ${
                  isNext
                    ? 'bg-amber-400 text-slate-950 border-amber-300 ring-2 ring-amber-400/40 scale-105'
                    : done
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-950 text-slate-400 border-slate-800 hover:border-slate-600 hover:text-white'
                }`}
              >
                {s.move}
              </button>
            );
          })}
        </div>
      </div>

      <MoveHoverTooltip3D state={hoverState} />
    </div>
  );
};
