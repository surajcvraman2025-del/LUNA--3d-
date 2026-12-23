import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { LampPoint } from '../types/muskan';
import {
  FIREFLY_FRAG,
  FIREFLY_VERT,
  LAMP_HALO_FRAG,
  LAMP_HALO_VERT,
  MIST_FRAG,
  MIST_VERT,
} from './shaders';

interface AtmosphereEffectsProps {
  lamps: LampPoint[];
  fireflyCount: number;
  mistLayers: number;
  haloOpacity: number;
  reducedMotion: boolean;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const MIST_CONFIGS = [
  { pos: [20, 42, -310] as [number, number, number], size: [760, 125] as [number, number], color: '#5f81c2', opacity: 0.14, speed: 0.012, seed: 1.3 },
  { pos: [-12, 26, -245] as [number, number, number], size: [420, 72] as [number, number], color: '#7a5842', opacity: 0.075, speed: 0.018, seed: 4.1 },
  { pos: [95, 58, -560] as [number, number, number], size: [1280, 210] as [number, number], color: '#5d84c5', opacity: 0.19, speed: 0.008, seed: 7.7 },
  { pos: [-40, 88, -940] as [number, number, number], size: [2050, 320] as [number, number], color: '#638fce', opacity: 0.18, speed: 0.005, seed: 11.4 },
  { pos: [40, 125, -1420] as [number, number, number], size: [2850, 420] as [number, number], color: '#6b94d1', opacity: 0.15, speed: 0.004, seed: 15.2 },
];

export function AtmosphereEffects({
  lamps,
  fireflyCount,
  mistLayers,
  haloOpacity,
  reducedMotion,
}: AtmosphereEffectsProps) {
  const { gl } = useThree();

  // Warm subdued window, streetlight, and watchtower halos
  const { lampGeo, lampMat } = useMemo(() => {
    const n = lamps.length;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const scale = new Float32Array(n);
    const phase = new Float32Array(n);
    const kind = new Float32Array(n);
    const rnd = seededRand(512);

    for (let i = 0; i < n; i++) {
      const l = lamps[i];
      pos[i * 3] = l.p[0];
      pos[i * 3 + 1] = l.p[1];
      pos[i * 3 + 2] = l.p[2];
      col[i * 3] = l.c[0];
      col[i * 3 + 1] = l.c[1];
      col[i * 3 + 2] = l.c[2];
      scale[i] = l.kind === 'tower' ? 7.8 : l.kind === 'street' ? 6.4 : 4.2;
      phase[i] = rnd() * Math.PI * 2;
      kind[i] = l.kind === 'tower' ? 2 : l.kind === 'street' ? 1 : 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aScale', new THREE.BufferAttribute(scale, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: LAMP_HALO_VERT,
      fragmentShader: LAMP_HALO_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uOpacity: { value: haloOpacity },
      },
    });
    return { lampGeo: geo, lampMat: mat };
  }, [lamps]);

  useEffect(() => {
    lampMat.uniforms.uOpacity.value = haloOpacity;
  }, [haloOpacity, lampMat]);

  // Foreground drifting golden fireflies (post.h lines 49-58)
  const { flyGeo, flyMat } = useMemo(() => {
    const rnd = seededRand(178);
    const pos = new Float32Array(fireflyCount * 3);
    const phase = new Float32Array(fireflyCount);
    const radius = new Float32Array(fireflyCount);

    for (let i = 0; i < fireflyCount; i++) {
      pos[i * 3] = (rnd() * 2 - 1) * 7.8;
      pos[i * 3 + 1] = 89.6 + rnd() * 4.1;
      pos[i * 3 + 2] = -(4.8 + rnd() * 10.5);
      phase[i] = rnd() * Math.PI * 2;
      radius[i] = 0.24 + rnd() * 0.22;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('aRadius', new THREE.BufferAttribute(radius, 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: FIREFLY_VERT,
      fragmentShader: FIREFLY_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: 1 },
        uMotion: { value: 1 },
      },
    });
    return { flyGeo: geo, flyMat: mat };
  }, [fireflyCount]);

  // Layered drifting atmospheric mist planes
  const mistMats = useMemo(
    () =>
      MIST_CONFIGS.slice(0, mistLayers).map((mc) => {
        const col = new THREE.Color(mc.color);
        return new THREE.ShaderMaterial({
          vertexShader: MIST_VERT,
          fragmentShader: MIST_FRAG,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          uniforms: {
            uTime: { value: 0 },
            uSpeed: { value: mc.speed },
            uOpacity: { value: mc.opacity },
            uColor: { value: new THREE.Vector3(col.r, col.g, col.b) },
            uSeed: { value: mc.seed },
          },
        });
      }),
    [mistLayers]
  );

  useEffect(() => {
    return () => {
      lampGeo.dispose();
      lampMat.dispose();
    };
  }, [lampGeo, lampMat]);

  useEffect(() => {
    return () => {
      flyGeo.dispose();
      flyMat.dispose();
    };
  }, [flyGeo, flyMat]);

  useEffect(() => {
    return () => {
      mistMats.forEach((m) => m.dispose());
    };
  }, [mistMats]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pr = gl.getPixelRatio();
    lampMat.uniforms.uTime.value = reducedMotion ? 0 : t;
    lampMat.uniforms.uPixelRatio.value = pr;
    flyMat.uniforms.uTime.value = t;
    flyMat.uniforms.uPixelRatio.value = pr;
    flyMat.uniforms.uMotion.value = reducedMotion ? 0 : 1;
    const mistTime = reducedMotion ? 0 : t;
    mistMats.forEach((m) => {
      m.uniforms.uTime.value = mistTime;
    });
  });

  return (
    <group name="atmosphere-effects">
      {lamps.length > 0 && <points geometry={lampGeo} material={lampMat} renderOrder={4} />}
      <points geometry={flyGeo} material={flyMat} renderOrder={6} />
      {mistMats.map((mat, i) => {
        const mc = MIST_CONFIGS[i];
        return (
          <mesh key={`mist-${i}`} position={mc.pos} material={mat} renderOrder={2}>
            <planeGeometry args={mc.size} />
          </mesh>
        );
      })}
    </group>
  );
}
