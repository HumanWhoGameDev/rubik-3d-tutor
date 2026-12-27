import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Boxes,
  Compass,
  GitBranch,
  Palette,
  RotateCcw,
  Shuffle,
  Timer,
} from 'lucide-react';
import bundledCatalog from '../data/algorithms.json';
import {
  AlgorithmLibraryPanel,
} from './components/AlgorithmLibraryPanel';
import { ColorInputPanel } from './components/ColorInputPanel';
import {
  type CameraViewPreset,
  Cube3DViewer,
  type Cube3DViewerHandle,
} from './components/Cube3DViewer';
import { SpeedcubeTimerPanel } from './components/SpeedcubeTimerPanel';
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

type MainTab = 'tutor' | 'input' | 'library' | 'timer';

export function App() {
  const viewerRef = useRef<Cube3DViewerHandle | null>(null);
  const optimalWorkerRef = useRef<Worker | null>(null);

  const [activeTab, setActiveTab] = useState<MainTab>('tutor');
  const [catalog, setCatalog] = useState<AlgorithmsCatalog>(
    bundledCatalog as AlgorithmsCatalog
  );
  const [catalogSource, setCatalogSource] = useState<'github' | 'bundled'>('bundled');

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

  // Base scrambled cube (stepIdx === -1) and current displayed cube
  const [baseCubies, setBaseCubies] = useState<Cubie[]>(initialStartCube);
  const [displayCubies, setDisplayCubies] = useState<Cubie[]>(initialStartCube);
  const [editorFacelets, setEditorFacelets] = useState<Array<ColorKey | null>>(() =>
    cubeToFacelets(initialStartCube)
  );

  // Solver playback state
  const [solveResult, setSolveResult] = useState<SolveResult | null>(() => {
    const validOnStart = initialStartCube;
    const isInitialScrambled =
      cubeToFacelets(validOnStart).join('') !==
      cubeToFacelets(createSolvedCube()).join('');
    return isInitialScrambled ? solveBeginnerLayerByLayer(validOnStart) : null;
  });
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [isOptimalLoading, setIsOptimalLoading] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [activePreviewId, setActivePreviewId] = useState<string | null>(null);
  const [activePreviewTitle, setActivePreviewTitle] = useState<string | null>(null);
  const [lastPreviewArrow, setLastPreviewArrow] = useState<string | null>(null);

  // Smooth single-move transition event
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
        // Silently keep bundled catalog in offline/dev mode
      });
    return () => {
      active = false;
    };
  }, []);

  // Cleanup Web Worker on unmount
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
      setActivePreviewTitle(null);
      setLastPreviewArrow(null);
      setBaseCubies(targetCubies);
      setDisplayCubies(targetCubies);
      setEditorFacelets(cubeToFacelets(targetCubies));
      setCurrentStepIdx(-1);

      if (mode === 'beginner') {
        const res = solveBeginnerLayerByLayer(targetCubies);
        setSolveResult(res);
        setActiveTab('tutor');
        return;
      }

      // Optimal Two-Phase via Web Worker so UI stays 60fps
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
          setActiveTab('tutor');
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
      const movesToApply = solveResult.steps
        .slice(0, clamped + 1)
        .map((s) => s.move);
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

  // Keyboard shortcuts (Left/Right arrows when not in Timer or Input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if (activeTab === 'timer') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleStepNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleStepPrev();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleStepNext, handleStepPrev]);

  const handleTestNotationMove = useCallback(
    (mv: string) => {
      setIsPlaying(false);
      setSolveResult(null);
      setCurrentStepIdx(-1);
      setActivePreviewId(null);
      setActivePreviewTitle(null);
      setLastPreviewArrow(mv);
      const next = applyMove(displayCubies, mv);
      setBaseCubies(next);
      setEditorFacelets(cubeToFacelets(next));
      triggerSingleMoveAnimation(mv, next);
    },
    [displayCubies, triggerSingleMoveAnimation]
  );

  const loadMovesPreviewInLibrary = useCallback(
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
      setActivePreviewTitle(title);
      setSolveResult({
        mode: 'beginner',
        steps,
        totalMoves: steps.length,
        alreadySolved: false,
        durationMs: 0,
      });
      setCameraPreset(recommendedView);
      viewerRef.current?.setCameraPreset(recommendedView);
      if (autoPlay) {
        setTimeout(() => setIsPlaying(true), 120);
      }
    },
    []
  );

  const handlePreviewAlgorithmInPlace = useCallback(
    (alg: AlgorithmEntry, autoPlay = false) => {
      loadMovesPreviewInLibrary(
        alg.id,
        alg.nameTh,
        alg.moves,
        alg.whenToUseTh,
        autoPlay,
        alg.category === 'beginner' || alg.category === 'f2l' ? 'default' : 'top-front'
      );
    },
    [loadMovesPreviewInLibrary]
  );

  const handlePreviewStageInPlace = useCallback(
    (stage: AlgorithmsCatalog['stages'][number], autoPlay = false) => {
      loadMovesPreviewInLibrary(
        `stage-${stage.id}`,
        stage.titleTh,
        stage.demoMoves ?? "R U R' U'",
        stage.goalTh,
        autoPlay,
        stage.id <= 2 ? 'bottom-front' : stage.id >= 4 ? 'top-front' : 'default'
      );
    },
    [loadMovesPreviewInLibrary]
  );

  const handlePreviewTriggerMoves = useCallback(
    (trigId: string, title: string, moves: string, autoPlay = true) => {
      loadMovesPreviewInLibrary(
        trigId,
        title,
        moves,
        `ทริกเกอร์ยอดนิยม: ${moves}`,
        autoPlay,
        'default'
      );
    },
    [loadMovesPreviewInLibrary]
  );

  const handleEditorChange = useCallback((next: Array<ColorKey | null>) => {
    setEditorFacelets(next);
    // Live update 3D cube whenever all 54 slots are filled
    if (next.every((c) => c !== null)) {
      try {
        const rebuilt = faceletsToCube(next as ColorKey[]);
        setDisplayCubies(rebuilt);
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

  const upcomingStep =
    solveResult && currentStepIdx + 1 < solveResult.steps.length
      ? solveResult.steps[currentStepIdx + 1]
      : null;

  const animDurationMs = Math.max(140, Math.round(380 / speedMultiplier));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-emerald-400 p-0.5 shadow-lg shadow-cyan-500/20">
              <div className="w-full h-full bg-slate-950 rounded-[10px] flex items-center justify-center">
                <Boxes className="w-5 h-5 text-cyan-400" />
              </div>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                Rubik&apos;s 3D Tutor &amp; Solver
              </h1>
              <p className="text-[11px] text-slate-400">
                สอนแก้รูบิก 3x3 ทีละชั้นแบบ 3D • ใส่สีทีละหน้า • คลังสูตรครบ • ตัวจับเวลา
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Cloudflare Frontend
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300">
              <GitBranch className="w-3 h-3 text-slate-300" />
              GitHub Backend
            </span>
          </div>
        </div>
      </header>

      {/* Main Workspace Grid */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left/Center: 3D Interactive Stage */}
        <section className="lg:col-span-7 flex flex-col gap-3">
          <div className="relative rounded-2xl border border-slate-800 bg-[radial-gradient(ellipse_at_top,_rgba(34,211,238,0.12),_rgba(15,23,42,0.95)_65%)] overflow-hidden h-[390px] sm:h-[490px] lg:h-[560px] shadow-2xl">
            <Cube3DViewer
              ref={viewerRef}
              cubies={displayCubies}
              transitionEvent={transitionEvent}
              previewArrowMove={upcomingStep?.move ?? lastPreviewArrow}
              highlightCubieIds={upcomingStep?.highlightCubieIds}
              animationDurationMs={animDurationMs}
              cameraPreset={cameraPreset}
            />

            {/* Top-left HUD: Live upcoming move callout */}
            <div className="absolute top-3 left-3 right-3 flex items-start justify-between pointer-events-none gap-2">
              <div className="pointer-events-auto rounded-xl bg-slate-950/80 backdrop-blur-md border border-slate-800/90 px-3 py-2 shadow-lg">
                {upcomingStep ? (
                  <div className="flex items-center gap-2.5">
                    <span className="px-2.5 py-1 rounded-lg bg-cyan-500/20 border border-cyan-400/50 font-mono text-lg font-bold text-amber-300">
                      {upcomingStep.move}
                    </span>
                    <div>
                      <div className="text-[11px] font-bold text-cyan-300">
                        ท่าถัดไป (ลูกศรสีฟ้าบน 3D)
                      </div>
                      <div className="text-xs text-slate-200">
                        {describeMoveTh(upcomingStep.move)}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-300 flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-cyan-400" />
                    ลากเพื่อหมุนมุมมอง 360° • ซูมด้วยล้อเมาส์
                  </div>
                )}
              </div>

              {/* Quick 3D Action Buttons */}
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleQuickScrambleAndSolve}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-xs text-cyan-300 font-medium inline-flex items-center gap-1.5 shadow cursor-pointer transition"
                  title="สุ่มสลับลูกบาศก์และสร้างขั้นตอนสอนแก้ทันที"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  สุ่ม &amp; สอนแก้
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const solved = createSolvedCube();
                    setIsPlaying(false);
                    setBaseCubies(solved);
                    setDisplayCubies(solved);
                    setEditorFacelets(cubeToFacelets(solved));
                    setSolveResult(null);
                    setCurrentStepIdx(-1);
                    setActivePreviewId(null);
                    setActivePreviewTitle(null);
                    setLastPreviewArrow(null);
                  }}
                  className="p-1.5 rounded-xl bg-slate-950/85 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white shadow cursor-pointer transition"
                  title="รีเซ็ตลูกบาศก์เต็ม 6 หน้า"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Bottom HUD: Camera angle presets + quick move pad */}
            <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <div className="pointer-events-auto flex items-center gap-1 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-800 p-1">
                {(
                  [
                    ['default', 'มุมหลัก'],
                    ['bottom-front', 'มองชั้นล่าง (ขาว)'],
                    ['top-front', 'มองชั้นบน (เหลือง)'],
                  ] as Array<[CameraViewPreset, string]>
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCameraPreset(preset);
                      viewerRef.current?.setCameraPreset(preset);
                    }}
                    className={`px-2 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      cameraPreset === preset
                        ? 'bg-cyan-500/20 text-cyan-300'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="pointer-events-auto hidden sm:flex items-center gap-1 rounded-xl bg-slate-950/85 backdrop-blur-md border border-slate-800 p-1">
                {['R', "R'", 'U', "U'", 'F', "F'"].map((mv) => (
                  <button
                    key={mv}
                    type="button"
                    onClick={() => handleTestNotationMove(mv)}
                    className="w-7 h-7 rounded-lg bg-slate-900 hover:bg-cyan-600 text-amber-300 hover:text-white font-mono text-xs font-bold transition cursor-pointer"
                    title={`ลองหมุน ${mv}`}
                  >
                    {mv}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Right Panel: Navigation Tabs & Tool Panels */}
        <aside className="lg:col-span-5 flex flex-col gap-3">
          {/* 4 Main Tabs */}
          <div className="grid grid-cols-4 gap-1.5 rounded-2xl bg-slate-900/90 border border-slate-800 p-1.5">
            {(
              [
                ['tutor', 'สอนแก้ 3D', Boxes],
                ['input', 'ใส่สีทีละหน้า', Palette],
                ['library', 'คลังสูตร', BookOpen],
                ['timer', 'จับเวลา', Timer],
              ] as Array<[MainTab, string, React.ComponentType<{ className?: string }>]>
            ).map(([tabKey, label, Icon]) => {
              const active = activeTab === tabKey;
              return (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => setActiveTab(tabKey)}
                  className={`py-2 px-1.5 rounded-xl flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-gradient-to-b from-cyan-500/25 to-blue-600/20 text-cyan-200 border border-cyan-500/40 shadow'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Panel Container */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-3.5 sm:p-4 flex-1">
            {activeTab === 'tutor' && (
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

            {activeTab === 'input' && (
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
                onResetSolved={() => {
                  const solved = createSolvedCube();
                  const f = cubeToFacelets(solved);
                  setEditorFacelets(f);
                  setBaseCubies(solved);
                  setDisplayCubies(solved);
                  setSolveResult(null);
                  setCurrentStepIdx(-1);
                }}
              />
            )}

            {activeTab === 'library' && (
              <AlgorithmLibraryPanel
                catalog={catalog}
                catalogSource={catalogSource}
                activePreviewId={activePreviewId}
                activePreviewTitle={activePreviewTitle}
                activeStepIdx={currentStepIdx}
                activeTotalSteps={solveResult?.steps.length ?? 0}
                isPlaying={isPlaying}
                onTestMove={handleTestNotationMove}
                onPreviewAlgorithmInPlace={handlePreviewAlgorithmInPlace}
                onPreviewStageInPlace={handlePreviewStageInPlace}
                onPreviewTriggerMoves={handlePreviewTriggerMoves}
                onDemoPrev={handleStepPrev}
                onDemoNext={handleStepNext}
                onDemoTogglePlay={() => setIsPlaying((p) => !p)}
                onDemoReset={() => handleJumpToStep(-1)}
                onOpenFullTutor={() => setActiveTab('tutor')}
              />
            )}

            {activeTab === 'timer' && (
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
        </aside>
      </main>
    </div>
  );
}

export default App;
