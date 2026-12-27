import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { COLOR_META, parseMoveSpec } from '../engine/cube';
import type { ColorKey, Cubie, FaceKey } from '../engine/types';

export type CameraViewPreset = 'default' | 'bottom-front' | 'top-front';

export interface Cube3DViewerHandle {
  setCameraPreset: (preset: CameraViewPreset) => void;
}

interface Cube3DViewerProps {
  cubies: Cubie[];
  /** Incrementing event to smoothly animate a single move transition */
  transitionEvent: { id: number; move: string } | null;
  /** Upcoming move shown as a 3D directional arrow guide on the cube face */
  previewArrowMove?: string | null;
  /** Cubie IDs to highlight (dims non-highlighted pieces slightly when provided) */
  highlightCubieIds?: string[];
  /** Animation duration in ms for a 90-degree turn */
  animationDurationMs?: number;
  /** Visual sticker color overrides or camera preset triggers */
  cameraPreset?: CameraViewPreset;
  /** Optional click handler on cubie stickers in interactive mode */
  className?: string;
}

const SPACING = 1.04;
const CUBIE_SIZE = 0.96;
const STICKER_SIZE = 0.82;
const STICKER_OFFSET = CUBIE_SIZE / 2 + 0.008;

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

const CAMERA_PRESETS: Record<CameraViewPreset, [number, number, number]> = {
  default: [4.6, 3.8, 5.2],
  'bottom-front': [4.3, -3.1, 5.2],
  'top-front': [4.2, 4.7, 4.8],
};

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
  return new THREE.ShapeGeometry(shape, 6);
}

function createRoundedBoxGeometry(size: number, radius = 0.07): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  // Shrink 2D base square by 2*radius so that adding bevelSize=radius yields exact size x size x size bounds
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
    bevelSegments: 4,
    steps: 1,
    bevelSize: radius,
    bevelThickness: radius,
    curveSegments: 4,
  });
  geo.center();
  return geo;
}

function buildDirectionalArrowGroup(moveStr: string): THREE.Group | null {
  let spec;
  try {
    spec = parseMoveSpec(moveStr);
  } catch {
    return null;
  }

  const group = new THREE.Group();
  const isDouble = spec.quarters === 2;
  const color = spec.isWholeCube ? 0x38bdf8 : isDouble ? 0xfbbf24 : 0xffffff;

  const mat = new THREE.MeshBasicMaterial({
    color,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.96,
  });

  const outlineMat = new THREE.MeshBasicMaterial({
    color: 0x020617,
    side: THREE.BackSide,
  });

  // Ring & arrow in local XY plane (positive Z facing out)
  let normal = new THREE.Vector3(0, 0, 1);
  let offsetDist = 1.82;

  if (spec.isWholeCube) {
    offsetDist = 0;
    if (spec.axis === 'x') normal = new THREE.Vector3(1, 0, 0);
    else if (spec.axis === 'y') normal = new THREE.Vector3(0, 1, 0);
    else normal = new THREE.Vector3(0, 0, 1);
  } else {
    if (spec.axis === 'x') {
      normal = new THREE.Vector3(spec.visualFace === 'L' ? -1 : 1, 0, 0);
      if (moveStr.startsWith('M')) offsetDist = 0;
    } else if (spec.axis === 'y') {
      normal = new THREE.Vector3(0, spec.visualFace === 'D' ? -1 : 1, 0);
      if (moveStr.startsWith('E')) offsetDist = 0;
    } else {
      normal = new THREE.Vector3(0, 0, spec.visualFace === 'B' ? -1 : 1);
      if (moveStr.startsWith('S')) offsetDist = 0;
    }
  }

  const radius = offsetDist === 0 ? 2.24 : 1.08;
  const tubeRadius = offsetDist === 0 ? 0.062 : 0.072;
  const arcAngle = isDouble ? Math.PI * 1.42 : Math.PI * 0.92;

  const axisVec = new THREE.Vector3(
    spec.axis === 'x' ? 1 : 0,
    spec.axis === 'y' ? 1 : 0,
    spec.axis === 'z' ? 1 : 0
  );
  const signAlongNormal = Math.sign(normal.dot(axisVec)) * spec.dir;

  const arcGroup = new THREE.Group();
  const startAngle = signAlongNormal > 0 ? Math.PI * 0.12 : Math.PI * 0.88;

  const points: THREE.Vector3[] = [];
  const segs = 32;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = startAngle + signAlongNormal * t * arcAngle;
    points.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0));
  }
  const curve = new THREE.CatmullRomCurve3(points);
  const tubeGeo = new THREE.TubeGeometry(curve, 28, tubeRadius, 10, false);
  const tubeOutlineGeo = new THREE.TubeGeometry(curve, 28, tubeRadius * 1.42, 10, false);
  arcGroup.add(new THREE.Mesh(tubeOutlineGeo, outlineMat));
  arcGroup.add(new THREE.Mesh(tubeGeo, mat));

  // Sharp arrowhead cone (+ dark outline shell)
  const addConeAt = (angle: number) => {
    const tangentAngle = angle + (signAlongNormal > 0 ? Math.PI / 2 : -Math.PI / 2);
    const coneGeo = new THREE.ConeGeometry(tubeRadius * 2.9, tubeRadius * 6.6, 14);
    const coneOutGeo = new THREE.ConeGeometry(tubeRadius * 3.45, tubeRadius * 7.4, 14);

    const coneOutline = new THREE.Mesh(coneOutGeo, outlineMat);
    coneOutline.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    coneOutline.rotation.z = tangentAngle - Math.PI / 2;
    arcGroup.add(coneOutline);

    const coneMesh = new THREE.Mesh(coneGeo, mat);
    coneMesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    coneMesh.rotation.z = tangentAngle - Math.PI / 2;
    arcGroup.add(coneMesh);
  };

  const endAngle = startAngle + signAlongNormal * arcAngle;
  addConeAt(endAngle);
  if (isDouble) {
    // Second trailing arrowhead to show 180° double turn
    addConeAt(endAngle - signAlongNormal * 0.28);
  }

  // Align +Z of arcGroup to `normal`
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal.clone().normalize());
  arcGroup.quaternion.copy(quat);
  arcGroup.position.copy(normal.clone().normalize().multiplyScalar(offsetDist));
  group.add(arcGroup);

  return group;
}

export const Cube3DViewer = React.forwardRef<Cube3DViewerHandle, Cube3DViewerProps>(
  (
    {
      cubies,
      transitionEvent,
      previewArrowMove,
      highlightCubieIds,
      animationDurationMs = 380,
      cameraPreset = 'default',
      className = '',
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const cubeRootRef = useRef<THREE.Group | null>(null);
    const arrowHolderRef = useRef<THREE.Group | null>(null);

    // Map cubie.id -> Three.js Mesh Group (with sticker child meshes keyed by original face)
    const cubieGroupsRef = useRef<Map<string, THREE.Group>>(new Map());
    const lastTransitionIdRef = useRef<number>(0);

    // Active slice rotation animation state
    const animQueueRef = useRef<string[]>([]);
    const activeAnimRef = useRef<{
      pivot: THREE.Group;
      affectedGroups: THREE.Group[];
      axisVec: THREE.Vector3;
      targetAngle: number;
      elapsed: number;
      duration: number;
    } | null>(null);

    const animDurationRef = useRef(animationDurationMs);
    animDurationRef.current = animationDurationMs;

    const cameraTargetPosRef = useRef<THREE.Vector3 | null>(null);

    useImperativeHandle(ref, () => ({
      setCameraPreset(preset: CameraViewPreset) {
        const coords = CAMERA_PRESETS[preset];
        cameraTargetPosRef.current = new THREE.Vector3(...coords);
      },
    }));

    // Trigger camera smoothly when preset prop changes
    useEffect(() => {
      const coords = CAMERA_PRESETS[cameraPreset];
      cameraTargetPosRef.current = new THREE.Vector3(...coords);
    }, [cameraPreset]);

    // Sync cubie meshes directly to logical state
    const syncMeshesToLogicalState = (
      targetCubies: Cubie[],
      highlights?: string[]
    ) => {
      const root = cubeRootRef.current;
      const map = cubieGroupsRef.current;
      if (!root) return;

      // Cancel any running animation cleanly first
      if (activeAnimRef.current) {
        const { pivot, affectedGroups } = activeAnimRef.current;
        for (const g of affectedGroups) {
          root.attach(g);
        }
        root.remove(pivot);
        activeAnimRef.current = null;
      }
      animQueueRef.current = [];

      const hasHighlights = Boolean(highlights && highlights.length > 0);
      const highlightSet = new Set(highlights ?? []);

      for (const c of targetCubies) {
        const grp = map.get(c.id);
        if (!grp) continue;

        // Re-attach to root if needed and reset orientation
        if (grp.parent !== root) root.attach(grp);
        grp.position.set(c.pos[0] * SPACING, c.pos[1] * SPACING, c.pos[2] * SPACING);
        grp.rotation.set(0, 0, 0);
        grp.quaternion.identity();

        // Update sticker meshes to match current world-facing stickers directly!
        const stickerMap = grp.userData.stickerMeshes as Record<FaceKey, THREE.Mesh>;
        const dimmed = hasHighlights && !highlightSet.has(c.id);
        const bodyMesh = grp.userData.bodyMesh as THREE.Mesh;
        if (bodyMesh) {
          const bodyMat = bodyMesh.material as THREE.MeshStandardMaterial;
          bodyMat.emissive.setHex(hasHighlights && highlightSet.has(c.id) ? 0x0e7490 : 0x000000);
          bodyMat.emissiveIntensity = hasHighlights && highlightSet.has(c.id) ? 0.55 : 0;
        }

        (['U', 'D', 'R', 'L', 'F', 'B'] as FaceKey[]).forEach((face) => {
          const mesh = stickerMap[face];
          if (!mesh) return;
          const colorKey: ColorKey | undefined = c.stickers[face];
          if (!colorKey) {
            mesh.visible = false;
          } else {
            mesh.visible = true;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            mat.color.set(COLOR_META[colorKey].hex);
            mat.opacity = dimmed ? 0.38 : 1;
            mat.transparent = dimmed;
            mat.emissive.set(hasHighlights && highlightSet.has(c.id) ? COLOR_META[colorKey].hex : '#000000');
            mat.emissiveIntensity = hasHighlights && highlightSet.has(c.id) ? 0.16 : 0;
          }
        });
      }
    };

    // Build Three.js scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      sceneRef.current = scene;

      const width = container.clientWidth || 500;
      const height = container.clientHeight || 420;
      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
      camera.position.set(...CAMERA_PRESETS.default);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(width, height);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 4.6;
      controls.maxDistance = 12;
      controlsRef.current = controls;

      // Studio lighting (balanced across all 6 faces)
      scene.add(new THREE.AmbientLight(0xffffff, 1.55));
      const keyLight = new THREE.DirectionalLight(0xffffff, 1.25);
      keyLight.position.set(6, 10, 8);
      scene.add(keyLight);
      const fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.85);
      fillLight.position.set(-7, -6, -6);
      scene.add(fillLight);
      const rimLight = new THREE.DirectionalLight(0xffffff, 0.55);
      rimLight.position.set(7, -3, -7);
      scene.add(rimLight);

      const cubeRoot = new THREE.Group();
      scene.add(cubeRoot);
      cubeRootRef.current = cubeRoot;

      const arrowHolder = new THREE.Group();
      scene.add(arrowHolder);
      arrowHolderRef.current = arrowHolder;

      // Shared geometries
      const bodyGeo = createRoundedBoxGeometry(CUBIE_SIZE, 0.075);
      const stickerGeo = createRoundedStickerGeometry(STICKER_SIZE, 0.09);

      // Instantiate 26 cubie groups
      const map = new Map<string, THREE.Group>();
      for (const c of cubies) {
        const grp = new THREE.Group();
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.42,
          metalness: 0.15,
        });
        const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
        grp.add(bodyMesh);
        grp.userData.bodyMesh = bodyMesh;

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
        map.set(c.id, grp);
      }
      cubieGroupsRef.current = map;
      syncMeshesToLogicalState(cubies, highlightCubieIds);

      // Helper to finalize active slice animation
      const finishActiveAnimation = () => {
        const anim = activeAnimRef.current;
        if (!anim) return;
        anim.pivot.setRotationFromAxisAngle(anim.axisVec, anim.targetAngle);
        anim.pivot.updateMatrixWorld(true);
        for (const g of anim.affectedGroups) {
          cubeRoot.attach(g);
          // Snap positions cleanly to grid multiples of SPACING
          g.position.set(
            Math.round(g.position.x / SPACING) * SPACING,
            Math.round(g.position.y / SPACING) * SPACING,
            Math.round(g.position.z / SPACING) * SPACING
          );
        }
        cubeRoot.remove(anim.pivot);
        activeAnimRef.current = null;
      };

      const startNextQueuedAnimation = () => {
        if (activeAnimRef.current || animQueueRef.current.length === 0) return;
        const nextMove = animQueueRef.current.shift()!;
        let spec;
        try {
          spec = parseMoveSpec(nextMove);
        } catch {
          return;
        }
        const axisVec = new THREE.Vector3(
          spec.axis === 'x' ? 1 : 0,
          spec.axis === 'y' ? 1 : 0,
          spec.axis === 'z' ? 1 : 0
        );
        const affectedGroups: THREE.Group[] = [];
        for (const g of cubieGroupsRef.current.values()) {
          const gx = Math.round(g.position.x / SPACING);
          const gy = Math.round(g.position.y / SPACING);
          const gz = Math.round(g.position.z / SPACING);
          if (spec.layerFilter(gx, gy, gz)) {
            affectedGroups.push(g);
          }
        }
        const pivot = new THREE.Group();
        cubeRoot.add(pivot);
        for (const g of affectedGroups) {
          pivot.attach(g);
        }
        const targetAngle = spec.dir * spec.quarters * (Math.PI / 2);
        const baseDur = animDurationRef.current;
        activeAnimRef.current = {
          pivot,
          affectedGroups,
          axisVec,
          targetAngle,
          elapsed: 0,
          duration: spec.quarters === 2 ? baseDur * 1.3 : baseDur,
        };
      };

      // Animation loop
      let rafId = 0;
      let lastTime = performance.now();

      const animate = (now: number) => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(now - lastTime, 64);
        lastTime = now;

        // Handle smooth camera preset lerp
        if (cameraTargetPosRef.current) {
          camera.position.lerp(cameraTargetPosRef.current, 0.12);
          if (camera.position.distanceTo(cameraTargetPosRef.current) < 0.04) {
            camera.position.copy(cameraTargetPosRef.current);
            cameraTargetPosRef.current = null;
          }
        }

        // Handle queued move animations
        if (!activeAnimRef.current && animQueueRef.current.length > 0) {
          startNextQueuedAnimation();
        }
        if (activeAnimRef.current) {
          const anim = activeAnimRef.current;
          anim.elapsed += dt;
          const t = Math.min(anim.elapsed / Math.max(anim.duration, 40), 1);
          // EaseInOutCubic
          const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          anim.pivot.setRotationFromAxisAngle(anim.axisVec, anim.targetAngle * eased);
          if (t >= 1) {
            finishActiveAnimation();
            startNextQueuedAnimation();
          }
        }

        // Subtle pulse on 3D directional arrow
        if (arrowHolder.children.length > 0) {
          const s = 1 + Math.sin(now * 0.006) * 0.035;
          arrowHolder.scale.set(s, s, s);
        }

        controls.update();
        renderer.render(scene, camera);
      };

      rafId = requestAnimationFrame(animate);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = entry.contentRect.width;
          const h = entry.contentRect.height;
          if (w > 0 && h > 0) {
            camera.aspect = w / h;
            camera.updateProjectionMatrix();
            renderer.setSize(w, h);
          }
        }
      });
      resizeObserver.observe(container);

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        controls.dispose();
        bodyGeo.dispose();
        stickerGeo.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // React to cubie state updates OR single-move animation events
    useEffect(() => {
      const incomingId = transitionEvent?.id ?? 0;
      if (transitionEvent && incomingId !== lastTransitionIdRef.current) {
        lastTransitionIdRef.current = incomingId;
        // Fast-finish existing animation if user taps Next quickly so state stays exact
        const root = cubeRootRef.current;
        if (activeAnimRef.current && root) {
          const anim = activeAnimRef.current;
          anim.pivot.setRotationFromAxisAngle(anim.axisVec, anim.targetAngle);
          anim.pivot.updateMatrixWorld(true);
          for (const g of anim.affectedGroups) {
            root.attach(g);
            g.position.set(
              Math.round(g.position.x / SPACING) * SPACING,
              Math.round(g.position.y / SPACING) * SPACING,
              Math.round(g.position.z / SPACING) * SPACING
            );
          }
          root.remove(anim.pivot);
          activeAnimRef.current = null;
        }
        animQueueRef.current.push(transitionEvent.move);
      } else {
        syncMeshesToLogicalState(cubies, highlightCubieIds);
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [cubies, transitionEvent]);

    // Update piece highlights independently without interrupting animations
    useEffect(() => {
      const hasHighlights = Boolean(highlightCubieIds && highlightCubieIds.length > 0);
      const highlightSet = new Set(highlightCubieIds ?? []);
      for (const c of cubies) {
        const grp = cubieGroupsRef.current.get(c.id);
        if (!grp) continue;
        const bodyMesh = grp.userData.bodyMesh as THREE.Mesh;
        if (bodyMesh) {
          const bodyMat = bodyMesh.material as THREE.MeshStandardMaterial;
          bodyMat.emissive.setHex(hasHighlights && highlightSet.has(c.id) ? 0x0e7490 : 0x000000);
          bodyMat.emissiveIntensity = hasHighlights && highlightSet.has(c.id) ? 0.55 : 0;
        }
        const stickerMap = grp.userData.stickerMeshes as Record<FaceKey, THREE.Mesh>;
        const dimmed = hasHighlights && !highlightSet.has(c.id);
        (['U', 'D', 'R', 'L', 'F', 'B'] as FaceKey[]).forEach((face) => {
          const m = stickerMap[face];
          if (!m || !m.visible) return;
          const mat = m.material as THREE.MeshStandardMaterial;
          mat.opacity = dimmed ? 0.38 : 1;
          mat.transparent = dimmed;
          if (hasHighlights && highlightSet.has(c.id)) {
            mat.emissive.copy(mat.color);
            mat.emissiveIntensity = 0.16;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        });
      }
    }, [highlightCubieIds, cubies]);

    // Update 3D directional arrow indicator
    useEffect(() => {
      const holder = arrowHolderRef.current;
      if (!holder) return;
      while (holder.children.length > 0) {
        const child = holder.children[0];
        holder.remove(child);
      }
      if (!previewArrowMove) return;
      const arrowGroup = buildDirectionalArrowGroup(previewArrowMove);
      if (arrowGroup) {
        holder.add(arrowGroup);
      }
    }, [previewArrowMove]);

    return (
      <div
        ref={containerRef}
        className={`relative h-full w-full cursor-grab active:cursor-grabbing select-none ${className}`}
        title="ลากเพื่อหมุนดูรอบลูกบาศก์ 360° • ซูมด้วยล้อเมาส์"
      />
    );
  }
);
Cube3DViewer.displayName = 'Cube3DViewer';
