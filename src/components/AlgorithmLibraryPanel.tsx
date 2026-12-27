import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Search,
  Sparkles,
} from 'lucide-react';
import type { AlgorithmEntry, AlgorithmsCatalog, FaceKey } from '../engine/types';
import { IsometricCubeDiagram, TopCaseDiagram } from './AlgorithmCaseDiagram';

interface AlgorithmLibraryPanelProps {
  catalog: AlgorithmsCatalog;
  catalogSource: 'github' | 'bundled';
  activePreviewId: string | null;
  activePreviewTitle: string | null;
  activeStepIdx: number;
  activeTotalSteps: number;
  isPlaying: boolean;
  onTestMove: (move: string) => void;
  onPreviewAlgorithmInPlace: (alg: AlgorithmEntry, autoPlay?: boolean) => void;
  onPreviewStageInPlace: (stage: AlgorithmsCatalog['stages'][number], autoPlay?: boolean) => void;
  onPreviewTriggerMoves: (trigId: string, title: string, moves: string, autoPlay?: boolean) => void;
  onDemoPrev: () => void;
  onDemoNext: () => void;
  onDemoTogglePlay: () => void;
  onDemoReset: () => void;
  onOpenFullTutor: () => void;
}

type CategoryFilter = 'popular' | 'all' | 'beginner' | 'f2l' | 'oll' | 'pll';

const COMMON_TRIGGERS = [
  { id: 'trig-sexy', label: 'Sexy Move', moves: "R U R' U'", descTh: 'ขวา ขึ้น-ปัด-ลง-กลับ' },
  { id: 'trig-inv-sexy', label: 'Inverse Sexy', moves: "U R U' R'", descTh: 'ปัด-ขึ้น-กลับ-ลง' },
  { id: 'trig-left', label: 'Left Trigger', moves: "L' U' L U", descTh: 'ซ้าย ขึ้น-ปัด-ลง-กลับ' },
  { id: 'trig-sledge', label: 'Sledgehammer', moves: "R' F R F'", descTh: 'ค้อนทุบ พลิกขอบ' },
  { id: 'trig-sune', label: 'Sune', moves: "R U R' U R U2 R'", descTh: 'เรียงขอบ / OLL 27' },
  { id: 'trig-fruruf', label: 'F R U R\' U\' F\'', moves: "F R U R' U' F'", descTh: 'ทำกากบาทเหลือง' },
];

function notationToHighlightLayer(symbol: string): FaceKey | 'M' | 'x' | 'y' | 'z' {
  const base = symbol.replace(/['2]/g, '').toLowerCase();
  if (base === 'r') return 'R';
  if (base === 'l') return 'L';
  if (base === 'u') return 'U';
  if (base === 'd') return 'D';
  if (base === 'f') return 'F';
  if (base === 'b') return 'B';
  if (base === 'm') return 'M';
  if (base === 'x' || base === 'y' || base === 'z') return base;
  return 'U';
}

export const AlgorithmLibraryPanel: React.FC<AlgorithmLibraryPanelProps> = ({
  catalog,
  catalogSource,
  activePreviewId,
  activePreviewTitle,
  activeStepIdx,
  activeTotalSteps,
  isPlaying,
  onTestMove,
  onPreviewAlgorithmInPlace,
  onPreviewStageInPlace,
  onPreviewTriggerMoves,
  onDemoPrev,
  onDemoNext,
  onDemoTogglePlay,
  onDemoReset,
  onOpenFullTutor,
}) => {
  const [subTab, setSubTab] = useState<'stages' | 'algorithms' | 'notation'>('algorithms');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [activeNotationSymbol, setActiveNotationSymbol] = useState<string | null>(null);

  const filteredAlgorithms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.algorithms.filter((a) => {
      if (catFilter === 'popular' && !a.popular) return false;
      if (catFilter !== 'all' && catFilter !== 'popular' && a.category !== catFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.nameTh.toLowerCase().includes(q) ||
        a.moves.toLowerCase().includes(q) ||
        a.whenToUseTh.toLowerCase().includes(q)
      );
    });
  }, [catalog.algorithms, catFilter, query]);

  const renderCaseDiagram = (alg: AlgorithmEntry) => {
    if (alg.category === 'oll') {
      return <TopCaseDiagram moves={alg.moves} variant="oll" size={64} />;
    }
    if (alg.category === 'pll') {
      return <TopCaseDiagram moves={alg.moves} variant="pll" size={64} />;
    }
    return <IsometricCubeDiagram movesToInvert={alg.moves} size={64} />;
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            คลังสูตร &amp; รหัสหมุนทั้งหมด
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            คลิกที่รูปหรือการ์ดใดก็ได้เพื่อเปลี่ยนโมเดล 3D และดูท่าหมุนทันที
          </p>
        </div>
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full border shrink-0 ${
            catalogSource === 'github'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}
          title="ดึงข้อมูลคลังสูตรจาก GitHub Repository"
        >
          {catalogSource === 'github' ? 'GitHub Synced' : 'Local Catalog'}
        </span>
      </div>

      {/* Inline Active 3D Demo Mini-Controller */}
      {activePreviewTitle && activeTotalSteps > 0 && (
        <div className="rounded-xl bg-cyan-950/35 border border-cyan-500/40 p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold text-cyan-300 uppercase tracking-wide">
                กำลังแสดงบน 3D ({Math.max(0, activeStepIdx + 1)}/{activeTotalSteps})
              </div>
              <div className="text-xs font-bold text-white truncate">{activePreviewTitle}</div>
            </div>
            <button
              type="button"
              onClick={onOpenFullTutor}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-[10px] text-cyan-300 border border-slate-700 transition cursor-pointer"
              title="สลับไปหน้าสอนแก้เต็มรูปแบบ"
            >
              <Maximize2 className="w-3 h-3" />
              โหมดสอนเต็ม
            </button>
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={onDemoReset}
              className="py-1.5 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-[11px] flex items-center justify-center gap-1 border border-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              ตั้งใหม่
            </button>
            <button
              type="button"
              disabled={activeStepIdx < 0}
              onClick={onDemoPrev}
              className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              ย้อน
            </button>
            <button
              type="button"
              onClick={onDemoTogglePlay}
              className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer ${
                isPlaying
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-cyan-600 hover:bg-cyan-500 text-white'
              }`}
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {isPlaying ? 'หยุด' : 'เล่น'}
            </button>
            <button
              type="button"
              disabled={activeStepIdx >= activeTotalSteps - 1}
              onClick={onDemoNext}
              className="py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-[11px] font-semibold flex items-center justify-center gap-1 cursor-pointer"
            >
              ถัดไป
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('stages')}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === 'stages'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          แผนที่ 7 ขั้น
        </button>
        <button
          type="button"
          onClick={() => setSubTab('algorithms')}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === 'algorithms'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          สูตรทั้งหมด
        </button>
        <button
          type="button"
          onClick={() => setSubTab('notation')}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            subTab === 'notation'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          รหัสหมุน 3D
        </button>
      </div>

      {/* Tab 1: 7 Stages Overview with 3D Diagrams & Live Sync */}
      {subTab === 'stages' && (
        <div className="flex flex-col gap-2.5 max-h-[470px] overflow-y-auto pr-1">
          {catalog.stages.map((st) => {
            const stagePreviewId = `stage-${st.id}`;
            const isSelected = activePreviewId === stagePreviewId;
            return (
              <div
                key={st.id}
                role="button"
                tabIndex={0}
                onClick={() => onPreviewStageInPlace(st, false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onPreviewStageInPlace(st, false);
                  }
                }}
                className={`rounded-xl border p-3 transition cursor-pointer flex items-start gap-3 ${
                  isSelected
                    ? 'bg-cyan-950/35 border-cyan-400 ring-1 ring-cyan-400/40'
                    : 'bg-slate-900/80 border-slate-800 hover:border-cyan-500/40'
                }`}
              >
                <IsometricCubeDiagram
                  movesToInvert={st.demoMoves ?? 'R U R\' U\''}
                  size={60}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-cyan-300 truncate">{st.titleTh}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPreviewStageInPlace(st, true);
                      }}
                      className="shrink-0 inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      เล่น 3D
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{st.goalTh}</p>
                  <div className="mt-1.5 rounded-lg bg-slate-950/90 border border-slate-800/80 px-2 py-1 font-mono text-[11px] text-amber-300 truncate">
                    {st.keyFormula}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 2: Algorithms List with OLL/PLL/3D Diagrams */}
      {subTab === 'algorithms' && (
        <div className="flex flex-col gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ค้นหาชื่อสูตร หรือรหัส เช่น Sune, T Perm, R U R'..."
              className="w-full rounded-xl bg-slate-900 border border-slate-800 pl-8 pr-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['popular', 'สูตรใช้บ่อย'],
                ['all', 'ทั้งหมด'],
                ['beginner', 'พื้นฐาน'],
                ['f2l', 'F2L'],
                ['oll', 'OLL'],
                ['pll', 'PLL (21 สูตร)'],
              ] as Array<[CategoryFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCatFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition inline-flex items-center gap-1 cursor-pointer ${
                  catFilter === key
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {key === 'popular' && <Flame className="w-3 h-3 text-amber-400" />}
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 max-h-[430px] overflow-y-auto pr-1">
            {filteredAlgorithms.map((alg) => {
              const isSelected = activePreviewId === alg.id;
              return (
                <div
                  key={alg.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onPreviewAlgorithmInPlace(alg, false)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onPreviewAlgorithmInPlace(alg, false);
                    }
                  }}
                  className={`rounded-xl border p-2.5 transition cursor-pointer flex items-start gap-3 ${
                    isSelected
                      ? 'bg-cyan-950/35 border-cyan-400 ring-1 ring-cyan-400/40'
                      : 'bg-slate-900/80 border-slate-800 hover:border-cyan-500/40'
                  }`}
                >
                  {/* Visual Diagram (OLL / PLL with arrows / 3D Iso) */}
                  <div className="flex flex-col items-center gap-1 shrink-0">
                    {renderCaseDiagram(alg)}
                    <span className="text-[9px] uppercase font-mono text-slate-400">
                      {alg.category}
                    </span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                          <span className="truncate">{alg.nameTh}</span>
                          {alg.popular && (
                            <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              นิยมใช้
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{alg.name}</div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPreviewAlgorithmInPlace(alg, true);
                        }}
                        className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold transition cursor-pointer"
                        title="จำลองและเล่นแอนิเมชันบน 3D ทันที"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        เล่น 3D
                      </button>
                    </div>

                    <div className="mt-1.5 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 font-mono text-xs text-amber-300 tracking-wide">
                      {alg.moves}
                    </div>

                    <p className="text-[11px] text-slate-300 mt-1.5 leading-relaxed">
                      <strong className="text-slate-200">ใช้เมื่อ:</strong> {alg.whenToUseTh}
                    </p>
                    {alg.tipsTh && (
                      <p className="text-[10px] text-cyan-300/90 mt-1 flex items-start gap-1">
                        <Sparkles className="w-3 h-3 shrink-0 mt-0.5" />
                        <span>{alg.tipsTh}</span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 3: Interactive Notation Playground + Common Triggers */}
      {subTab === 'notation' && (
        <div className="flex flex-col gap-3 max-h-[470px] overflow-y-auto pr-1">
          <div className="rounded-xl bg-cyan-950/30 border border-cyan-500/30 p-2.5 text-xs text-cyan-200 flex items-start gap-2">
            <Compass className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              คลิกที่รูปหรือปุ่มรหัสหมุนเพื่อหมุนลูกบาศก์ 3D ทางซ้ายทันที — เครื่องหมาย{' '}
              <code className="px-1 rounded bg-slate-800 text-amber-300">&apos;</code> คือทวนเข็ม,{' '}
              <code className="px-1 rounded bg-slate-800 text-amber-300">2</code> คือหมุน 180°
            </span>
          </div>

          {/* Common Triggers section */}
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5">
            <div className="text-[11px] font-bold text-amber-300 flex items-center gap-1.5 mb-2">
              <Flame className="w-3.5 h-3.5" />
              ชุดรหัสที่นักเล่นมักใช้บ่อย (Triggers — กดดูบน 3D ได้เลย)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {COMMON_TRIGGERS.map((trig) => {
                const isSel = activePreviewId === trig.id;
                return (
                  <button
                    key={trig.id}
                    type="button"
                    onClick={() => onPreviewTriggerMoves(trig.id, trig.label, trig.moves, true)}
                    className={`p-2 rounded-lg border text-left transition cursor-pointer ${
                      isSel
                        ? 'bg-cyan-950/50 border-cyan-400'
                        : 'bg-slate-950/80 border-slate-800 hover:border-cyan-500/50'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white">{trig.label}</div>
                    <div className="font-mono text-[11px] text-amber-300 mt-0.5">{trig.moves}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5">{trig.descTh}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* All Notations with 3D Isometric Arrow Diagrams */}
          <div className="grid grid-cols-1 gap-2">
            {catalog.notations.map((n) => {
              const isSelected = activeNotationSymbol === n.symbol;
              return (
                <div
                  key={n.symbol}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setActiveNotationSymbol(n.symbol);
                    onTestMove(n.symbol);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveNotationSymbol(n.symbol);
                      onTestMove(n.symbol);
                    }
                  }}
                  className={`flex items-center justify-between gap-2.5 rounded-xl border p-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-cyan-950/35 border-cyan-400'
                      : 'bg-slate-900/80 border-slate-800 hover:border-cyan-500/40'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IsometricCubeDiagram
                      highlightLayer={notationToHighlightLayer(n.symbol)}
                      notationSymbol={n.symbol}
                      size={52}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-mono font-bold text-xs">
                          {n.symbol}
                        </span>
                        <span className="text-xs font-semibold text-white truncate">
                          {n.titleTh}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {n.faceTh} • {n.directionTh}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 text-cyan-300 font-medium">
                    หมุน 3D
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
