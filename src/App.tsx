import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Boxes,
  ChevronLeft,
  ChevronRight,
  Compass,
  GitBranch,
  Maximize2,
  Minimize2,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Star,
  Timer,
} from 'lucide-react';
import bundledCatalog from '../data/algorithms.json';
import { AlgorithmGridWorkspace } from './components/AlgorithmGridWorkspace';
import { ColorInputPanel } from './components/ColorInputPanel';
import {
  type CameraViewPreset,
  Cube3DViewer,
  type Cube3DViewerHandle,
} from './components/Cube3DViewer';
import { SpeedcubeTimerPanel } from './components/SpeedcubeTimerPanel';
import { MoveHoverTooltip3D, useMoveHoverTooltip } from './components/MoveHoverTooltip3D';
import { StepControllerPanel } from './components/StepControllerPanel';
import { solveBeginnerLayerByLayer } from './engine/beginnerSolver';
import {
  applyMove,
  applyMoves,
  createSolvedCube,
  cubeToFacelets,
  decodeFaceletsFromShareParam,
  describeMoveTh,
  encodeFaceletsToShareParam,
  faceletsToCube,
  generateRandomScramble,
  invertAlgorithm,
  invertMove,
  parseAlgorithm,
} from './engine/cube';
import type {
  AlgorithmEntry,
  AlgorithmsCatalog,
  ColorKey,
  Cubie,
  SolveResult,
  SolveStep,
} from './engine/types';
import { validateFacelets } from './engine/validator';

type SidebarMenu = 'library' | 'tutor' | 'input' | 'timer';

const FAVORITES_STORAGE_KEY = 'rubik-3d-tutor-favorites-v1';

export function App() {
  const viewerRef = useRef<Cube3DViewerHandle | null>(null);
  const optimalWorkerRef = useRef<Worker | null>(null);

  const [activeMenu, setActiveMenu] = useState<SidebarMenu>('library');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [is3DFullscreen, setIs3DFullscreen] = useState(false);

  const [catalog, setCatalog] = useState<AlgorithmsCatalog>(
    bundledCatalog as AlgorithmsCatalog
  );
  const [catalogSource, setCatalogSource] = useState<'github' | 'bundled'>('bundled');

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as string[]) : ['beg-right-trigger', 'beg-sune', 'pll-t'];
    } catch {
      return ['beg-right-trigger', 'beg-sune', 'pll-t'];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore storage quota errors
    }
  }, [favorites]);

  const toggleFavorite = useCallback((id: string) => {
    setFavorites((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }, []);

  // Initial state: check ?cube=... URL param for shareable states
  const initialStartCube = useMemo(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('cube');
      if (raw) {
        const decoded = decodeFaceletsFromShareParam(raw);
        if (decoded && validateFacelets(decoded).valid) {
          return faceletsToCube(decoded);
        }
      }
    } catch {
      // Ignore invalid URL query
    }
    return createSolvedCube();
  }, []);

  const [baseCubies, setBaseCubies] = useState<Cubie[]>(initialStartCube);
  const [displayCubies, setDisplayCubies] = useState<Cubie[]>(initialStartCube);
  const [editorFacelets, setEditorFacelets] = useState<Array<ColorKey | null>>(() =>
    cubeToFacelets(initialStartCube)
  );

  // Solver / Preview playback state
  const [solveResult, setSolveResult] = useState<SolveResult | null>(() => {
    const isInitialScrambled =
      cubeToFacelets(initialStartCube).join('') !==
      cubeToFacelets(createSolvedCube()).join('');
    return isInitialScrambled ? solveBeginnerLayerByLayer(initialStartCube) : null;
  });
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [isOptimalLoading, setIsOptimalLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Selected Library Item metadata for Left Detail Sidebar
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [selectedAlg, setSelectedAlg] = useState<AlgorithmEntry | null>(null);
  const [activeFormulaMoves, setActiveFormulaMoves] = useState<string | null>(null);
  const [selectedStage, setSelectedStage] = useState<AlgorithmsCatalog['stages'][number] | null>(
    null
  );
  const [activeNotationSymbol, setActiveNotationSymbol] = useState<string | null>(null);
  const [lastPreviewArrow, setLastPreviewArrow] = useState<string | null>(null);
  const {
    hoverState: quickPadHover,
    showTooltip: showQuickPadTooltip,
    hideTooltip: hideQuickPadTooltip,
  } = useMoveHoverTooltip();

  const transitionSeqRef = useRef(0);
  const [transitionEvent, setTransitionEvent] = useState<{
    id: number;
    move: string;
  } | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CameraViewPreset>('default');

  // Fetch live algorithm catalog from GitHub-backed Cloudflare Function
  useEffect(() => {
    let active = true;
    fetch('/api/algorithms')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { catalog?: AlgorithmsCatalog; source?: 'github' | 'bundled' } | null) => {
        if (!active || !payload?.catalog?.algorithms?.length) return;
        setCatalog(payload.catalog);
        setCatalogSource(payload.source === 'github' ? 'github' : 'bundled');
      })
      .catch(() => {
        // Keep bundled catalog in offline/dev mode
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      optimalWorkerRef.current?.terminate();
    };
  }, []);

  const triggerSingleMoveAnimation = useCallback((mv: string, nextCubies: Cubie[]) => {
    transitionSeqRef.current += 1;
    setTransitionEvent({ id: transitionSeqRef.current, move: mv });
    setDisplayCubies(nextCubies);
  }, []);

  const solveCubeWithMode = useCallback(
    (targetCubies: Cubie[], mode: 'beginner' | 'optimal') => {
      setIsPlaying(false);
      setActivePreviewId(null);
      setSelectedAlg(null);
      setSelectedStage(null);
      setActiveNotationSymbol(null);
      setLastPreviewArrow(null);
      setBaseCubies(targetCubies);
      setDisplayCubies(targetCubies);
      setEditorFacelets(cubeToFacelets(targetCubies));
      setCurrentStepIdx(-1);

      if (mode === 'beginner') {
        const res = solveBeginnerLayerByLayer(targetCubies);
        setSolveResult(res);
        setActiveMenu('tutor');
        setSidebarOpen(true);
        return;
      }

      setIsOptimalLoading(true);
      if (!optimalWorkerRef.current) {
        optimalWorkerRef.current = new Worker(
          new URL('./engine/optimalWorker.ts', import.meta.url),
          { type: 'module' }
        );
      }
      const reqId = Date.now();
      const worker = optimalWorkerRef.current;
      const handleMsg = (ev: MessageEvent<{ id: number; result?: SolveResult; error?: string }>) => {
        if (ev.data.id !== reqId) return;
        worker.removeEventListener('message', handleMsg);
        setIsOptimalLoading(false);
        if (ev.data.result) {
          setSolveResult(ev.data.result);
          setActiveMenu('tutor');
          setSidebarOpen(true);
        }
      };
      worker.addEventListener('message', handleMsg);
      worker.postMessage({ id: reqId, cubies: targetCubies });
    },
    []
  );

  const handleQuickScrambleAndSolve = useCallback(() => {
    const scramble = generateRandomScramble(20);
    const scrambled = applyMoves(createSolvedCube(), scramble);
    solveCubeWithMode(scrambled, 'beginner');
  }, [solveCubeWithMode]);

  const handleStepNext = useCallback(() => {
    if (!solveResult) return;
    const nextIdx = currentStepIdx + 1;
    if (nextIdx >= solveResult.steps.length) {
      setIsPlaying(false);
      return;
    }
    const step = solveResult.steps[nextIdx];
    const nextCube = applyMove(displayCubies, step.move);
    setCurrentStepIdx(nextIdx);
    triggerSingleMoveAnimation(step.move, nextCube);
  }, [currentStepIdx, displayCubies, solveResult, triggerSingleMoveAnimation]);

  const handleStepPrev = useCallback(() => {
    if (!solveResult || currentStepIdx < 0) return;
    setIsPlaying(false);
    const curStep = solveResult.steps[currentStepIdx];
    const revMove = invertMove(curStep.move);
    const prevCube = applyMove(displayCubies, revMove);
    setCurrentStepIdx(currentStepIdx - 1);
    triggerSingleMoveAnimation(revMove, prevCube);
  }, [currentStepIdx, displayCubies, solveResult, triggerSingleMoveAnimation]);

  const handleJumpToStep = useCallback(
    (targetIdx: number) => {
      if (!solveResult) return;
      setIsPlaying(false);
      const clamped = Math.max(-1, Math.min(targetIdx, solveResult.steps.length - 1));
      const movesToApply = solveResult.steps.slice(0, clamped + 1).map((s) => s.move);
      const targetState = applyMoves(baseCubies, movesToApply);
      setCurrentStepIdx(clamped);
      setDisplayCubies(targetState);
    },
    [baseCubies, solveResult]
  );

  // Auto-play interval
  useEffect(() => {
    if (!isPlaying || !solveResult) return;
    if (currentStepIdx >= solveResult.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const stepDelay = Math.max(200, Math.round(560 / speedMultiplier));
    const timer = window.setTimeout(() => {
      handleStepNext();
    }, stepDelay);
    return () => clearTimeout(timer);
  }, [currentStepIdx, handleStepNext, isPlaying, solveResult, speedMultiplier]);

  // Keyboard shortcuts: ArrowLeft/Right, F (Fullscreen 3D), Esc (Exit Fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (e.key === 'Escape' && is3DFullscreen) {
        e.preventDefault();
        setIs3DFullscreen(false);
        return;
      }
      if (activeMenu === 'timer' && !is3DFullscreen) return;

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        setIs3DFullscreen((v) => !v);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMenu, handleStepNext, handleStepPrev, is3DFullscreen]);

  const handleTestNotationMove = useCallback(
    (mv: string) => {
      setIsPlaying(false);
      setSolveResult(null);
      setCurrentStepIdx(-1);
      setActivePreviewId(null);
      setSelectedAlg(null);
      setSelectedStage(null);
      setActiveNotationSymbol(mv);
      setLastPreviewArrow(mv);
      setSidebarOpen(true);
      const next = applyMove(displayCubies, mv);
      setBaseCubies(next);
      setEditorFacelets(cubeToFacelets(next));
      triggerSingleMoveAnimation(mv, next);
    },
    [displayCubies, triggerSingleMoveAnimation]
  );

  const loadMovesPreview = useCallback(
    (
      previewId: string,
      title: string,
      movesStr: string,
      subtitle: string,
      autoPlay = false,
      recommendedView: CameraViewPreset = 'top-front'
    ) => {
      setIsPlaying(false);
      setLastPreviewArrow(null);
      setActiveNotationSymbol(null);
      const moves = parseAlgorithm(movesStr);
      const setup = invertAlgorithm(moves);
      const prepared = applyMoves(createSolvedCube(), setup);
      const steps: SolveStep[] = moves.map((mv, idx) => ({
        index: idx,
        move: mv,
        stageId: 0,
        stageTitle: title,
        substepTitle: `${subtitle} (${idx + 1}/${moves.length})`,
        algorithmName: title,
        formulaPattern: movesStr,
        explanationTh: `${describeMoveTh(mv)} — ${subtitle}`,
        recommendedView,
      }));

      setBaseCubies(prepared);
      setDisplayCubies(prepared);
      setEditorFacelets(cubeToFacelets(prepared));
      setCurrentStepIdx(-1);
      setActivePreviewId(previewId);
      setSolveResult({
        mode: 'beginner',
        steps,
        totalMoves: steps.length,
        alreadySolved: false,
        durationMs: 0,
      });
      setSidebarOpen(true);
      setCameraPreset(recommendedView);
      viewerRef.current?.setCameraPreset(recommendedView);
      if (autoPlay) {
        setTimeout(() => setIsPlaying(true), 120);
      }
    },
    []
  );

  const handleSelectAlgorithm = useCallback(
    (alg: AlgorithmEntry, autoPlay = false, overrideMoves?: string) => {
      const movesToPlay = overrideMoves ?? alg.moves;
      setSelectedAlg(alg);
      setActiveFormulaMoves(movesToPlay);
      setSelectedStage(null);
      loadMovesPreview(
        alg.id,
        alg.nameTh,
        movesToPlay,
        alg.whenToUseTh,
        autoPlay,
        alg.category === 'beginner' || alg.category === 'f2l' || alg.category === 'pattern'
          ? 'default'
          : 'top-front'
      );
    },
    [loadMovesPreview]
  );

  const handleSelectStage = useCallback(
    (stage: AlgorithmsCatalog['stages'][number], autoPlay = false) => {
      setSelectedStage(stage);
      setSelectedAlg(null);
      setActiveFormulaMoves(null);
      loadMovesPreview(
        `stage-${stage.id}`,
        stage.titleTh,
        stage.demoMoves ?? "R U R' U'",
        stage.goalTh,
        autoPlay,
        stage.id <= 2 ? 'bottom-front' : stage.id >= 4 ? 'top-front' : 'default'
      );
    },
    [loadMovesPreview]
  );

  const handleEditorChange = useCallback((next: Array<ColorKey | null>) => {
    setEditorFacelets(next);
    if (next.every((c) => c !== null)) {
      try {
        setDisplayCubies(faceletsToCube(next as ColorKey[]));
      } catch {
        // Ignore partial invalid display
      }
    }
  }, []);

  const handleCopyShareLink = useCallback(async () => {
    const encoded = encodeFaceletsToShareParam(cubeToFacelets(baseCubies));
    const url = `${window.location.origin}${window.location.pathname}?cube=${encoded}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      window.history.replaceState(null, '', `?cube=${encoded}`);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  }, [baseCubies]);

  const resetCubeAll = useCallback(() => {
    const solved = createSolvedCube();
    setIsPlaying(false);
    setBaseCubies(solved);
    setDisplayCubies(solved);
    setEditorFacelets(cubeToFacelets(solved));
    setSolveResult(null);
    setCurrentStepIdx(-1);
    setActivePreviewId(null);
    setSelectedAlg(null);
    setSelectedStage(null);
    setActiveNotationSymbol(null);
    setLastPreviewArrow(null);
  }, []);

  const totalSteps = solveResult?.steps.length ?? 0;
  const upcomingStep =
    solveResult && currentStepIdx + 1 < totalSteps
      ? solveResult.steps[currentStepIdx + 1]
      : null;
  const activeNotationMeta = useMemo(
    () => catalog.notations.find((n) => n.symbol === activeNotationSymbol) ?? null,
    [activeNotationSymbol, catalog.notations]
  );
  const animDurationMs = Math.max(140, Math.round(380 / speedMultiplier));

  const menuItems: Array<{
    key: SidebarMenu;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { key: 'library', label: 'คลังสูตร 3D', icon: BookOpen },
    { key: 'tutor', label: 'สอนแก้ 3D', icon: Boxes },
    { key: 'input', label: 'ใส่สีทีละหน้า', icon: Palette },
    { key: 'timer', label: 'จับเวลา', icon: Timer },
  ];

  const handleMenuClick = (key: SidebarMenu) => {
    if (activeMenu === key && sidebarOpen) {
      // Keep sidebar open if toggling? Better: always ensure open when switching
      setSidebarOpen(true);
    } else {
      setActiveMenu(key);
      setSidebarOpen(true);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen bg-slate-950 text-slate-100 flex flex-col lg:overflow-hidden">
      {/* VS Code Slim Title Bar */}
      <header className="h-11 shrink-0 border-b border-slate-800/90 bg-slate-950 px-3 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            className="hidden lg:inline-flex p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition cursor-pointer"
            title={sidebarOpen ? 'ซ่อนแถบซ้าย' : 'แสดงแถบซ้าย'}
          >
            {sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-400 via-blue-500 to-emerald-400 p-0.5 shrink-0">
            <div className="w-full h-full bg-slate-950 rounded-[6px] flex items-center justify-center">
              <Boxes className="w-4 h-4 text-cyan-400" />
            </div>
          </div>
          <h1 className="text-xs sm:text-sm font-bold tracking-tight text-white truncate">
            Rubik&apos;s 3D Tutor &amp; Solver
          </h1>
          <span className="hidden md:inline-block text-[11px] text-slate-500 truncate">
            — VS Code Split View &amp; YouTube Fullscreen 3D
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleQuickScrambleAndSolve}
            className="px-2.5 py-1 rounded-lg bg-cyan-600/90 hover:bg-cyan-500 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span className="hidden sm:inline">สุ่ม &amp; สอนแก้</span>
            <span className="sm:hidden">สุ่มแก้</span>
          </button>
          <button
            type="button"
            onClick={resetCubeAll}
            className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white transition cursor-pointer"
            title="รีเซ็ตลูกบาศก์เต็ม 6 หน้า"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIs3DFullscreen(true)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-[11px] font-semibold inline-flex items-center gap-1 transition cursor-pointer"
            title="ขยาย 3D เต็มจอเหมือน YouTube (กด F)"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">3D เต็มจอ</span>
          </button>
          <span className="hidden xl:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-900 border border-slate-800 text-[10px] text-slate-400">
            <GitBranch className="w-3 h-3" />
            GitHub + Cloudflare
          </span>
        </div>
      </header>

      {/* Mobile Menu Strip */}
      <nav className="lg:hidden grid grid-cols-4 gap-1 border-b border-slate-800 bg-slate-900/90 p-1.5">
        {menuItems.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveMenu(key)}
            className={`py-1.5 px-1 rounded-lg flex flex-col items-center gap-0.5 text-[10px] font-semibold ${
              activeMenu === key
                ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                : 'text-slate-400'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span className="truncate max-w-full">{label}</span>
          </button>
        ))}
      </nav>

      {/* VS Code Main Body */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
        {/* 1. Far-Left VS Code Activity Bar (Desktop) */}
        <aside className="hidden lg:flex w-14 shrink-0 border-r border-slate-800/90 bg-slate-950 flex-col items-center justify-between py-2">
          <div className="flex flex-col items-center gap-1 w-full">
            {menuItems.map(({ key, label, icon: Icon }) => {
              const active = activeMenu === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleMenuClick(key)}
                  title={label}
                  className={`relative w-full py-3 flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                    active
                      ? 'text-cyan-300 bg-slate-900/80'
                      : 'text-slate-500 hover:text-slate-200 hover:bg-slate-900/40'
                  }`}
                >
                  {active && (
                    <span className="absolute left-0 top-1.5 bottom-1.5 w-0.5 bg-cyan-400 rounded-r" />
                  )}
                  <Icon className="w-5 h-5" />
                  <span className="text-[9px] font-medium leading-none">{label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setIs3DFullscreen((v) => !v)}
            title="ขยาย 3D เต็มจอเหมือน YouTube (F)"
            className="w-full py-3 flex flex-col items-center gap-1 text-slate-400 hover:text-cyan-300 transition cursor-pointer"
          >
            <Maximize2 className="w-5 h-5" />
            <span className="text-[9px]">เต็มจอ</span>
          </button>
        </aside>

        {/* 2. Left Primary Sidebar: 3D Cube Viewport + Details & Active Menu */}
        {(sidebarOpen || is3DFullscreen) && (
          <aside
            className={
              sidebarOpen
                ? 'w-full lg:w-[370px] xl:w-[410px] shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/90 bg-slate-950/90 flex flex-col lg:min-h-0'
                : 'contents'
            }
          >
            {/* 3D Cube Container — Expands seamlessly into YouTube Fullscreen when is3DFullscreen=true! */}
            <div
              className={
                is3DFullscreen
                  ? 'fixed inset-0 z-50 bg-slate-950 flex flex-col'
                  : 'relative shrink-0 h-[290px] sm:h-[320px] lg:h-[300px] xl:h-[325px] border-b border-slate-800/90 bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.13),_rgba(2,6,23,0.98)_70%)] overflow-hidden'
              }
            >
              {/* Fullscreen Top Header */}
              {is3DFullscreen && (
                <div className="shrink-0 h-12 px-4 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md flex items-center justify-between gap-3 z-10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Boxes className="w-5 h-5 text-cyan-400 shrink-0" />
                    <span className="text-sm font-bold text-white truncate">
                      {selectedAlg?.nameTh ??
                        selectedStage?.titleTh ??
                        solveResult?.steps[Math.max(0, currentStepIdx + 1)]?.stageTitle ??
                        'มุมมอง 3D เต็มจอ (YouTube Player Mode)'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="hidden sm:flex items-center gap-1 rounded-lg bg-slate-900 border border-slate-800 p-0.5">
                      {[0.5, 1, 1.5, 2].map((spd) => (
                        <button
                          key={spd}
                          type="button"
                          onClick={() => setSpeedMultiplier(spd)}
                          className={`px-2 py-0.5 rounded text-[11px] font-mono cursor-pointer ${
                            speedMultiplier === spd
                              ? 'bg-cyan-500/25 text-cyan-300'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {spd}x
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIs3DFullscreen(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Minimize2 className="w-4 h-4" />
                      ย่อกลับ (Esc)
                    </button>
                  </div>
                </div>
              )}

              {/* The single live Three.js Canvas */}
              <div
                className={
                  is3DFullscreen
                    ? 'relative flex-1 min-h-0 bg-[radial-gradient(ellipse_at_center,_rgba(34,211,238,0.14),_rgba(2,6,23,1)_70%)]'
                    : 'relative h-full w-full'
                }
              >
                <Cube3DViewer
                  ref={viewerRef}
                  cubies={displayCubies}
                  transitionEvent={transitionEvent}
                  previewArrowMove={upcomingStep?.move ?? lastPreviewArrow}
                  highlightCubieIds={upcomingStep?.highlightCubieIds}
                  animationDurationMs={animDurationMs}
                  cameraPreset={cameraPreset}
                />

                {/* Top HUD inside 3D stage */}
                <div className="absolute top-2.5 left-2.5 right-2.5 flex items-start justify-between pointer-events-none gap-2">
                  <div className="pointer-events-auto rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-800 px-2.5 py-1.5 shadow">
                    {upcomingStep ? (
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/50 font-mono text-sm font-bold text-amber-300">
                          {upcomingStep.move}
                        </span>
                        <div className="text-[11px] text-slate-200 leading-tight">
                          {describeMoveTh(upcomingStep.move)}
                        </div>
                      </div>
                    ) : lastPreviewArrow ? (
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/50 font-mono text-sm font-bold text-amber-300">
                          {lastPreviewArrow}
                        </span>
                        <div className="text-[11px] text-slate-200">
                          {describeMoveTh(lastPreviewArrow)}
                        </div>
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-cyan-400" />
                        ลากเพื่อหมุน 360° • ซูมได้
                      </div>
                    )}
                  </div>
                </div>

                {/* Bottom Overlay Bar (Normal sidebar view: Camera presets + YouTube Fullscreen icon) */}
                {!is3DFullscreen && (
                  <div className="absolute bottom-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5 pointer-events-none">
                    <div className="pointer-events-auto flex items-center gap-0.5 rounded-lg bg-slate-950/85 backdrop-blur-md border border-slate-800 p-0.5">
                      {(
                        [
                          ['default', 'หลัก'],
                          ['bottom-front', 'ล่าง (ขาว)'],
                          ['top-front', 'บน (เหลือง)'],
                        ] as Array<[CameraViewPreset, string]>
                      ).map(([preset, label]) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setCameraPreset(preset);
                            viewerRef.current?.setCameraPreset(preset);
                          }}
                          className={`px-2 py-1 rounded-md text-[10px] font-medium transition cursor-pointer ${
                            cameraPreset === preset
                              ? 'bg-cyan-500/25 text-cyan-200'
                              : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setIs3DFullscreen(true)}
                      title="ขยาย 3D เต็มจอเหมือน YouTube (F)"
                      className="pointer-events-auto p-1.5 rounded-lg bg-slate-950/90 hover:bg-cyan-600 border border-slate-700 text-slate-200 hover:text-white shadow transition cursor-pointer"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* YouTube-Style Fullscreen Bottom Player Bar */}
              {is3DFullscreen && (
                <div className="shrink-0 border-t border-slate-800/90 bg-slate-950/95 px-4 py-3 flex flex-col gap-2.5 z-10">
                  {/* Clickable Progress Bar like YouTube Timeline */}
                  {totalSteps > 0 && (
                    <div className="flex items-center gap-1.5 w-full">
                      {solveResult!.steps.map((s, idx) => {
                        const done = idx <= currentStepIdx;
                        const isNext = idx === currentStepIdx + 1;
                        return (
                          <button
                            key={s.index}
                            type="button"
                            onClick={() => handleJumpToStep(idx)}
                            title={`${idx + 1}. ${s.move} — ${s.substepTitle}`}
                            className={`h-2 flex-1 rounded-full transition cursor-pointer ${
                              isNext
                                ? 'bg-amber-400 scale-y-125'
                                : done
                                  ? 'bg-cyan-400'
                                  : 'bg-slate-800 hover:bg-slate-600'
                            }`}
                          />
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {/* Left YouTube Transport Buttons */}
                    <div className="flex items-center gap-2">
                      {totalSteps > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleJumpToStep(-1)}
                            className="p-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 cursor-pointer"
                            title="เริ่มใหม่"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            disabled={currentStepIdx < 0}
                            onClick={handleStepPrev}
                            className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            ย้อนกลับ
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsPlaying((p) => !p)}
                            className={`px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                              isPlaying
                                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                                : 'bg-cyan-600 hover:bg-cyan-500 text-white'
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
                                เล่น
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={currentStepIdx >= totalSteps - 1}
                            onClick={handleStepNext}
                            className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            ถัดไป
                            <ChevronRight className="w-4 h-4" />
                          </button>
                          <span className="font-mono text-xs text-slate-400 ml-1">
                            {Math.max(0, currentStepIdx + 1)} / {totalSteps}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Center Explanation */}
                    {upcomingStep && (
                      <div className="flex items-center gap-2 text-xs text-slate-200 max-w-xl truncate">
                        <span className="px-2 py-0.5 rounded bg-cyan-500/20 border border-cyan-400/50 font-mono font-bold text-amber-300">
                          {upcomingStep.move}
                        </span>
                        <span className="truncate">{upcomingStep.explanationTh}</span>
                      </div>
                    )}

                    {/* Right Camera & Minimize */}
                    <div className="flex items-center gap-1.5">
                      {(
                        [
                          ['default', 'หลัก'],
                          ['bottom-front', 'ล่าง'],
                          ['top-front', 'บน'],
                        ] as Array<[CameraViewPreset, string]>
                      ).map(([preset, label]) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setCameraPreset(preset);
                            viewerRef.current?.setCameraPreset(preset);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                            cameraPreset === preset
                              ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                              : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setIs3DFullscreen(false)}
                        className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
                        title="ย่อกลับ (Esc)"
                      >
                        <Minimize2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom half of Left Sidebar: Details & Active Menu */}
            {sidebarOpen && (
              <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
                {/* Library Mode Details Panel */}
                {activeMenu === 'library' && (
                  <div className="flex flex-col gap-3">
                    {selectedAlg ? (
                      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col gap-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300">
                                {selectedAlg.category}
                              </span>
                              {selectedAlg.shapeGroup && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                                  {selectedAlg.shapeGroup}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-bold text-white mt-1">
                              {selectedAlg.nameTh}
                            </h3>
                            <div className="text-[11px] text-slate-400">{selectedAlg.name}</div>
                          </div>
                          <button
                            type="button"
                            onClick={() => toggleFavorite(selectedAlg.id)}
                            className={`p-1.5 rounded-lg border cursor-pointer ${
                              favorites.includes(selectedAlg.id)
                                ? 'bg-yellow-500/15 border-yellow-500/40 text-yellow-400'
                                : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-yellow-400'
                            }`}
                          >
                            <Star
                              className={`w-4 h-4 ${
                                favorites.includes(selectedAlg.id) ? 'fill-current' : ''
                              }`}
                            />
                          </button>
                        </div>

                        {/* Formula Variant Selector (Primary + Verified Alternatives) */}
                        <div className="flex flex-col gap-1.5">
                          <div className="text-[10px] font-semibold text-slate-400">
                            {selectedAlg.alternatives?.length
                              ? `สูตรที่ใช้ได้ (${1 + selectedAlg.alternatives.length} แบบ — คลิกสลับดู 3D ได้):`
                              : 'สูตรสำหรับรูปแบบนี้:'}
                          </div>
                          {[
                            {
                              label: 'สูตรหลัก (แนะนำ)',
                              moves: selectedAlg.moves,
                              noteTh: undefined,
                            },
                            ...(selectedAlg.alternatives ?? []),
                          ].map((variant, vIdx) => {
                            const isActiveVar =
                              (activeFormulaMoves ?? selectedAlg.moves) === variant.moves;
                            return (
                              <button
                                key={`${selectedAlg.id}-var-${vIdx}`}
                                type="button"
                                onClick={() =>
                                  handleSelectAlgorithm(selectedAlg, true, variant.moves)
                                }
                                className={`w-full text-left rounded-lg border px-2.5 py-2 transition cursor-pointer ${
                                  isActiveVar
                                    ? 'bg-cyan-950/50 border-cyan-400 ring-1 ring-cyan-400/30'
                                    : 'bg-slate-950/80 border-slate-800 hover:border-cyan-500/50'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[10px] font-semibold text-cyan-300">
                                    {variant.label}
                                  </span>
                                  <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                                    <Play className="w-2.5 h-2.5 fill-current text-cyan-400" />
                                    ดู 3D
                                  </span>
                                </div>
                                <div className="font-mono text-xs font-bold text-amber-300 mt-0.5 break-words">
                                  {variant.moves}
                                </div>
                                {variant.noteTh && (
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {variant.noteTh}
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <p className="text-xs text-slate-300 leading-relaxed">
                          <strong className="text-white">ใช้เมื่อ:</strong> {selectedAlg.whenToUseTh}
                        </p>
                        {selectedAlg.tipsTh && (
                          <p className="text-[11px] text-cyan-300 flex items-start gap-1.5 bg-cyan-950/30 border border-cyan-500/20 rounded-lg p-2">
                            <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{selectedAlg.tipsTh}</span>
                          </p>
                        )}
                      </div>
                    ) : selectedStage ? (
                      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col gap-2">
                        <div className="text-xs font-bold text-cyan-300">{selectedStage.titleTh}</div>
                        <p className="text-xs text-slate-300 leading-relaxed">{selectedStage.goalTh}</p>
                        <div className="rounded-lg bg-slate-950 border border-slate-800 px-2.5 py-1.5 font-mono text-xs text-amber-300">
                          {selectedStage.keyFormula}
                        </div>
                      </div>
                    ) : activeNotationMeta ? (
                      <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-3 flex flex-col gap-2">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-1 rounded-lg bg-slate-950 border border-slate-800 font-mono text-base font-bold text-amber-300">
                            {activeNotationMeta.symbol}
                          </span>
                          <div>
                            <div className="text-xs font-bold text-white">
                              {activeNotationMeta.titleTh}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {activeNotationMeta.faceTh}
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-slate-300">{activeNotationMeta.directionTh}</p>
                      </div>
                    ) : (
                      <div className="rounded-xl bg-slate-900/70 border border-dashed border-slate-800 p-3.5 text-xs text-slate-400 leading-relaxed">
                        <div className="font-semibold text-slate-200 mb-1">
                          วิธีใช้งานตารางสูตร 3D
                        </div>
                        คลิกการ์ดสูตรหรือรหัสหมุนทางด้านขวา เพื่อตั้งโจทย์บนลูกบาศก์ 3D ด้านบนพร้อมคำอธิบายละเอียดตรงนี้ หรือกดปุ่ม{' '}
                        <strong className="text-cyan-300">3D เต็มจอ</strong> เพื่อดูแบบเต็มหน้าจอเหมือน YouTube!
                      </div>
                    )}

                    {/* Step Playback Controls inside Left Sidebar */}
                    {solveResult && totalSteps > 0 && (
                      <StepControllerPanel
                        solveResult={solveResult}
                        currentStepIdx={currentStepIdx}
                        isPlaying={isPlaying}
                        speedMultiplier={speedMultiplier}
                        isOptimalLoading={isOptimalLoading}
                        onPrev={handleStepPrev}
                        onNext={handleStepNext}
                        onTogglePlay={() => setIsPlaying((p) => !p)}
                        onJumpToStep={handleJumpToStep}
                        onChangeSpeed={setSpeedMultiplier}
                        onSolveCurrent={(mode) => solveCubeWithMode(baseCubies, mode)}
                        onQuickScrambleAndSolve={handleQuickScrambleAndSolve}
                        onCopyShareLink={handleCopyShareLink}
                        copiedShare={copiedShare}
                      />
                    )}

                    {/* Quick interactive move pad */}
                    <div className="rounded-xl bg-slate-900/60 border border-slate-800 p-2.5">
                      <div className="text-[10px] text-slate-400 mb-1.5 font-semibold">
                        ปุ่มทดสอบหมุนด่วน:
                      </div>
                      <div className="grid grid-cols-6 gap-1">
                        {['R', "R'", 'U', "U'", 'F', "F'", 'L', "L'", 'D', "D'", 'M', "M'"].map(
                          (mv) => (
                            <button
                              key={mv}
                              type="button"
                              onClick={() => handleTestNotationMove(mv)}
                              onMouseEnter={(e) =>
                                showQuickPadTooltip(e.currentTarget, {
                                  move: mv,
                                  hint: 'คลิกเพื่อทดสอบหมุนบน 3D',
                                })
                              }
                              onMouseLeave={hideQuickPadTooltip}
                              aria-label={`หมุนทดสอบ ${mv}`}
                              className="py-1.5 rounded-lg bg-slate-950 hover:bg-cyan-600 border border-slate-800 font-mono text-xs font-bold text-amber-300 hover:text-white transition cursor-pointer"
                            >
                              {mv}
                            </button>
                          )
                        )}
                      </div>
                      <MoveHoverTooltip3D state={quickPadHover} />
                    </div>
                  </div>
                )}

                {/* Tutor Mode */}
                {activeMenu === 'tutor' && (
                  <StepControllerPanel
                    solveResult={solveResult}
                    currentStepIdx={currentStepIdx}
                    isPlaying={isPlaying}
                    speedMultiplier={speedMultiplier}
                    isOptimalLoading={isOptimalLoading}
                    onPrev={handleStepPrev}
                    onNext={handleStepNext}
                    onTogglePlay={() => setIsPlaying((p) => !p)}
                    onJumpToStep={handleJumpToStep}
                    onChangeSpeed={setSpeedMultiplier}
                    onSolveCurrent={(mode) => solveCubeWithMode(baseCubies, mode)}
                    onQuickScrambleAndSolve={handleQuickScrambleAndSolve}
                    onCopyShareLink={handleCopyShareLink}
                    copiedShare={copiedShare}
                  />
                )}

                {/* Face-by-face Color Input Mode */}
                {activeMenu === 'input' && (
                  <ColorInputPanel
                    facelets={editorFacelets}
                    onChangeFacelets={handleEditorChange}
                    onApplyAndSolve={(validFacelets, mode) =>
                      solveCubeWithMode(faceletsToCube(validFacelets), mode)
                    }
                    onRandomScramble={() => {
                      const scrambled = applyMoves(
                        createSolvedCube(),
                        generateRandomScramble(20)
                      );
                      const f = cubeToFacelets(scrambled);
                      setEditorFacelets(f);
                      setBaseCubies(scrambled);
                      setDisplayCubies(scrambled);
                      setSolveResult(null);
                      setCurrentStepIdx(-1);
                    }}
                    onResetSolved={resetCubeAll}
                  />
                )}

                {/* Speedcube Timer Mode */}
                {activeMenu === 'timer' && (
                  <SpeedcubeTimerPanel
                    onApplyScrambleTo3D={(moves) => {
                      const scrambled = applyMoves(createSolvedCube(), moves);
                      setIsPlaying(false);
                      setBaseCubies(scrambled);
                      setDisplayCubies(scrambled);
                      setEditorFacelets(cubeToFacelets(scrambled));
                      setSolveResult(null);
                      setCurrentStepIdx(-1);
                    }}
                  />
                )}
              </div>
            )}
          </aside>
        )}

        {/* 3. Center Main Explorer Area: Fullscreen-width Formula & 3D Card Grid */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          <AlgorithmGridWorkspace
            catalog={catalog}
            catalogSource={catalogSource}
            activePreviewId={activePreviewId}
            activeNotationSymbol={activeNotationSymbol}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onSelectAlgorithm={handleSelectAlgorithm}
            onSelectStage={handleSelectStage}
            onSelectNotation={handleTestNotationMove}
          />
        </main>
      </div>
    </div>
  );
}

export default App;
