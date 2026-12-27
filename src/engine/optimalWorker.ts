import { solveOptimalSync } from './optimalSolver';
import type { Cubie, SolveResult } from './types';

interface WorkerRequest {
  id: number;
  cubies: Cubie[];
}

interface WorkerResponse {
  id: number;
  result?: SolveResult;
  error?: string;
}

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const { id, cubies } = ev.data;
  try {
    const result = solveOptimalSync(cubies);
    const res: WorkerResponse = { id, result };
    self.postMessage(res);
  } catch (err) {
    const res: WorkerResponse = {
      id,
      error: err instanceof Error ? err.message : 'Optimal solver failed',
    };
    self.postMessage(res);
  }
};
