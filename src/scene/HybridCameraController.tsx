import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';

interface HybridCameraControllerProps {
  stillCamera: boolean;
  reducedMotion: boolean;
  meteorGlanceRef: React.MutableRefObject<number>;
  baseFovDeg?: number;
}

// Exact baseline summit framing matching Luna_HighPoly.glb & alps.cpp
const BASE_EYE = new THREE.Vector3(-0.902, 93.973, -0.29);
const BASE_YAW = -0.002;
const BASE_PITCH = -0.139;

const RETURN_DELAY_MS = 4500;
const YAW_LIMIT = 0.28; // ~16° left/right — generous exploration inside extended valley/ridge horizon
const PITCH_MIN = -0.22;
const PITCH_MAX = 0.34;

export function HybridCameraController({
  stillCamera,
  reducedMotion,
  meteorGlanceRef,
  baseFovDeg = 48.725,
}: HybridCameraControllerProps) {
  const { camera, gl } = useThree();
  const stateRef = useRef({
    dragging: false,
    pointerId: -1,
    lastX: 0,
    lastY: 0,
    lastInteractAt: 0,
    targetYaw: 0,
    targetPitch: 0,
    curYaw: 0,
    curPitch: 0,
    glancePitch: 0,
    breathClock: 0,
  });

  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = baseFovDeg;
    cam.near = 0.25;
    cam.far = 14000;
    cam.updateProjectionMatrix();
    cam.position.copy(BASE_EYE);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(BASE_PITCH, BASE_YAW, 0);
  }, [camera, baseFovDeg]);

  // Attach pointer listeners EXCLUSIVELY to the WebGL canvas so UI controls, sliders, and panels never move the camera
  useEffect(() => {
    const dom = gl.domElement;
    dom.style.cursor = 'grab';
    dom.style.touchAction = 'none';

    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const st = stateRef.current;
      st.dragging = true;
      st.pointerId = e.pointerId;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.lastInteractAt = performance.now();
      dom.style.cursor = 'grabbing';
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failure on synthetic events
      }
    };

    const onMove = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.dragging || e.pointerId !== st.pointerId) return;
      const dx = e.clientX - st.lastX;
      const dy = e.clientY - st.lastY;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
      st.targetYaw = THREE.MathUtils.clamp(st.targetYaw - dx * 0.0028, -YAW_LIMIT, YAW_LIMIT);
      st.targetPitch = THREE.MathUtils.clamp(st.targetPitch - dy * 0.0024, PITCH_MIN - BASE_PITCH, PITCH_MAX - BASE_PITCH);
      st.lastInteractAt = performance.now();
    };

    const onUp = (e: PointerEvent) => {
      const st = stateRef.current;
      if (e.pointerId !== st.pointerId) return;
      st.dragging = false;
      st.pointerId = -1;
      st.lastInteractAt = performance.now();
      dom.style.cursor = 'grab';
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    };

    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointercancel', onUp);

    return () => {
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerup', onUp);
      dom.removeEventListener('pointercancel', onUp);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.08);
    const st = stateRef.current;
    const now = performance.now();
    const idleMotion = !stillCamera && !reducedMotion;

    // Auto-return smoothly after inactivity when not dragging
    if (!st.dragging && st.lastInteractAt > 0 && now - st.lastInteractAt > RETURN_DELAY_MS) {
      const k = 1 - Math.exp(-dt * 1.15);
      st.targetYaw = THREE.MathUtils.lerp(st.targetYaw, 0, k);
      st.targetPitch = THREE.MathUtils.lerp(st.targetPitch, 0, k);
    }

    // Smooth camera look interpolation
    const damp = 1 - Math.exp(-dt * (st.dragging ? 16 : 6.5));
    st.curYaw = THREE.MathUtils.lerp(st.curYaw, st.targetYaw, damp);
    st.curPitch = THREE.MathUtils.lerp(st.curPitch, st.targetPitch, damp);

    let breathX = 0;
    let breathY = 0;
    let breathZ = 0;
    let breathYaw = 0;
    let breathPitch = 0;
    let breathFov = 0;

    if (idleMotion) {
      st.breathClock += dt;
      // Exact approved 3 breathing cycles in 16 seconds from alps.cpp lines 113-117
      const cycle = (st.breathClock * Math.PI) / 8.0;
      let phase = cycle * 3.0;
      phase += 0.29 * (1.0 - Math.cos(phase));
      const breath = 0.5 - 0.5 * Math.cos(phase);

      breathX = 0.073 * Math.sin(phase - 0.45) + 0.064 * Math.sin(cycle);
      breathY = 0.097 * breath;
      breathZ = -0.12 * breath;
      breathYaw = 0.0021 * Math.sin(phase - 0.2) + 0.0025 * Math.sin(cycle);
      breathPitch = 0.0155 * breath;
      breathFov = -0.22 * breath;

      // Occasional gentle upward glance while shooting star passes and user isn't looking away
      const userQuiet = !st.dragging && Math.abs(st.curYaw) < 0.08 && Math.abs(st.curPitch) < 0.08;
      const goalGlance = userQuiet ? meteorGlanceRef.current : 0;
      st.glancePitch = THREE.MathUtils.lerp(st.glancePitch, goalGlance, 1 - Math.exp(-dt * 1.4));
    } else {
      st.glancePitch = THREE.MathUtils.lerp(st.glancePitch, 0, 1 - Math.exp(-dt * 3));
    }

    const cam = camera as THREE.PerspectiveCamera;
    cam.position.set(BASE_EYE.x + breathX, BASE_EYE.y + breathY, BASE_EYE.z + breathZ);
    cam.rotation.order = 'YXZ';
    cam.rotation.set(
      BASE_PITCH + st.curPitch + breathPitch + st.glancePitch,
      BASE_YAW + st.curYaw + breathYaw,
      0
    );

    const targetFov = baseFovDeg + breathFov;
    if (Math.abs(cam.fov - targetFov) > 0.01) {
      cam.fov = targetFov;
      cam.updateProjectionMatrix();
    }
  });

  return null;
}
