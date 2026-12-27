import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudUpload,
  Eye,
  Flag,
  RefreshCw,
  Timer,
  Trash2,
  Trophy,
} from 'lucide-react';
import { generateRandomScramble } from '../engine/cube';

export interface SolveRecord {
  id: string;
  timeMs: number;
  penalty: 'none' | '+2' | 'dnf';
  scramble: string;
  createdAt: string;
}

interface SpeedcubeTimerPanelProps {
  onApplyScrambleTo3D: (scrambleMoves: string[]) => void;
}

const STORAGE_KEY = 'rubik-3d-tutor-solves-v1';

function formatTimeMs(ms: number): string {
  const totalSec = ms / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = (totalSec % 60).toFixed(2).padStart(5, '0');
  return mins > 0 ? `${mins}:${secs}` : `${secs}s`;
}

function effectiveMs(r: SolveRecord): number {
  if (r.penalty === 'dnf') return Infinity;
  return r.timeMs + (r.penalty === '+2' ? 2000 : 0);
}

function computeAverage(records: SolveRecord[], n: number): string {
  if (records.length < n) return '—';
  const slice = records.slice(0, n).map(effectiveMs);
  const dnfs = slice.filter((x) => !Number.isFinite(x)).length;
  if (dnfs >= 2) return 'DNF';
  const sorted = [...slice].sort((a, b) => a - b);
  // Drop best and worst
  const middle = sorted.slice(1, -1);
  const avg = middle.reduce((acc, v) => acc + v, 0) / middle.length;
  return formatTimeMs(avg);
}

export const SpeedcubeTimerPanel: React.FC<SpeedcubeTimerPanelProps> = ({
  onApplyScrambleTo3D,
}) => {
  const [scramble, setScramble] = useState<string[]>(() => generateRandomScramble(20));
  const [useInspection, setUseInspection] = useState(false);

  // Timer states: idle | holding | ready | inspecting | running
  const [phase, setPhase] = useState<'idle' | 'holding' | 'ready' | 'inspecting' | 'running'>('idle');
  const [displayMs, setDisplayMs] = useState(0);
  const [inspectionLeft, setInspectionLeft] = useState(15);

  const [records, setRecords] = useState<SolveRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SolveRecord[]) : [];
    } catch {
      return [];
    }
  });

  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  const startTimeRef = useRef<number>(0);
  const holdTimerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const inspectionIntervalRef = useRef<number | null>(null);
  const inspectionPenaltyRef = useRef<'none' | '+2' | 'dnf'>('none');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota issues
    }
  }, [records]);

  const nextScramble = useCallback(() => {
    const s = generateRandomScramble(20);
    setScramble(s);
    return s;
  }, []);

  const stopRunning = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const finalMs = Math.round(performance.now() - startTimeRef.current);
    setDisplayMs(finalMs);
    setPhase('idle');

    const newRec: SolveRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeMs: finalMs,
      penalty: inspectionPenaltyRef.current,
      scramble: scramble.join(' '),
      createdAt: new Date().toISOString(),
    };
    inspectionPenaltyRef.current = 'none';
    setRecords((prev) => [newRec, ...prev].slice(0, 100));
    nextScramble();
  }, [nextScramble, scramble]);

  const startRunning = useCallback(() => {
    if (inspectionIntervalRef.current) {
      clearInterval(inspectionIntervalRef.current);
      inspectionIntervalRef.current = null;
    }
    startTimeRef.current = performance.now();
    setPhase('running');

    const tick = () => {
      setDisplayMs(Math.round(performance.now() - startTimeRef.current));
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, []);

  const startInspection = useCallback(() => {
    inspectionPenaltyRef.current = 'none';
    setInspectionLeft(15);
    setPhase('inspecting');
    const started = performance.now();
    inspectionIntervalRef.current = window.setInterval(() => {
      const elapsedSec = (performance.now() - started) / 1000;
      const left = Math.ceil(15 - elapsedSec);
      setInspectionLeft(left);
      if (elapsedSec >= 17) {
        inspectionPenaltyRef.current = 'dnf';
      } else if (elapsedSec >= 15) {
        inspectionPenaltyRef.current = '+2';
      }
    }, 200);
  }, []);

  // Spacebar stackmat-style listener
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }

      if (phase === 'running') {
        e.preventDefault();
        stopRunning();
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;

        if (phase === 'idle' && useInspection) {
          startInspection();
          return;
        }

        if (phase === 'idle' || phase === 'inspecting') {
          setPhase('holding');
          holdTimerRef.current = window.setTimeout(() => {
            setPhase('ready');
          }, 280);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return;
      if (holdTimerRef.current) {
        clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (phase === 'ready') {
        startRunning();
      } else if (phase === 'holding') {
        setPhase(useInspection && inspectionIntervalRef.current ? 'inspecting' : 'idle');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [phase, startInspection, startRunning, stopRunning, useInspection]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (inspectionIntervalRef.current) clearInterval(inspectionIntervalRef.current);
    };
  }, []);

  const stats = useMemo(() => {
    const valid = records.map(effectiveMs).filter((t) => Number.isFinite(t));
    const best = valid.length > 0 ? formatTimeMs(Math.min(...valid)) : '—';
    const ao5 = computeAverage(records, 5);
    const ao12 = computeAverage(records, 12);
    return { best, ao5, ao12, count: records.length };
  }, [records]);

  const togglePenalty = (id: string, penalty: '+2' | 'dnf') => {
    setRecords((prev) =>
      prev.map((r) =>
        r.id === id ? { ...r, penalty: r.penalty === penalty ? 'none' : penalty } : r
      )
    );
  };

  const syncToCloud = async () => {
    if (records.length === 0) return;
    setSyncing(true);
    setSyncStatus(null);
    try {
      const latest = records[0];
      const res = await fetch('/api/solves', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          timeMs: effectiveMs(latest),
          rawTimeMs: latest.timeMs,
          penalty: latest.penalty,
          scramble: latest.scramble,
          bestMs: stats.best,
          ao5: stats.ao5,
          totalSolves: records.length,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; destination?: string; message?: string };
      if (res.ok && data.ok) {
        setSyncStatus(`บันทึกสถิติสำเร็จ (${data.destination ?? 'Cloud Backend'})`);
      } else {
        setSyncStatus(
          data.message ??
            'โหมดออฟไลน์/โลคอล: สถิติถูกเก็บในเบราว์เซอร์แล้ว (ตั้ง GITHUB_TOKEN + GITHUB_GIST_ID เมื่อ Deploy เพื่อซิงก์ขึ้น GitHub)'
        );
      }
    } catch {
      setSyncStatus('บันทึกไว้ในเครื่องเรียบร้อย (เชื่อมต่อ /api/solves ได้เมื่อรันบน Cloudflare Pages)');
    } finally {
      setSyncing(false);
    }
  };

  const handleTouchPad = () => {
    if (phase === 'running') {
      stopRunning();
    } else if (phase === 'idle' && useInspection) {
      startInspection();
    } else {
      startRunning();
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Timer className="w-4 h-4 text-cyan-400" />
            ตัวจับเวลาซ้อมแข่ง (Speedcube Timer)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            กด <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-mono">Spacebar</kbd> ค้างจนขึ้นสีเขียวแล้วปล่อยเพื่อเริ่ม!
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 text-xs text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={useInspection}
            onChange={(e) => setUseInspection(e.target.checked)}
            className="rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-cyan-500"
          />
          WCA 15วิ
        </label>
      </div>

      {/* Scramble Box */}
      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3">
        <div className="flex items-center justify-between mb-1.5">
          <span className="text-[11px] font-semibold text-slate-400">
            Scramble สำหรับรอบนี้:
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onApplyScrambleTo3D(scramble)}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-cyan-300 transition"
            >
              <Eye className="w-3 h-3" />
              ดู 3D
            </button>
            <button
              type="button"
              onClick={() => {
                const s = nextScramble();
                onApplyScrambleTo3D(s);
              }}
              className="inline-flex items-center gap-1 text-[11px] px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 transition"
            >
              <RefreshCw className="w-3 h-3" />
              สุ่มใหม่
            </button>
          </div>
        </div>
        <div className="font-mono text-xs sm:text-sm text-amber-300 leading-relaxed tracking-wide">
          {scramble.join(' ')}
        </div>
      </div>

      {/* Big Interactive Timer Pad */}
      <button
        type="button"
        onClick={handleTouchPad}
        className={`w-full rounded-2xl border-2 py-8 px-4 flex flex-col items-center justify-center transition select-none cursor-pointer ${
          phase === 'ready'
            ? 'bg-emerald-950/60 border-emerald-400 text-emerald-300 shadow-lg shadow-emerald-500/20'
            : phase === 'holding'
              ? 'bg-rose-950/50 border-rose-400 text-rose-300'
              : phase === 'running'
                ? 'bg-cyan-950/50 border-cyan-400 text-white'
                : phase === 'inspecting'
                  ? 'bg-amber-950/50 border-amber-400 text-amber-300'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-600 text-white'
        }`}
      >
        <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">
          {phase === 'inspecting'
            ? inspectionLeft > 0
              ? `${inspectionLeft}`
              : inspectionLeft > -2
                ? '+2'
                : 'DNF'
            : formatTimeMs(displayMs)}
        </div>
        <div className="text-xs mt-2 opacity-80">
          {phase === 'idle' && (useInspection ? 'กด Spacebar หรือแตะเพื่อเริ่มดูลูก 15 วินาที' : 'กด Spacebar ค้าง 0.3 วิ หรือแตะที่นี่เพื่อเริ่ม')}
          {phase === 'inspecting' && 'กำลังนับเวลาดูลูก (กด Spacebar ค้างเมื่อพร้อม)'}
          {phase === 'holding' && 'ค้างไว้อีกนิด...'}
          {phase === 'ready' && 'ปล่อยมือเพื่อจับเวลา!'}
          {phase === 'running' && 'กดปุ่มใดก็ได้ หรือแตะที่นี่เพื่อหยุดเวลา'}
        </div>
      </button>

      {/* Statistics Summary */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: 'Best', val: stats.best, highlight: true },
          { label: 'Ao5', val: stats.ao5 },
          { label: 'Ao12', val: stats.ao12 },
          { label: 'จำนวนรอบ', val: `${stats.count}` },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl bg-slate-900/80 border border-slate-800 p-2 text-center"
          >
            <div className="text-[10px] text-slate-400">{item.label}</div>
            <div
              className={`font-mono text-xs sm:text-sm font-bold mt-0.5 ${
                item.highlight ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {item.val}
            </div>
          </div>
        ))}
      </div>

      {/* Sync + History Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={records.length === 0 || syncing}
          onClick={syncToCloud}
          className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-cyan-300 border border-slate-700 transition cursor-pointer"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          {syncing ? 'กำลังซิงก์...' : 'ซิงก์สถิติล่าสุดไป GitHub'}
        </button>

        {records.length > 0 && (
          <button
            type="button"
            onClick={() => setRecords([])}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-rose-950/60 text-slate-400 hover:text-rose-300 border border-slate-800 transition"
          >
            <Trash2 className="w-3.5 h-3.5" />
            ล้างประวัติ
          </button>
        )}
      </div>

      {syncStatus && (
        <div className="text-[11px] rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-cyan-200">
          {syncStatus}
        </div>
      )}

      {/* History List */}
      <div className="flex flex-col gap-1.5 max-h-[210px] overflow-y-auto pr-1">
        {records.length === 0 ? (
          <div className="rounded-xl bg-slate-900/50 border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            <Trophy className="w-5 h-5 mx-auto mb-1 opacity-50" />
            ยังไม่มีบันทึกเวลา ลองบิดตาม Scramble แล้วจับเวลาดูเลยครับ!
          </div>
        ) : (
          records.map((rec, idx) => (
            <div
              key={rec.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-slate-900/80 border border-slate-800 px-2.5 py-1.5 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-mono text-[10px] text-slate-500 w-6">
                  #{records.length - idx}
                </span>
                <span className="font-mono font-bold text-white">
                  {rec.penalty === 'dnf'
                    ? 'DNF'
                    : rec.penalty === '+2'
                      ? `${formatTimeMs(rec.timeMs + 2000)}+`
                      : formatTimeMs(rec.timeMs)}
                </span>
                <span className="text-[10px] text-slate-500 truncate font-mono">
                  {rec.scramble}
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => togglePenalty(rec.id, '+2')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    rec.penalty === '+2'
                      ? 'bg-amber-500/30 text-amber-300'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  +2
                </button>
                <button
                  type="button"
                  onClick={() => togglePenalty(rec.id, 'dnf')}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono inline-flex items-center gap-0.5 ${
                    rec.penalty === 'dnf'
                      ? 'bg-rose-500/30 text-rose-300'
                      : 'bg-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  <Flag className="w-2.5 h-2.5" />
                  DNF
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
