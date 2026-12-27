import * as THREE from 'three';
import {
  applyMove,
  applyMoves,
  COLOR_META,
  createSolvedCube,
  invertAlgorithm,
  parseAlgorithm,
  parseMoveSpec,
} from './cube';
import type { ColorKey, Cubie, FaceKey } from './types';

const SPACING = 1.04;
const CUBIE_SIZE = 0.96;
const STICKER_SIZE = 0.82;
const STICKER_OFFSET = CUBIE_SIZE / 2 + 0.008;
const RENDER_PX = 280;

const FACE_TRANSFORMS: Record<
  FaceKey,
  { pos: [number, number, number]; rot: [number, number, number] }
> = {
  U: { pos: [0, STICKER_OFFSET, 0], rot: [-Math.PI / 2, 0, 0] },
  D: { pos: [0, -STICKER_OFFSET, 0], rot: [Math.PI / 2, 0, 0] },
  R: { pos: [STICKER_OFFSET, 0, 0], rot: [0, Math.PI / 2, 0] },
  L: { pos: [-STICKER_OFFSET, 0, 0], rot: [0, -Math.PI / 2, 0] },
  F: { pos: [0, 0, STICKER_OFFSET], rot: [0, 0, 0] },
  B: { pos: [0, 0, -STICKER_OFFSET], rot: [0, Math.PI, 0] },
};

function createRoundedBoxGeometry(size: number, radius = 0.075): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const s = size - radius * 2;
  const half = s / 2;
  shape.moveTo(-half, -half);
  shape.lineTo(half, -half);
  shape.lineTo(half, half);
  shape.lineTo(-half, half);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: s,
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: radius,
    bevelThickness: radius,
    curveSegments: 3,
  });
  geo.center();
  return geo;
}

function createRoundedStickerGeometry(size: number, radius = 0.1): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  const half = size / 2;
  shape.moveTo(-half + radius, -half);
  shape.lineTo(half - radius, -half);
  shape.quadraticCurveTo(half, -half, half, -half + radius);
  shape.lineTo(half, half - radius);
  shape.quadraticCurveTo(half, half, half - radius, half);
  shape.lineTo(-half + radius, half);
  shape.quadraticCurveTo(-half, half, -half, half - radius);
  shape.lineTo(-half, -half + radius);
  shape.quadraticCurveTo(-half, -half, -half + radius, -half);
  return new THREE.ShapeGeometry(shape, 5);
}

export interface MiniCubeTask {
  canvas: HTMLCanvasElement;
  moves: string[];
  mode: 'notation' | 'sequence';
  cameraView: 'default' | 'bottom-front';
  startTime: number;
}

class SharedMiniCubePool {
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private cubeRoot: THREE.Group | null = null;
  private cubieMeshes: THREE.Group[] = [];
  private tasks = new Set<MiniCubeTask>();
  private rafId: number | null = null;
  private lastTick = 0;

  private ensureInit() {
    if (this.renderer) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setSize(RENDER_PX, RENDER_PX, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(6, 10, 8);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
    fillLight.position.set(-7, -6, -6);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.55);
    rimLight.position.set(7, -3, -7);
    scene.add(rimLight);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 50);
    camera.position.set(4.5, 3.7, 5.0);
    camera.lookAt(0, 0, 0);
    this.camera = camera;

    const cubeRoot = new THREE.Group();
    scene.add(cubeRoot);
    this.cubeRoot = cubeRoot;

    const bodyGeo = createRoundedBoxGeometry(CUBIE_SIZE, 0.075);
    const stickerGeo = createRoundedStickerGeometry(STICKER_SIZE, 0.09);

    const solved = createSolvedCube();
    for (let i = 0; i < solved.length; i++) {
      const grp = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.42,
        metalness: 0.15,
      });
      const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
      grp.add(bodyMesh);
      grp.userData.bodyMat = bodyMat;

      const stickerMeshes = {} as Record<FaceKey, THREE.Mesh>;
      (['U', 'D', 'R', 'L', 'F', 'B'] as FaceKey[]).forEach((face) => {
        const t = FACE_TRANSFORMS[face];
        const sMat = new THREE.MeshStandardMaterial({
          color: 0xffffff,
          roughness: 0.25,
          metalness: 0.05,
          side: THREE.DoubleSide,
        });
        const sMesh = new THREE.Mesh(stickerGeo, sMat);
        sMesh.position.set(...t.pos);
        sMesh.rotation.set(...t.rot);
        sMesh.visible = false;
        grp.add(sMesh);
        stickerMeshes[face] = sMesh;
      });
      grp.userData.stickerMeshes = stickerMeshes;
      cubeRoot.add(grp);
      this.cubieMeshes.push(grp);
    }
  }

  register(task: MiniCubeTask) {
    this.ensureInit();
    this.tasks.add(task);
    this.renderSingleTask(task, performance.now());
    if (this.rafId === null) {
      this.lastTick = performance.now();
      this.rafId = requestAnimationFrame(this.loop);
    }
  }

  unregister(task: MiniCubeTask) {
    this.tasks.delete(task);
    if (this.tasks.size === 0 && this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (now: number) => {
    if (this.tasks.size === 0) {
      this.rafId = null;
      return;
    }
    this.rafId = requestAnimationFrame(this.loop);
    // Cap thumbnail animation to ~30 fps for silky visuals with low GPU overhead
    if (now - this.lastTick < 32) return;
    this.lastTick = now;

    for (const task of this.tasks) {
      this.renderSingleTask(task, now);
    }
  };

  private renderSingleTask(task: MiniCubeTask, now: number) {
    if (!this.renderer || !this.scene || !this.camera || !this.cubeRoot) return;
    const ctx = task.canvas.getContext('2d');
    if (!ctx) return;

    const moves = task.moves;
    if (moves.length === 0) return;

    let stateCubies: Cubie[];
    let activeMove: string | null = null;
    let moveT = 0;
    let dimOutsideActiveSlice = false;

    if (task.mode === 'notation') {
      const mv = moves[0];
      let spec;
      try {
        spec = parseMoveSpec(mv);
      } catch {
        return;
      }
      dimOutsideActiveSlice = !spec.isWholeCube;
      const moveDur = spec.quarters === 2 ? 960 : 740;
      const prePause = 180;
      const postPause = 580;
      const cycle = prePause + moveDur + postPause;
      const elapsed = (now - task.startTime) % cycle;

      stateCubies = createSolvedCube();
      activeMove = mv;
      if (elapsed < prePause) {
        moveT = 0;
      } else if (elapsed < prePause + moveDur) {
        const raw = (elapsed - prePause) / moveDur;
        moveT = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      } else {
        moveT = 1;
      }
    } else {
      // Formula sequence: start from pre-formula scrambled state, step smoothly through each move
      const prePause = 420;
      const stepDur = 420;
      const endPause = 850;
      const totalMovesDur = moves.length * stepDur;
      const cycle = prePause + totalMovesDur + endPause;
      const elapsed = (now - task.startTime) % cycle;

      let cube = applyMoves(createSolvedCube(), invertAlgorithm(moves));
      if (elapsed >= prePause && elapsed < prePause + totalMovesDur) {
        const rel = elapsed - prePause;
        const stepIdx = Math.min(moves.length - 1, Math.floor(rel / stepDur));
        for (let i = 0; i < stepIdx; i++) {
          cube = applyMove(cube, moves[i]);
        }
        activeMove = moves[stepIdx];
        const raw = (rel - stepIdx * stepDur) / stepDur;
        moveT = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
      } else if (elapsed >= prePause + totalMovesDur) {
        cube = applyMoves(cube, moves);
      }
      stateCubies = cube;
    }

    // Set camera angle (fits all corners cleanly even at 45-degree mid-turn peak)
    if (task.cameraView === 'bottom-front') {
      this.camera.position.set(4.4, -3.2, 5.0);
    } else {
      this.camera.position.set(4.5, 3.7, 5.0);
    }
    this.camera.lookAt(0, 0, 0);

    // Apply logical cubies and optional slice partial rotation
    let activeSpec: ReturnType<typeof parseMoveSpec> | null = null;
    if (activeMove) {
      try {
        activeSpec = parseMoveSpec(activeMove);
      } catch {
        activeSpec = null;
      }
    }

    const pivotQuat = new THREE.Quaternion();
    if (activeSpec && moveT > 0) {
      const axisVec = new THREE.Vector3(
        activeSpec.axis === 'x' ? 1 : 0,
        activeSpec.axis === 'y' ? 1 : 0,
        activeSpec.axis === 'z' ? 1 : 0
      );
      const angle = activeSpec.dir * activeSpec.quarters * (Math.PI / 2) * moveT;
      pivotQuat.setFromAxisAngle(axisVec, angle);
    }

    const posVec = new THREE.Vector3();

    for (let i = 0; i < stateCubies.length; i++) {
      const c = stateCubies[i];
      const grp = this.cubieMeshes[i];
      const inSlice = activeSpec
        ? activeSpec.layerFilter(c.pos[0], c.pos[1], c.pos[2])
        : false;

      posVec.set(c.pos[0] * SPACING, c.pos[1] * SPACING, c.pos[2] * SPACING);
      if (inSlice && moveT > 0) {
        posVec.applyQuaternion(pivotQuat);
        grp.quaternion.copy(pivotQuat);
      } else {
        grp.quaternion.identity();
      }
      grp.position.copy(posVec);

      const dimmed = dimOutsideActiveSlice && !inSlice;
      const stickerMeshes = grp.userData.stickerMeshes as Record<FaceKey, THREE.Mesh>;
      (['U', 'D', 'R', 'L', 'F', 'B'] as FaceKey[]).forEach((face) => {
        const mesh = stickerMeshes[face];
        const colKey: ColorKey | undefined = c.stickers[face];
        if (!colKey) {
          mesh.visible = false;
        } else {
          mesh.visible = true;
          const mat = mesh.material as THREE.MeshStandardMaterial;
          mat.color.set(COLOR_META[colKey].hex);
          if (dimmed) {
            mat.color.multiplyScalar(0.24);
          }
        }
      });
    }

    this.renderer.render(this.scene, this.camera);
    ctx.clearRect(0, 0, task.canvas.width, task.canvas.height);
    ctx.drawImage(this.renderer.domElement, 0, 0, task.canvas.width, task.canvas.height);
  }
}

export const sharedMiniCubePool = new SharedMiniCubePool();

export function parseMovesForMiniCube(movesStr: string): string[] {
  return parseAlgorithm(movesStr);
}
