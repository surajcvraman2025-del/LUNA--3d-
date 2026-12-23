import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { InstanceBuffer } from './assetLoader';
import { INSTANCED_WIND_FRAG, INSTANCED_WIND_VERT } from './shaders';

interface FoliageAndRocksProps {
  pines: InstanceBuffer | null;
  stones: InstanceBuffer | null;
  meadowRocks: InstanceBuffer | null;
  grass: InstanceBuffer | null;
  wildflowers: InstanceBuffer | null;
  pineRatio: number;
  stoneRatio: number;
  meadowRockRatio: number;
  grassRatio: number;
  flowerRatio: number;
  heroPineDetail: 0 | 1 | 2;
  reducedMotion: boolean;
}

function pushTri(
  pos: number[],
  col: number[],
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
  ca: [number, number, number],
  cb: [number, number, number],
  cc: [number, number, number]
) {
  pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
  col.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]);
}

/** Layered bough pine silhouette matching forest.h pine() — far richer than simple cones */
function buildPinePrototype(tiers = 11): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  // Subtle central trunk wedge
  pushTri(pos, col, [-0.14, 0, 0], [0.14, 0, 0], [0, 1.0, 0], [0.55, 0.55, 0.58], [0.55, 0.55, 0.58], [0.85, 0.88, 0.92]);
  pushTri(pos, col, [0, 0, -0.14], [0, 0, 0.14], [0, 1.0, 0], [0.5, 0.52, 0.55], [0.5, 0.52, 0.55], [0.85, 0.88, 0.92]);

  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = 0.11 + 0.84 * t;
    const ang = i * 2.39996; // golden angle
    const dx = Math.cos(ang);
    const dz = Math.sin(ang);
    const rx = -dz;
    const rz = dx;
    const len = Math.pow(1 - t, 0.72) * (0.85 + 0.3 * ((i * 37) % 11) / 10);
    const endX = dx * len;
    const endZ = dz * len;
    const endY = y - len * 0.18;
    const baseY = y - Math.min(0.14, 0.24 * (1 - t) + 0.05);
    const peakY = Math.min(1.0, y + 0.16);
    const shade = 0.62 + 0.42 * t;
    const lit = 0.88 + 0.22 * Math.max(0, dx * 0.15 - dz * 0.9);
    const bCol: [number, number, number] = [shade * 0.58, shade * 0.62, shade * 0.68];
    const pCol: [number, number, number] = [shade * lit, shade * lit, shade * lit];
    const eCol: [number, number, number] = [shade * lit * 1.18, shade * lit * 1.18, shade * lit * 1.2];

    const lw = len * 0.42;
    const midX = endX * 0.5;
    const midZ = endZ * 0.5;
    const midY = (y + endY) * 0.5 - len * 0.08;
    pushTri(pos, col, [0, baseY, 0], [0, peakY, 0], [endX, endY, endZ], bCol, pCol, eCol);
    pushTri(pos, col, [midX + rx * lw, midY, midZ + rz * lw], [0, peakY, 0], [endX, endY, endZ], bCol, pCol, eCol);
    pushTri(pos, col, [0, baseY, 0], [midX - rx * lw, midY, midZ - rz * lw], [endX, endY, endZ], bCol, pCol, eCol);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Rich multi-tiered conifer geometry for the 4 iconic foreground framing trees (forest.h fur()) */
function buildHeroPineGeometry(height: number, seed: number, detail: 0 | 1 | 2): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  let s = seed >>> 0;
  const rnd = () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const leanX = height * 0.026;
  const leanZ = height * 0.03;

  // Tapered trunk (8 sides)
  const sides = 7;
  for (let i = 0; i < sides; i++) {
    const a0 = (i / sides) * Math.PI * 2;
    const a1 = ((i + 1) / sides) * Math.PI * 2;
    const r0 = height * 0.02;
    const r1 = height * 0.004;
    const p0: [number, number, number] = [Math.cos(a0) * r0, 0, Math.sin(a0) * r0];
    const p1: [number, number, number] = [Math.cos(a1) * r0, 0, Math.sin(a1) * r0];
    const p2: [number, number, number] = [leanX + Math.cos(a1) * r1, height, leanZ + Math.sin(a1) * r1];
    const p3: [number, number, number] = [leanX + Math.cos(a0) * r1, height, leanZ + Math.sin(a0) * r1];
    const tc: [number, number, number] = [0.04, 0.07, 0.11];
    pushTri(pos, col, p0, p1, p2, tc, tc, tc);
    pushTri(pos, col, p0, p2, p3, tc, tc, tc);
  }

  const branchCount = detail === 2 ? 128 : detail === 1 ? 86 : 56;
  const sprigsPerBranch = detail === 2 ? 7 : detail === 1 ? 5 : 3;

  for (let i = 0; i < branchCount; i++) {
    const t = (i + 0.15) / branchCount;
    const u = i * 2.402 + (rnd() - 0.5) * 0.7;
    const dx = Math.cos(u);
    const dz = Math.sin(u);
    const rx = -dz;
    const rz = dx;
    // Fuller lower boughs AND lush crown needles extending all the way to the apex
    const w = Math.max(height * 0.032, height * Math.pow(1 - t, 0.78) * (0.15 + rnd() * 0.17));
    const ox = leanX * t;
    const oy = height * (0.05 + 0.945 * t);
    const oz = leanZ * t;
    const droop = (-0.42 + rnd() * 0.56 + t * 0.22) * w;
    const tx = ox + dx * w;
    const ty = oy + droop;
    const tz = oz + dz * w;

    // Slight moonlight rim toward (+0.15, +0.12, -1)
    const moonDot = Math.max(0, dx * 0.15 - dz * 0.95);
    const baseShade: [number, number, number] = [0.025 + moonDot * 0.015, 0.06 + moonDot * 0.03, 0.095 + moonDot * 0.045];
    const tipShade: [number, number, number] = [
      0.048 + moonDot * 0.038 + t * 0.015,
      0.105 + moonDot * 0.065 + t * 0.028,
      0.155 + moonDot * 0.09 + t * 0.035,
    ];

    // Primary arched bough
    pushTri(
      pos,
      col,
      [ox, oy - 0.06 * w, oz],
      [ox + rx * 0.07 * w, oy + 0.04 * w, oz + rz * 0.07 * w],
      [tx, ty, tz],
      baseShade,
      baseShade,
      tipShade
    );

    // Feathered lateral needle sprays along the bough
    for (let j = 0; j < sprigsPerBranch; j++) {
      const m = (j + 0.18) / sprigsPerBranch;
      const sx = ox + (tx - ox) * m;
      const sy = oy + (ty - oy) * m - Math.sin(Math.PI * m) * 0.09 * w;
      const sz = oz + (tz - oz) * m;
      const span = w * (1 - m * 0.62) * 0.54;
      for (const side of [-1, 1]) {
        const sdx = dx * (0.42 + rnd() * 0.4) + rx * side * (0.48 + rnd() * 0.42);
        const sdz = dz * (0.42 + rnd() * 0.4) + rz * side * (0.48 + rnd() * 0.42);
        const sdy = (-0.36 + rnd() * 0.5) * span;
        const cVar = 0.72 + rnd() * 0.58;
        const sc: [number, number, number] = [tipShade[0] * cVar, tipShade[1] * cVar, tipShade[2] * cVar];
        const tipX = sx + sdx * span;
        const tipY = sy + sdy;
        const tipZ = sz + sdz * span;
        const fw = span * 0.24;
        pushTri(
          pos,
          col,
          [sx, sy - fw * 0.65, sz],
          [sx, sy + fw * 0.45, sz],
          [tipX, tipY, tipZ],
          baseShade,
          sc,
          [sc[0] * 1.18, sc[1] * 1.18, sc[2] * 1.18]
        );
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Weathered rocky boulder geometry with subtle facet shading */
function buildRockGeometry(detail = 1): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(1, detail);
  const pos = base.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const n = 0.84 + 0.16 * Math.sin(vx * 3.7 + vy * 2.1) * Math.cos(vz * 4.3 - vx * 1.9);
    const g = 0.94 + 0.08 * Math.sin(vx * 9.5 + vz * 11.2);
    pos.setXYZ(i, vx * n * g, vy * n, vz * n * g);
    const up = Math.max(0, vy) * 0.42 + 0.48;
    const moon = Math.max(0, vx * 0.15 + vy * 0.35 - vz * 0.85) * 0.36;
    const shade = Math.min(1.25, up + moon);
    col[i * 3] = shade;
    col[i * 3 + 1] = shade;
    col[i * 3 + 2] = shade * 1.04;
  }
  base.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  base.computeVertexNormals();
  return base;
}

/** Multi-blade arched grass tuft matching meadow() in forest.h */
function buildGrassTuftGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const blades = 7;
  for (let b = 0; b < blades; b++) {
    const a = b * 2.4 + 0.3;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const rx = -dz;
    const rz = dx;
    const bx = dx * (0.04 + (b % 3) * 0.03);
    const bz = dz * (0.04 + (b % 3) * 0.03);
    const tall = 0.68 + ((b * 37) % 10) / 16;
    const lean = tall * (0.42 + (b % 2) * 0.25);
    const w0 = 0.032;
    const w1 = 0.02;
    const baseC: [number, number, number] = [0.32, 0.36, 0.42];
    const midC: [number, number, number] = [0.78, 0.84, 0.90];
    const tipC: [number, number, number] = [1.15, 1.18, 1.24];

    const mx = bx + dx * lean * 0.48;
    const my = tall * 0.56;
    const mz = bz + dz * lean * 0.48;
    const tx = bx + dx * lean;
    const ty = tall;
    const tz = bz + dz * lean;

    pushTri(pos, col, [bx - rx * w0, 0, bz - rz * w0], [bx + rx * w0, 0, bz + rz * w0], [mx + rx * w1, my, mz + rz * w1], baseC, baseC, midC);
    pushTri(pos, col, [bx - rx * w0, 0, bz - rz * w0], [mx + rx * w1, my, mz + rz * w1], [mx - rx * w1, my, mz - rz * w1], baseC, midC, midC);
    pushTri(pos, col, [mx - rx * w1, my, mz - rz * w1], [mx + rx * w1, my, mz + rz * w1], [tx, ty, tz], midC, midC, tipC);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

/** 6-petal cupped wildflower with slender stem and soft gold center matching forest.h */
function buildWildflowerGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  // Slender stem (neutral sage tint mixed lightly with instance color)
  const stemC: [number, number, number] = [0.32, 0.46, 0.44];
  pushTri(pos, col, [-0.012, 0, 0], [0.012, 0, 0], [0.04, 1.0, 0], stemC, stemC, stemC);
  pushTri(pos, col, [0, 0, -0.012], [0, 0, 0.012], [0.04, 1.0, 0], stemC, stemC, stemC);

  const ox = 0.04;
  const oy = 1.0;
  const oz = 0.0;
  for (let p = 0; p < 6; p++) {
    const a = (p * Math.PI) / 3;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const rx = -dz;
    const rz = dx;
    const len = 0.14;
    const wid = 0.052;
    const pBase: [number, number, number] = [0.68, 0.65, 0.72];
    const pMid: [number, number, number] = [1.0, 0.96, 1.05];
    const pTip: [number, number, number] = [1.22, 1.18, 1.28];
    const mx = ox + dx * len * 0.55;
    const my = oy + 0.032;
    const mz = oz + dz * len * 0.55;
    const tx = ox + dx * len;
    const ty = oy + 0.072;
    const tz = oz + dz * len;
    pushTri(pos, col, [ox, oy, oz], [mx - rx * wid, my, mz - rz * wid], [mx + rx * wid, my, mz + rz * wid], pBase, pMid, pMid);
    pushTri(pos, col, [mx - rx * wid, my, mz - rz * wid], [tx, ty, tz], [mx + rx * wid, my, mz + rz * wid], pMid, pTip, pMid);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}

function makeWindMaterial(heightScale: number, windAmp: number, windFreq: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: INSTANCED_WIND_VERT,
    fragmentShader: INSTANCED_WIND_FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uHeightScale: { value: heightScale },
      uWindAmp: { value: windAmp },
      uWindFreq: { value: windFreq },
    },
  });
}

function buildChunkedInstanced(
  buf: InstanceBuffer,
  ratio: number,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  sectors = 1
): THREE.InstancedMesh[] {
  const maxCount = Math.floor(buf.count * Math.max(0.05, Math.min(1, ratio)));
  const s = buf.stride;
  const d = buf.data;

  // Spatial bucket by X for frustum culling on wide desktop views
  const buckets: number[][] = Array.from({ length: sectors }, () => []);
  for (let i = 0; i < maxCount; i++) {
    const x = d[i * s];
    const z = d[i * s + 2];
    if (sectors === 1) {
      buckets[0].push(i);
    } else {
      const az = (x / Math.max(40, -z) + 1.0) * 0.5;
      const b = Math.max(0, Math.min(sectors - 1, Math.floor(az * sectors)));
      buckets[b].push(i);
    }
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const out: THREE.InstancedMesh[] = [];

  for (const list of buckets) {
    if (list.length === 0) continue;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.frustumCulled = true;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let k = 0; k < list.length; k++) {
      const idx = list[k] * s;
      const x = d[idx];
      const y = d[idx + 1];
      const z = d[idx + 2];
      const sx = d[idx + 3];
      const sy = d[idx + 4];
      const sz = d[idx + 5];
      const ry = d[idx + 6];
      const r = d[idx + 7];
      const g = d[idx + 8];
      const b = d[idx + 9];

      dummy.position.set(x, y, z);
      dummy.rotation.set(0, ry, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(k, dummy.matrix);

      // Keep raw sRGB-scaled values directly (shader applies pow(c, 2.2) once)
      color.setRGB(r, g, b, THREE.LinearSRGBColorSpace);
      mesh.setColorAt(k, color);

      if (x - sx < minX) minX = x - sx;
      if (y < minY) minY = y;
      if (z - sz < minZ) minZ = z - sz;
      if (x + sx > maxX) maxX = x + sx;
      if (y + sy > maxY) maxY = y + sy;
      if (z + sz > maxZ) maxZ = z + sz;
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5),
      Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) * 0.5 + 4
    );
    out.push(mesh);
  }
  return out;
}

// Exact 4 hero framing pines from forest.h lines 212-215 (GLB coords: z negated)
const HERO_PINES: { pos: [number, number, number]; h: number; seed: number }[] = [
  { pos: [-10.64, 80.0, -14.1], h: 16.95, seed: 1001 },
  { pos: [11.71, 76.91, -15.6], h: 16.53, seed: 2002 },
  { pos: [10.1, 80.7, -19.5], h: 11.64, seed: 3003 },
  { pos: [-10.3, 75.2, -21.85], h: 15.92, seed: 4004 },
];

export function FoliageAndRocks({
  pines,
  stones,
  meadowRocks,
  grass,
  wildflowers,
  pineRatio,
  stoneRatio,
  meadowRockRatio,
  grassRatio,
  flowerRatio,
  heroPineDetail,
  reducedMotion,
}: FoliageAndRocksProps) {
  const pineGeo = useMemo(() => buildPinePrototype(7), []);
  const stoneGeo = useMemo(() => buildRockGeometry(0), []);
  const rockGeo = useMemo(() => buildRockGeometry(1), []);
  const grassGeo = useMemo(() => buildGrassTuftGeometry(), []);
  const flowerGeo = useMemo(() => buildWildflowerGeometry(), []);

  const pineMat = useMemo(() => makeWindMaterial(1.0, 0.032, 1.35), []);
  const rockMat = useMemo(() => makeWindMaterial(1.0, 0.0, 0.0), []);
  const grassMat = useMemo(() => makeWindMaterial(1.0, 0.12, 1.65), []);
  const flowerMat = useMemo(() => makeWindMaterial(1.0, 0.095, 1.55), []);
  const heroMat = useMemo(() => makeWindMaterial(16.0, 0.24, 1.15), []);

  const heroGeos = useMemo(
    () => HERO_PINES.map((hp) => buildHeroPineGeometry(hp.h, hp.seed, heroPineDetail)),
    [heroPineDetail]
  );

  useEffect(() => {
    return () => {
      pineGeo.dispose();
      stoneGeo.dispose();
      rockGeo.dispose();
      grassGeo.dispose();
      flowerGeo.dispose();
      pineMat.dispose();
      rockMat.dispose();
      grassMat.dispose();
      flowerMat.dispose();
      heroMat.dispose();
    };
  }, [pineGeo, stoneGeo, rockGeo, grassGeo, flowerGeo, pineMat, rockMat, grassMat, flowerMat, heroMat]);

  useEffect(() => {
    return () => {
      heroGeos.forEach((g) => g.dispose());
    };
  }, [heroGeos]);

  const pineMeshes = useMemo(
    () => (pines ? buildChunkedInstanced(pines, pineRatio, pineGeo, pineMat, 4) : []),
    [pines, pineRatio, pineGeo, pineMat]
  );
  const stoneMeshes = useMemo(
    () => (stones ? buildChunkedInstanced(stones, stoneRatio, stoneGeo, rockMat, 2) : []),
    [stones, stoneRatio, stoneGeo, rockMat]
  );
  const mRockMeshes = useMemo(
    () => (meadowRocks ? buildChunkedInstanced(meadowRocks, meadowRockRatio, rockGeo, rockMat, 1) : []),
    [meadowRocks, meadowRockRatio, rockGeo, rockMat]
  );
  const grassMeshes = useMemo(
    () => (grass ? buildChunkedInstanced(grass, grassRatio, grassGeo, grassMat, 1) : []),
    [grass, grassRatio, grassGeo, grassMat]
  );
  const flowerMeshes = useMemo(
    () => (wildflowers ? buildChunkedInstanced(wildflowers, flowerRatio, flowerGeo, flowerMat, 1) : []),
    [wildflowers, flowerRatio, flowerGeo, flowerMat]
  );

  useEffect(() => {
    return () => {
      [...pineMeshes, ...stoneMeshes, ...mRockMeshes, ...grassMeshes, ...flowerMeshes].forEach((m) => m.dispose());
    };
  }, [pineMeshes, stoneMeshes, mRockMeshes, grassMeshes, flowerMeshes]);

  useFrame((state) => {
    const t = reducedMotion ? 0 : state.clock.elapsedTime;
    pineMat.uniforms.uTime.value = t;
    grassMat.uniforms.uTime.value = t;
    flowerMat.uniforms.uTime.value = t;
    heroMat.uniforms.uTime.value = t;
  });

  return (
    <group name="foliage-and-rocks">
      {pineMeshes.map((m, i) => (
        <primitive key={`p-${i}`} object={m} />
      ))}
      {stoneMeshes.map((m, i) => (
        <primitive key={`s-${i}`} object={m} />
      ))}
      {mRockMeshes.map((m, i) => (
        <primitive key={`mr-${i}`} object={m} />
      ))}
      {grassMeshes.map((m, i) => (
        <primitive key={`g-${i}`} object={m} />
      ))}
      {flowerMeshes.map((m, i) => (
        <primitive key={`f-${i}`} object={m} />
      ))}
      {HERO_PINES.map((hp, i) => (
        <mesh key={`hero-${i}`} geometry={heroGeos[i]} material={heroMat} position={hp.pos} />
      ))}
    </group>
  );
}
