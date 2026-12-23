import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { SKY_FRAG, SKY_VERT, STAR_FRAG, STAR_VERT } from './shaders';

interface SkySystemProps {
  skyTexture: THREE.Texture | null;
  starCount: number;
  reducedMotion: boolean;
  onMeteorArc?: (active: boolean, elevOffset: number) => void;
}

interface MeteorInstance {
  active: boolean;
  elapsed: number;
  duration: number;
  start: THREE.Vector3;
  end: THREE.Vector3;
  color: THREE.Color;
  mesh: THREE.Line;
  head: THREE.Mesh;
}

function seededRand(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Exact 6 star hues from alps.cpp
const STAR_HUES: [number, number, number][] = [
  [106 / 255, 183 / 255, 255 / 255],
  [245 / 255, 175 / 255, 105 / 255],
  [197 / 255, 128 / 255, 255 / 255],
  [255 / 255, 155 / 255, 187 / 255],
  [119 / 255, 249 / 255, 231 / 255],
  [227 / 255, 240 / 255, 255 / 255],
];

// Exact 3 meteor hues from post.h
const METEOR_SPECS = [
  { u: 0.065, v: 0.379, du: -0.46, dv: -0.171, dur: 1.48, color: '#6fbfff' },
  { u: 0.525, v: 0.425, du: -0.37, dv: -0.135, dur: 1.38, color: '#ffba7d' },
  { u: -0.065, v: 0.432, du: -0.50, dv: -0.203, dur: 1.72, color: '#cc9dff' },
];

export function SkySystem({ skyTexture, starCount, reducedMotion, onMeteorArc }: SkySystemProps) {
  const { gl } = useThree();
  const groupRef = useRef<THREE.Group>(null);
  const nextMeteorTimer = useRef(4.8);
  const meteorIndex = useRef(0);

  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERT,
        fragmentShader: SKY_FRAG,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uSkyTex: { value: null },
          uTime: { value: 0 },
          uTexReady: { value: 0 },
        },
      }),
    []
  );

  useEffect(() => {
    if (skyTexture) {
      skyMat.uniforms.uSkyTex.value = skyTexture;
      skyMat.uniforms.uTexReady.value = 1;
    }
  }, [skyTexture, skyMat]);

  useEffect(() => () => skyMat.dispose(), [skyMat]);

  const { starGeo, starMat } = useMemo(() => {
    const rnd = seededRand(198);
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const speeds = new Float32Array(starCount);

    let i = 0;
    let attempts = 0;
    while (i < starCount && attempts < starCount * 4) {
      attempts++;
      const az = rnd() * Math.PI * 2;
      const el = Math.asin(rnd() * 0.96 - 0.02);
      const r = 9600;
      const x = r * Math.cos(el) * Math.sin(az);
      const y = r * Math.sin(el);
      const z = -r * Math.cos(el) * Math.cos(az);

      // Avoid placing bright twinkling stars directly on top of the moon disc
      if (z < -100) {
        const px = x / -z;
        const py = y / -z;
        if ((px - 0.152) ** 2 + (py - 0.154) ** 2 < 0.0175) continue;
      }

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const t = rnd();
      const hue = STAR_HUES[Math.floor(rnd() * STAR_HUES.length)];
      const power = 0.35 + 0.65 * (t * t);
      colors[i * 3] = hue[0] * power;
      colors[i * 3 + 1] = hue[1] * power;
      colors[i * 3 + 2] = hue[2] * power;

      sizes[i] = 1.6 + 3.4 * Math.pow(t, 5.0);
      phases[i] = rnd() * Math.PI * 2;
      speeds[i] = 0.45 + rnd() * 1.15;
      i++;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, i * 3), 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors.subarray(0, i * 3), 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes.subarray(0, i), 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases.subarray(0, i), 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds.subarray(0, i), 1));

    const mat = new THREE.ShaderMaterial({
      vertexShader: STAR_VERT,
      fragmentShader: STAR_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uMotion: { value: 1 },
      },
    });
    return { starGeo: geo, starMat: mat };
  }, [starCount]);

  useEffect(() => {
    return () => {
      starGeo.dispose();
      starMat.dispose();
    };
  }, [starGeo, starMat]);

  // Pre-allocate 2 shooting star objects (zero GC during animation)
  const meteors = useMemo<MeteorInstance[]>(() => {
    const segs = 32;
    return [0, 1].map(() => {
      const pos = new Float32Array((segs + 1) * 3);
      const col = new Float32Array((segs + 1) * 3);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Line(geo, mat);
      mesh.frustumCulled = false;

      const headGeo = new THREE.SphereGeometry(28, 8, 8);
      const headMat = new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const head = new THREE.Mesh(headGeo, headMat);
      head.frustumCulled = false;
      head.visible = false;
      mesh.visible = false;

      return {
        active: false,
        elapsed: 0,
        duration: 1.5,
        start: new THREE.Vector3(),
        end: new THREE.Vector3(),
        color: new THREE.Color('#6fbfff'),
        mesh,
        head,
      };
    });
  }, []);

  useEffect(() => {
    return () => {
      meteors.forEach((m) => {
        m.mesh.geometry.dispose();
        (m.mesh.material as THREE.Material).dispose();
        m.head.geometry.dispose();
        (m.head.material as THREE.Material).dispose();
      });
    };
  }, [meteors]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.08);
    const t = state.clock.elapsedTime;
    skyMat.uniforms.uTime.value = t;
    starMat.uniforms.uTime.value = t;
    starMat.uniforms.uPixelRatio.value = gl.getPixelRatio();
    starMat.uniforms.uMotion.value = reducedMotion ? 0 : 1;

    // Keep sky centered on camera so panning/breathing feels infinitely far away
    if (groupRef.current) {
      groupRef.current.position.copy(state.camera.position);
    }

    // Shooting star scheduler
    let anyActive = false;
    nextMeteorTimer.current -= dt;
    if (nextMeteorTimer.current <= 0) {
      const slot = meteors.find((m) => !m.active);
      if (slot) {
        const spec = METEOR_SPECS[meteorIndex.current % METEOR_SPECS.length];
        meteorIndex.current++;
        const jitterU = (Math.random() - 0.5) * 0.16;
        const jitterV = (Math.random() - 0.5) * 0.06;
        slot.active = true;
        slot.elapsed = 0;
        slot.duration = spec.dur;
        slot.color.set(spec.color);
        slot.start.set((spec.u + jitterU) * 9000, (spec.v + jitterV) * 9000, -9000);
        slot.end.set((spec.u + jitterU + spec.du) * 9000, (spec.v + jitterV + spec.dv) * 9000, -9000);
        slot.mesh.visible = true;
        slot.head.visible = true;
        (slot.head.material as THREE.MeshBasicMaterial).color.copy(slot.color).lerp(new THREE.Color('#ffffff'), 0.45);
      }
      nextMeteorTimer.current = 5.5 + Math.random() * 7.5;
    }

    for (const m of meteors) {
      if (!m.active) continue;
      m.elapsed += dt;
      const stage = m.elapsed / m.duration;
      if (stage >= 1) {
        m.active = false;
        m.mesh.visible = false;
        m.head.visible = false;
        continue;
      }
      anyActive = true;
      const fade = Math.sin(stage * Math.PI);
      const lum = fade * fade;
      const posAttr = m.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
      const colAttr = m.mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
      const segs = posAttr.count - 1;
      const tailLen = 0.28;
      for (let k = 0; k <= segs; k++) {
        const frac = k / segs;
        const s = Math.max(0, stage - frac * tailLen);
        posAttr.setXYZ(
          k,
          THREE.MathUtils.lerp(m.start.x, m.end.x, s),
          THREE.MathUtils.lerp(m.start.y, m.end.y, s),
          THREE.MathUtils.lerp(m.start.z, m.end.z, s)
        );
        const w = Math.pow(1 - frac, 1.8) * lum;
        colAttr.setXYZ(k, m.color.r * w, m.color.g * w, m.color.b * w);
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
      (m.mesh.material as THREE.LineBasicMaterial).opacity = 0.95;

      m.head.position.lerpVectors(m.start, m.end, stage);
      (m.head.material as THREE.MeshBasicMaterial).opacity = lum * 0.92;
      m.head.scale.setScalar(0.65 + 0.55 * lum);
    }

    if (onMeteorArc) {
      onMeteorArc(anyActive, anyActive ? 0.08 : 0);
    }
  });

  return (
    <group ref={groupRef} renderOrder={-10}>
      <mesh material={skyMat} frustumCulled={false}>
        <sphereGeometry args={[11200, 64, 40]} />
      </mesh>
      <points geometry={starGeo} material={starMat} frustumCulled={false} />
      {meteors.map((m, idx) => (
        <group key={idx}>
          <primitive object={m.mesh} />
          <primitive object={m.head} />
        </group>
      ))}
    </group>
  );
}
