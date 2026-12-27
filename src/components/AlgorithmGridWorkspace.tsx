import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Box,
  Flame,
  Layers,
  Play,
  Search,
  Star,
} from 'lucide-react';
import type { AlgorithmEntry, AlgorithmsCatalog } from '../engine/types';
import { TopCaseDiagram } from './AlgorithmCaseDiagram';
import { LiveMiniCube3D } from './LiveMiniCube3D';

export type GridCategory =
  | 'all'
  | 'favorites'
  | 'popular'
  | 'stages'
  | 'beginner'
  | 'f2l'
  | 'oll'
  | 'pll'
  | 'pattern'
  | 'notation';

interface AlgorithmGridWorkspaceProps {
  catalog: AlgorithmsCatalog;
  catalogSource: 'github' | 'bundled';
  activePreviewId: string | null;
  activeNotationSymbol: string | null;
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  onSelectAlgorithm: (alg: AlgorithmEntry, autoPlay?: boolean) => void;
  onSelectStage: (stage: AlgorithmsCatalog['stages'][number], autoPlay?: boolean) => void;
  onSelectNotation: (symbol: string) => void;
}

export const AlgorithmGridWorkspace: React.FC<AlgorithmGridWorkspaceProps> = ({
  catalog,
  catalogSource,
  activePreviewId,
  activeNotationSymbol,
  favorites,
  onToggleFavorite,
  onSelectAlgorithm,
  onSelectStage,
  onSelectNotation,
}) => {
  const [category, setCategory] = useState<GridCategory>('all');
  const [query, setQuery] = useState('');
  const [force3DAllCards, setForce3DAllCards] = useState(false);

  const favSet = useMemo(() => new Set(favorites), [favorites]);
  const q = query.trim().toLowerCase();

  const filteredStages = useMemo(() => {
    if (category !== 'all' && category !== 'stages') return [];
    return catalog.stages.filter((st) => {
      if (!q) return true;
      return (
        st.titleTh.toLowerCase().includes(q) ||
        st.keyFormula.toLowerCase().includes(q) ||
        st.goalTh.toLowerCase().includes(q)
      );
    });
  }, [catalog.stages, category, q]);

  const filteredAlgorithms = useMemo(() => {
    if (category === 'stages' || category === 'notation') return [];
    return catalog.algorithms.filter((alg) => {
      if (category === 'favorites' && !favSet.has(alg.id)) return false;
      if (category === 'popular' && !alg.popular) return false;
      if (
        category !== 'all' &&
        category !== 'favorites' &&
        category !== 'popular' &&
        alg.category !== category
      ) {
        return false;
      }
      if (!q) return true;
      return (
        alg.name.toLowerCase().includes(q) ||
        alg.nameTh.toLowerCase().includes(q) ||
        alg.moves.toLowerCase().includes(q) ||
        alg.whenToUseTh.toLowerCase().includes(q)
      );
    });
  }, [catalog.algorithms, category, favSet, q]);

  const filteredNotations = useMemo(() => {
    if (category !== 'all' && category !== 'notation') return [];
    return catalog.notations.filter((n) => {
      if (!q) return true;
      return (
        n.symbol.toLowerCase().includes(q) ||
        n.titleTh.toLowerCase().includes(q) ||
        n.faceTh.toLowerCase().includes(q) ||
        n.directionTh.toLowerCase().includes(q)
      );
    });
  }, [catalog.notations, category, q]);

  const groupedAlgorithms = useMemo(() => {
    const groups: Array<{
      key: string;
      title: string;
      subGroups: Array<{ subKey: string; subTitle: string | null; items: AlgorithmEntry[] }>;
      totalCount: number;
    }> = [];

    const buckets: Array<{ key: AlgorithmEntry['category']; title: string }> = [
      { key: 'beginner', title: 'สูตรพื้นฐาน (ชั้นที่ 1 – ชั้นสุดท้าย)' },
      { key: 'f2l', title: 'F2L — เก็บชั้น 1+2 พร้อมกัน (ครบ 41 กรณี)' },
      { key: 'oll', title: 'OLL — เรียงตามรูปร่างที่คล้ายกัน (ครบ 57 สูตร)' },
      { key: 'pll', title: 'PLL — เรียงตามรูปแบบจุดสังเกต (ครบ 21 สูตร)' },
      { key: 'pattern', title: 'ลวดลายพิเศษบนลูก 3x3 (Patterns)' },
    ];

    for (const b of buckets) {
      const items = filteredAlgorithms
        .filter((a) => a.category === b.key)
        .sort((a, bItem) => (a.sortOrder ?? 9999) - (bItem.sortOrder ?? 9999));
      if (items.length === 0) continue;

      const subMap = new Map<string, AlgorithmEntry[]>();
      for (const item of items) {
        const sg = item.shapeGroup ?? '__default__';
        const list = subMap.get(sg);
        if (list) list.push(item);
        else subMap.set(sg, [item]);
      }

      const subGroups = Array.from(subMap.entries()).map(([sg, subItems]) => ({
        subKey: sg,
        subTitle: sg === '__default__' ? null : sg,
        items: subItems,
      }));

      groups.push({ key: b.key, title: b.title, subGroups, totalCount: items.length });
    }
    return groups;
  }, [filteredAlgorithms]);

  const renderBigDiagram = (alg: AlgorithmEntry) => {
    if (!force3DAllCards && alg.category === 'oll') {
      return <TopCaseDiagram moves={alg.moves} variant="oll" size={118} />;
    }
    if (!force3DAllCards && alg.category === 'pll') {
      return <TopCaseDiagram moves={alg.moves} variant="pll" size={118} />;
    }
    return <LiveMiniCube3D moves={alg.moves} mode="sequence" size={148} />;
  };

  const tabs: Array<{ key: GridCategory; label: string; icon?: React.ReactNode }> = [
    { key: 'all', label: 'ทั้งหมด' },
    {
      key: 'popular',
      label: 'สูตรใช้บ่อย',
      icon: <Flame className="w-3.5 h-3.5 text-amber-400" />,
    },
    { key: 'stages', label: 'แผนที่ 7 ขั้น' },
    { key: 'beginner', label: 'พื้นฐาน' },
    { key: 'f2l', label: 'F2L (41)' },
    { key: 'oll', label: 'OLL (57)' },
    { key: 'pll', label: 'PLL (21)' },
    { key: 'pattern', label: 'ลวดลาย' },
    { key: 'notation', label: 'รหัสหมุน 3D' },
    {
      key: 'favorites',
      label: `โปรด (${favorites.length})`,
      icon: <Star className="w-3.5 h-3.5 text-yellow-400" />,
    },
  ];

  const hasAnyResult =
    filteredStages.length > 0 ||
    groupedAlgorithms.length > 0 ||
    filteredNotations.length > 0;

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-950">
      {/* Top Explorer Toolbar */}
      <div className="shrink-0 border-b border-slate-800/90 bg-slate-900/50 px-4 py-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">
              คลังสูตร &amp; รหัสหมุนทั้งหมด
            </h2>
            <span className="text-[11px] text-slate-400 hidden sm:inline">
              — คลิกที่การ์ดเพื่อแสดง 3D ทางซ้ายและดูรายละเอียด
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setForce3DAllCards((v) => !v)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border inline-flex items-center gap-1.5 transition cursor-pointer ${
                force3DAllCards
                  ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
              title="สลับการ์ด OLL/PLL ระหว่างแผนภาพ Top-View กับ 3D หมุนโชว์"
            >
              <Box className="w-3.5 h-3.5 text-cyan-400" />
              {force3DAllCards ? '3D หมุนทุกการ์ด' : 'OLL/PLL: Top-View'}
            </button>
            <div className="relative w-48 sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาชื่อสูตร / รหัสหมุน..."
                className="w-full rounded-lg bg-slate-950 border border-slate-800 pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <span
              className={`text-[10px] px-2 py-1 rounded-md border shrink-0 ${
                catalogSource === 'github'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-slate-900 text-slate-400 border-slate-800'
              }`}
            >
              {catalogSource === 'github' ? 'GitHub Synced' : 'Local Catalog'}
            </span>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex flex-wrap gap-1.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setCategory(t.key)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border transition inline-flex items-center gap-1 cursor-pointer ${
                category === t.key
                  ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200'
                  : 'bg-slate-900/90 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scrollable Explorer Grid Area */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-6">
        {!hasAnyResult && (
          <div className="rounded-2xl border border-dashed border-slate-800 p-10 text-center text-xs text-slate-500">
            ไม่พบสูตรหรือรหัสหมุนที่ตรงกับคำค้นหา
          </div>
        )}

        {/* Section 1: 7-Stage Roadmap */}
        {filteredStages.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 border-b border-slate-800/70 pb-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-400" />
              <span>แผนที่ 7 ขั้นตอน (ชั้นที่ 1 → ชั้นสุดท้าย)</span>
              <span className="text-slate-500 font-mono">{filteredStages.length}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
              {filteredStages.map((st) => {
                const isSelected = activePreviewId === `stage-${st.id}`;
                return (
                  <div
                    key={st.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectStage(st, false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectStage(st, false);
                      }
                    }}
                    className={`group relative rounded-2xl border p-3 flex flex-col items-center text-center gap-1.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-950/35 border-cyan-400 ring-2 ring-cyan-400/30 shadow-lg shadow-cyan-500/10'
                        : 'bg-slate-900/60 border-slate-800/80 hover:border-cyan-500/50 hover:bg-slate-900'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectStage(st, true);
                      }}
                      title="เล่น 3D ทันที"
                      className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-slate-800/80 hover:bg-cyan-600 text-cyan-300 hover:text-white opacity-70 group-hover:opacity-100 transition cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>

                    <LiveMiniCube3D
                      moves={st.demoMoves ?? "R U R' U'"}
                      mode="sequence"
                      cameraView={st.id <= 2 ? 'bottom-front' : 'default'}
                      size={148}
                    />

                    <div className="w-full">
                      <div className="text-xs font-bold text-white line-clamp-2 leading-snug">
                        {st.titleTh}
                      </div>
                      <div className="mt-1.5 rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 font-mono text-[10px] text-amber-300 truncate">
                        {st.keyFormula}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 2: Grouped Algorithm Cards [Image] -> <Name> -> Solution */}
        {groupedAlgorithms.map((grp) => (
          <section key={grp.key} className="flex flex-col gap-4">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-200 border-b border-slate-800/80 pb-1.5">
              <span>{grp.title}</span>
              <span className="text-slate-500 font-mono">{grp.totalCount}</span>
            </div>

            {grp.subGroups.map((sub) => (
              <div key={sub.subKey} className="flex flex-col gap-2.5">
                {sub.subTitle && (
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-cyan-300/90 pl-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    <span>{sub.subTitle}</span>
                    <span className="text-slate-500 font-mono text-[10px]">
                      ({sub.items.length})
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
                  {sub.items.map((alg) => {
                    const isSelected = activePreviewId === alg.id;
                    const isFav = favSet.has(alg.id);
                    const altCount = alg.alternatives?.length ?? 0;
                    return (
                      <div
                        key={alg.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectAlgorithm(alg, false)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectAlgorithm(alg, false);
                          }
                        }}
                        className={`group relative rounded-2xl border p-3 flex flex-col items-center text-center gap-1.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-cyan-950/35 border-cyan-400 ring-2 ring-cyan-400/30 shadow-lg shadow-cyan-500/10'
                            : 'bg-slate-900/60 border-slate-800/80 hover:border-cyan-500/50 hover:bg-slate-900'
                        }`}
                      >
                        {/* Top-left Favorite, Popular & Alternative Count badges */}
                        <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1 flex-wrap max-w-[75%]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onToggleFavorite(alg.id);
                            }}
                            title={isFav ? 'นำออกจากรายการโปรด' : 'บันทึกเป็นรายการโปรด'}
                            className={`p-1 rounded-md transition cursor-pointer ${
                              isFav
                                ? 'text-yellow-400 bg-yellow-500/10'
                                : 'text-slate-600 hover:text-yellow-400 opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            <Star className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                          </button>
                          {alg.popular && (
                            <span
                              title="สูตรยอดนิยม"
                              className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold"
                            >
                              ฮิต
                            </span>
                          )}
                          {altCount > 0 && (
                            <span
                              title={`มี ${1 + altCount} สูตรทางเลือกสำหรับรูปนี้ — คลิกการ์ดเพื่อเลือกดู`}
                              className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 font-semibold"
                            >
                              {1 + altCount} สูตร
                            </span>
                          )}
                        </div>

                        {/* Top-right Quick Play */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectAlgorithm(alg, true);
                          }}
                          title="เล่นท่าหมุนนี้บน 3D ทันที"
                          className="absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg bg-slate-800/80 hover:bg-cyan-600 text-cyan-300 hover:text-white opacity-70 group-hover:opacity-100 transition cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>

                        {/* 1. Prominent Visual Diagram */}
                        <div className="flex items-center justify-center py-1">
                          {renderBigDiagram(alg)}
                        </div>

                        {/* 2. Name */}
                        <div className="w-full">
                          <div className="text-xs font-bold text-white line-clamp-1" title={alg.nameTh}>
                            {alg.name}
                          </div>
                          <div className="text-[11px] text-slate-400 line-clamp-1 mt-0.5" title={alg.nameTh}>
                            {alg.nameTh}
                          </div>
                        </div>

                        {/* 3. Solution Formula */}
                        <div
                          className="w-full mt-auto rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 font-mono text-[11px] font-semibold text-amber-300 break-words leading-snug"
                          title={alg.moves}
                        >
                          {alg.moves}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </section>
        ))}

        {/* Section 3: Notations Grid */}
        {filteredNotations.length > 0 && (
          <section className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-300 border-b border-slate-800/70 pb-1.5">
              <span>รหัสหมุน 3D ทั้งหมด (คลิกเพื่อดูการหมุนจริง)</span>
              <span className="text-slate-500 font-mono">{filteredNotations.length}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3.5">
              {filteredNotations.map((n) => {
                const isSelected = activeNotationSymbol === n.symbol;
                return (
                  <div
                    key={n.symbol}
                    role="button"
                    tabIndex={0}
                    onClick={() => onSelectNotation(n.symbol)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectNotation(n.symbol);
                      }
                    }}
                    className={`rounded-2xl border p-3 flex flex-col items-center text-center gap-1.5 transition cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-950/35 border-cyan-400 ring-2 ring-cyan-400/30'
                        : 'bg-slate-900/60 border-slate-800/80 hover:border-cyan-500/50 hover:bg-slate-900'
                    }`}
                  >
                    <LiveMiniCube3D
                      moves={n.symbol}
                      mode="notation"
                      size={144}
                    />
                    <div className="w-full">
                      <div className="text-xs font-bold text-white truncate">{n.titleTh}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">{n.faceTh}</div>
                    </div>
                    <div className="w-full mt-auto rounded-lg bg-slate-950 border border-slate-800 px-2 py-1 font-mono text-sm font-bold text-amber-300">
                      {n.symbol}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
