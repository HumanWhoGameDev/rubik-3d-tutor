import React, { useMemo, useState } from 'react';
import { BookOpen, Compass, Eye, Search, Sparkles } from 'lucide-react';
import type { AlgorithmEntry, AlgorithmsCatalog } from '../engine/types';

interface AlgorithmLibraryPanelProps {
  catalog: AlgorithmsCatalog;
  catalogSource: 'github' | 'bundled';
  onTestMove: (move: string) => void;
  onPreviewAlgorithm: (alg: AlgorithmEntry) => void;
}

type CategoryFilter = 'all' | 'beginner' | 'f2l' | 'oll' | 'pll';

export const AlgorithmLibraryPanel: React.FC<AlgorithmLibraryPanelProps> = ({
  catalog,
  catalogSource,
  onTestMove,
  onPreviewAlgorithm,
}) => {
  const [subTab, setSubTab] = useState<'stages' | 'algorithms' | 'notation'>('stages');
  const [catFilter, setCatFilter] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');

  const filteredAlgorithms = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.algorithms.filter((a) => {
      if (catFilter !== 'all' && a.category !== catFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.nameTh.toLowerCase().includes(q) ||
        a.moves.toLowerCase().includes(q) ||
        a.whenToUseTh.toLowerCase().includes(q)
      );
    });
  }, [catalog.algorithms, catFilter, query]);

  return (
    <div className="flex flex-col gap-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            คลังสูตร & รหัสหมุนทั้งหมด
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            กดลองหมุนหรือกดจำลองดู 3D ได้ทุกสูตร ({catalog.algorithms.length} สูตร)
          </p>
        </div>
        <span
          className={`text-[10px] px-2 py-0.5 rounded-full border ${
            catalogSource === 'github'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800 text-slate-300 border-slate-700'
          }`}
          title="ดึงข้อมูลคลังสูตรจาก GitHub Repository"
        >
          {catalogSource === 'github' ? 'GitHub Synced' : 'Local Catalog'}
        </span>
      </div>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1.5 bg-slate-900 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('stages')}
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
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
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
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
          className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition ${
            subTab === 'notation'
              ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          รหัสหมุน 3D
        </button>
      </div>

      {/* Tab 1: 7 Stages Overview */}
      {subTab === 'stages' && (
        <div className="flex flex-col gap-2.5 max-h-[540px] overflow-y-auto pr-1">
          {catalog.stages.map((st) => (
            <div
              key={st.id}
              className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 hover:border-slate-700 transition"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-cyan-300">{st.titleTh}</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                  {st.subtitleTh}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{st.goalTh}</p>
              <div className="mt-2 rounded-lg bg-slate-950/90 border border-slate-800/80 px-2.5 py-1.5 font-mono text-[11px] text-amber-300">
                {st.keyFormula}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Algorithms List */}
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
                ['all', 'ทั้งหมด'],
                ['beginner', 'พื้นฐาน (ชั้น 1-3)'],
                ['f2l', 'F2L'],
                ['oll', 'OLL'],
                ['pll', 'PLL (21 สูตร)'],
              ] as Array<[CategoryFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setCatFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition ${
                  catFilter === key
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2 max-h-[460px] overflow-y-auto pr-1">
            {filteredAlgorithms.map((alg) => (
              <div
                key={alg.id}
                className="rounded-xl bg-slate-900/80 border border-slate-800 p-3 hover:border-cyan-500/40 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300">
                        {alg.category}
                      </span>
                      <span className="text-xs font-bold text-white">{alg.nameTh}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">{alg.name}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPreviewAlgorithm(alg)}
                    className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-[11px] font-semibold transition cursor-pointer"
                    title="ตั้งโจทย์แล้วสอนหมุนสูตรนี้ทีละขั้นบน 3D"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    ดู 3D
                  </button>
                </div>

                <div className="mt-2 rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono text-xs text-amber-300 tracking-wide">
                  {alg.moves}
                </div>

                <p className="text-[11px] text-slate-300 mt-2 leading-relaxed">
                  <strong className="text-slate-200">ใช้เมื่อ:</strong> {alg.whenToUseTh}
                </p>
                {alg.tipsTh && (
                  <p className="text-[11px] text-cyan-300/90 mt-1 flex items-start gap-1">
                    <Sparkles className="w-3 h-3 shrink-0 mt-0.5" />
                    <span>{alg.tipsTh}</span>
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Interactive Notation Playground */}
      {subTab === 'notation' && (
        <div className="flex flex-col gap-3 max-h-[540px] overflow-y-auto pr-1">
          <div className="rounded-xl bg-cyan-950/30 border border-cyan-500/30 p-2.5 text-xs text-cyan-200 flex items-start gap-2">
            <Compass className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <span>
              กดปุ่มรหัสหมุนด้านล่างเพื่อทดลองหมุนจริงบนลูกบาศก์ 3D ทันที! เครื่องหมาย{' '}
              <code className="px-1 rounded bg-slate-800 text-amber-300">&apos;</code> คือทวนเข็มนาฬิกา,{' '}
              <code className="px-1 rounded bg-slate-800 text-amber-300">2</code> คือหมุน 180°
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {catalog.notations.map((n) => (
              <div
                key={n.symbol}
                className="flex items-center justify-between gap-2 rounded-xl bg-slate-900/80 border border-slate-800 p-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => onTestMove(n.symbol)}
                    className="w-11 h-10 shrink-0 rounded-lg bg-slate-800 hover:bg-cyan-600 text-amber-300 hover:text-white font-mono font-bold text-sm border border-slate-700 transition cursor-pointer"
                  >
                    {n.symbol}
                  </button>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white truncate">
                      {n.titleTh} — {n.faceTh}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{n.directionTh}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTestMove(n.symbol)}
                  className="shrink-0 text-[11px] px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 transition cursor-pointer"
                >
                  หมุนดู
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
