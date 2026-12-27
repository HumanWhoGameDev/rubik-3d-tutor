import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Unlock,
} from 'lucide-react';
import {
  COLOR_META,
  createSolvedCube,
  cubeToFacelets,
  FACE_ORDER,
  FACE_ORIENTATION_HINTS,
} from '../engine/cube';
import type { ColorKey, FaceKey } from '../engine/types';
import { validateFacelets } from '../engine/validator';

interface ColorInputPanelProps {
  facelets: Array<ColorKey | null>;
  onChangeFacelets: (next: Array<ColorKey | null>) => void;
  onApplyAndSolve: (facelets: ColorKey[], mode: 'beginner' | 'optimal') => void;
  onRandomScramble: () => void;
  onResetSolved: () => void;
}

const FACE_STEPS: FaceKey[] = ['F', 'R', 'B', 'L', 'U', 'D'];

const FACE_INDEX_OFFSET: Record<FaceKey, number> = {
  U: 0,
  R: 9,
  F: 18,
  D: 27,
  L: 36,
  B: 45,
};

const COLOR_KEYS: ColorKey[] = ['W', 'Y', 'G', 'B', 'R', 'O'];

export const ColorInputPanel: React.FC<ColorInputPanelProps> = ({
  facelets,
  onChangeFacelets,
  onApplyAndSolve,
  onRandomScramble,
  onResetSolved,
}) => {
  const [activeFace, setActiveFace] = useState<FaceKey>('F');
  const [selectedColor, setSelectedColor] = useState<ColorKey>('G');
  const [lockCenters, setLockCenters] = useState(true);
  const [solveMode, setSolveMode] = useState<'beginner' | 'optimal'>('beginner');
  const [viewLayout, setViewLayout] = useState<'wizard' | 'net'>('wizard');

  const validation = useMemo(() => validateFacelets(facelets), [facelets]);

  const paintSticker = (face: FaceKey, localIdx: number) => {
    if (lockCenters && localIdx === 4) return;
    const globalIdx = FACE_INDEX_OFFSET[face] + localIdx;
    const next = [...facelets];
    next[globalIdx] = selectedColor;
    onChangeFacelets(next);
  };

  const fillWholeFace = (face: FaceKey) => {
    const start = FACE_INDEX_OFFSET[face];
    const next = [...facelets];
    for (let i = 0; i < 9; i++) {
      if (lockCenters && i === 4) continue;
      next[start + i] = selectedColor;
    }
    onChangeFacelets(next);
  };

  const clearNonCenters = () => {
    const next: Array<ColorKey | null> = Array(54).fill(null);
    for (const f of FACE_ORDER) {
      const centerIdx = FACE_INDEX_OFFSET[f] + 4;
      next[centerIdx] = facelets[centerIdx] ?? 'W';
    }
    onChangeFacelets(next);
  };

  const applyWcaPreset = () => {
    const wca = createSolvedCube({
      U: 'W',
      D: 'Y',
      F: 'G',
      R: 'R',
      B: 'B',
      L: 'O',
    });
    onChangeFacelets(cubeToFacelets(wca));
  };

  const hint = FACE_ORIENTATION_HINTS[activeFace];
  const centerColorOf = (face: FaceKey): ColorKey | null =>
    facelets[FACE_INDEX_OFFSET[face] + 4];

  const renderFaceGrid = (face: FaceKey, sizeClass = 'w-14 h-14 sm:w-16 sm:h-16') => {
    const start = FACE_INDEX_OFFSET[face];
    return (
      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-slate-950/90 p-2 border border-slate-800 shadow-inner">
        {Array.from({ length: 9 }).map((_, idx) => {
          const color = facelets[start + idx];
          const isCenter = idx === 4;
          const disabled = lockCenters && isCenter;
          const bg = color ? COLOR_META[color].hex : '#1e293b';
          const textContrast = color ? COLOR_META[color].textContrast : 'light';
          return (
            <button
              key={idx}
              type="button"
              onClick={() => paintSticker(face, idx)}
              disabled={disabled}
              title={
                disabled
                  ? `จุดกลางหน้า ${face} (ล็อกไว้ — กดปลดล็อกด้านบนถ้าต้องการเปลี่ยน)`
                  : `ระบายสี${COLOR_META[selectedColor].nameTh}`
              }
              className={`${sizeClass} relative rounded-lg border-2 transition-transform active:scale-95 flex items-center justify-center font-bold text-xs ${
                disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:scale-[1.03]'
              }`}
              style={{
                backgroundColor: bg,
                borderColor: color ? COLOR_META[color].borderHex : '#334155',
                color: textContrast === 'dark' ? '#0f172a' : '#f8fafc',
              }}
            >
              {isCenter && (
                <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px] font-mono backdrop-blur-xs">
                  {face}
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  const activeStepPos = FACE_STEPS.indexOf(activeFace);

  return (
    <div className="flex flex-col gap-4">
      {/* Header + Mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            ใส่สีลูกบาศก์ทีละหน้า (54 ช่อง)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            เลือกสีจากจานสีด้านล่าง แล้วจิ้มระบายลงบนแต่ละหน้าตามทิศอ้างอิง
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-slate-900 p-1 rounded-lg border border-slate-800">
          <button
            type="button"
            onClick={() => setViewLayout('wizard')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
              viewLayout === 'wizard'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            ทีละหน้า
          </button>
          <button
            type="button"
            onClick={() => setViewLayout('net')}
            className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
              viewLayout === 'net'
                ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            แผ่ 6 หน้า
          </button>
        </div>
      </div>

      {/* Color Palette with 9-count indicators */}
      <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">
            1. เลือกสีที่จะระบาย:
          </span>
          <button
            type="button"
            onClick={() => setLockCenters((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition"
          >
            {lockCenters ? <Lock className="w-3 h-3 text-amber-400" /> : <Unlock className="w-3 h-3 text-cyan-400" />}
            {lockCenters ? 'ล็อกจุดกลางไว้ (แนะนำ)' : 'ปลดล็อกจุดกลาง'}
          </button>
        </div>
        <div className="grid grid-cols-6 gap-2">
          {COLOR_KEYS.map((key) => {
            const meta = COLOR_META[key];
            const count = validation.colorCounts[key];
            const isSelected = selectedColor === key;
            const exactNine = count === 9;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelectedColor(key)}
                className={`flex flex-col items-center gap-1 p-1.5 rounded-xl border transition ${
                  isSelected
                    ? 'border-cyan-400 bg-cyan-500/15 ring-2 ring-cyan-400/40'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-600'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-lg border shadow-sm"
                  style={{ backgroundColor: meta.hex, borderColor: meta.borderHex }}
                />
                <span className="text-[11px] font-medium text-slate-200">{meta.nameTh}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 rounded ${
                    exactNine
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : count > 9
                        ? 'bg-rose-500/20 text-rose-300'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {count}/9
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Face Input Area */}
      {viewLayout === 'wizard' ? (
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 flex flex-col gap-3">
          {/* Face Selector Tabs */}
          <div className="grid grid-cols-6 gap-1.5">
            {FACE_STEPS.map((f, idx) => {
              const isCur = activeFace === f;
              const centerCol = centerColorOf(f);
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setActiveFace(f)}
                  className={`flex flex-col items-center py-1.5 px-1 rounded-lg border text-xs transition ${
                    isCur
                      ? 'border-cyan-400 bg-cyan-500/20 text-white font-semibold'
                      : 'border-slate-800 bg-slate-950/70 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-1">
                    {centerCol && (
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-black/30"
                        style={{ backgroundColor: COLOR_META[centerCol].hex }}
                      />
                    )}
                    <span className="font-mono">{f}</span>
                  </div>
                  <span className="text-[10px] truncate max-w-full">
                    {idx + 1}. {FACE_ORIENTATION_HINTS[f].shortTh.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Guided Face Grid with Directional Reference Badges */}
          <div className="flex flex-col items-center gap-2 py-1">
            <div className="text-xs font-semibold text-cyan-300">
              {FACE_ORIENTATION_HINTS[activeFace].labelTh}
            </div>

            {/* Top edge hint */}
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>ด้านบนติดกับ:</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: centerColorOf(hint.topHintFace)
                      ? COLOR_META[centerColorOf(hint.topHintFace)!].hex
                      : '#64748b',
                  }}
                />
                {FACE_ORIENTATION_HINTS[hint.topHintFace].shortTh}
              </span>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Left hint */}
              <div className="flex flex-col items-center gap-1 text-[10px] text-slate-400 w-12 text-center">
                <span>ซ้าย</span>
                <span
                  className="w-4 h-4 rounded-full border border-slate-700"
                  style={{
                    backgroundColor: centerColorOf(hint.leftHintFace)
                      ? COLOR_META[centerColorOf(hint.leftHintFace)!].hex
                      : '#64748b',
                  }}
                />
                <span>{hint.leftHintFace}</span>
              </div>

              {renderFaceGrid(activeFace)}

              {/* Right hint */}
              <div className="flex flex-col items-center gap-1 text-[10px] text-slate-400 w-12 text-center">
                <span>ขวา</span>
                <span
                  className="w-4 h-4 rounded-full border border-slate-700"
                  style={{
                    backgroundColor: centerColorOf(hint.rightHintFace)
                      ? COLOR_META[centerColorOf(hint.rightHintFace)!].hex
                      : '#64748b',
                  }}
                />
                <span>{hint.rightHintFace}</span>
              </div>
            </div>

            {/* Bottom hint */}
            <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
              <span>ด้านล่างติดกับ:</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 text-slate-200">
                <span
                  className="w-2.5 h-2.5 rounded-full"
                  style={{
                    backgroundColor: centerColorOf(hint.bottomHintFace)
                      ? COLOR_META[centerColorOf(hint.bottomHintFace)!].hex
                      : '#64748b',
                  }}
                />
                {FACE_ORIENTATION_HINTS[hint.bottomHintFace].shortTh}
              </span>
            </div>

            {/* Wizard Quick Face Actions */}
            <div className="flex items-center justify-between w-full pt-1 gap-2">
              <button
                type="button"
                onClick={() => fillWholeFace(activeFace)}
                className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
              >
                เทสี{COLOR_META[selectedColor].nameTh}ทั้งหน้านี้
              </button>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeStepPos <= 0}
                  onClick={() => setActiveFace(FACE_STEPS[activeStepPos - 1])}
                  className="text-xs px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 transition"
                >
                  หน้าก่อน
                </button>
                <button
                  type="button"
                  disabled={activeStepPos >= FACE_STEPS.length - 1}
                  onClick={() => setActiveFace(FACE_STEPS[activeStepPos + 1])}
                  className="text-xs px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-medium transition"
                >
                  หน้าถัดไป →
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Unfolded 2D Net View */
        <div className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 overflow-x-auto">
          <div className="min-w-[330px] grid grid-cols-4 gap-2 place-items-center">
            <div />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-mono text-slate-400">U (บน)</span>
              {renderFaceGrid('U', 'w-6 h-6')}
            </div>
            <div />
            <div />

            {(['L', 'F', 'R', 'B'] as FaceKey[]).map((f) => (
              <div key={f} className="flex flex-col items-center gap-1">
                <span className="text-[10px] font-mono text-slate-400">{f}</span>
                {renderFaceGrid(f, 'w-6 h-6')}
              </div>
            ))}

            <div />
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] font-mono text-slate-400">D (ล่าง)</span>
              {renderFaceGrid('D', 'w-6 h-6')}
            </div>
            <div />
            <div />
          </div>
        </div>
      )}

      {/* Quick Utility Buttons */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onRandomScramble}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
        >
          <Shuffle className="w-3.5 h-3.5 text-cyan-400" />
          สุ่มมั่ว (Scramble)
        </button>
        <button
          type="button"
          onClick={onResetSolved}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
        >
          <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
          สีเต็มเริ่มต้น
        </button>
        <button
          type="button"
          onClick={applyWcaPreset}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition"
        >
          ตั้งแบบ WCA (ขาวบน)
        </button>
        <button
          type="button"
          onClick={clearNonCenters}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 border border-slate-800 transition"
        >
          ล้างสีเหลือจุดกลาง
        </button>
      </div>

      {/* Validation Status + Solve CTA */}
      <div
        className={`rounded-xl p-3 border text-xs flex items-start gap-2.5 ${
          validation.valid
            ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
            : 'bg-amber-950/40 border-amber-500/40 text-amber-200'
        }`}
      >
        {validation.valid ? (
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        ) : (
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        )}
        <div className="flex-1">
          <div className="font-semibold">
            {validation.valid ? 'ตรวจสอบสีถูกต้อง 100%!' : 'กรุณาตรวจสอบสีที่กรอก'}
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">{validation.detailTh}</div>
        </div>
      </div>

      {/* Solver Mode Selector + Solve Button */}
      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setSolveMode('beginner')}
            className={`p-2.5 rounded-xl border text-left transition ${
              solveMode === 'beginner'
                ? 'border-cyan-400 bg-cyan-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="text-xs font-bold">โหมดสอนแก้ทีละชั้น</div>
            <div className="text-[10px] opacity-80 mt-0.5">
              ชั้นที่ 1 → ชั้นสุดท้าย (7 ขั้น)
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSolveMode('optimal')}
            className={`p-2.5 rounded-xl border text-left transition ${
              solveMode === 'optimal'
                ? 'border-violet-400 bg-violet-500/15 text-white'
                : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="text-xs font-bold">โหมดแก้ไวที่สุด</div>
            <div className="text-[10px] opacity-80 mt-0.5">
              Kociemba ~20 ขั้นจบ
            </div>
          </button>
        </div>

        <button
          type="button"
          disabled={!validation.valid}
          onClick={() => onApplyAndSolve(facelets as ColorKey[], solveMode)}
          className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          เริ่มสอนแก้ลูกบาศก์นี้ใน 3D!
        </button>
      </div>
    </div>
  );
};
