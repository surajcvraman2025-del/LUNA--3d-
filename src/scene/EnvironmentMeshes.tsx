import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RIVER_FRAG, RIVER_VERT, TERRAIN_TEX_FRAG, TERRAIN_TEX_VERT } from './shaders';

interface EnvironmentMeshesProps {
  ridgesGroup: THREE.Group | null;
  ridgesWings: THREE.Group | null;
  ridgesTex: THREE.Texture | null;
  valleyGroup: THREE.Group | null;
  valleyWings: THREE.Group | null;
  valleyTex: THREE.Texture | null;
  villageGroup: THREE.Group | null;
  riverGroup: THREE.Group | null;
  meadowGroup: THREE.Group | null;
  meadowWings: THREE.Group | null;
  meadowTex: THREE.Texture | null;
  reducedMotion: boolean;
}

function cloneMeshesWithMaterial(group: THREE.Group, mat: THREE.Material): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const src = obj as THREE.Mesh;
      const m = new THREE.Mesh(src.geometry, mat);
      m.position.copy(src.position);
      m.rotation.copy(src.rotation);
      m.scale.copy(src.scale);
      m.frustumCulled = true;
      meshes.push(m);
    }
  });
  return meshes;
}

export function EnvironmentMeshes({
  ridgesGroup,
  ridgesWings,
  ridgesTex,
  valleyGroup,
  valleyWings,
  valleyTex,
  villageGroup,
  riverGroup,
  meadowGroup,
  meadowWings,
  meadowTex,
  reducedMotion,
}: EnvironmentMeshesProps) {
  const ridgesMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_TEX_VERT,
        fragmentShader: TERRAIN_TEX_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uTime: { value: 0 },
          uMistStrength: { value: 0.48 },
          uDetailNoise: { value: 0.045 },
        },
      }),
    []
  );

  const valleyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_TEX_VERT,
        fragmentShader: TERRAIN_TEX_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uTime: { value: 0 },
          uMistStrength: { value: 0.72 },
          uDetailNoise: { value: 0.085 },
        },
      }),
    []
  );

  const meadowMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: TERRAIN_TEX_VERT,
        fragmentShader: TERRAIN_TEX_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uTime: { value: 0 },
          uMistStrength: { value: 0.0 },
          uDetailNoise: { value: 0.14 },
        },
      }),
    []
  );

  const riverMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: RIVER_VERT,
        fragmentShader: RIVER_FRAG,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uMotion: { value: 1 },
        },
      }),
    []
  );

  useEffect(() => {
    if (ridgesTex) ridgesMat.uniforms.uMap.value = ridgesTex;
  }, [ridgesTex, ridgesMat]);

  useEffect(() => {
    if (valleyTex) valleyMat.uniforms.uMap.value = valleyTex;
  }, [valleyTex, valleyMat]);

  useEffect(() => {
    if (meadowTex) meadowMat.uniforms.uMap.value = meadowTex;
  }, [meadowTex, meadowMat]);

  useEffect(() => {
    return () => {
      ridgesMat.dispose();
      valleyMat.dispose();
      meadowMat.dispose();
      riverMat.dispose();
    };
  }, [ridgesMat, valleyMat, meadowMat, riverMat]);

  const ridgeMeshes = useMemo(
    () => (ridgesGroup && ridgesTex ? cloneMeshesWithMaterial(ridgesGroup, ridgesMat) : []),
    [ridgesGroup, ridgesTex, ridgesMat]
  );

  const ridgeWingMeshes = useMemo(
    () => (ridgesWings && ridgesTex ? cloneMeshesWithMaterial(ridgesWings, ridgesMat) : []),
    [ridgesWings, ridgesTex, ridgesMat]
  );

  const valleyMeshes = useMemo(
    () => (valleyGroup && valleyTex ? cloneMeshesWithMaterial(valleyGroup, valleyMat) : []),
    [valleyGroup, valleyTex, valleyMat]
  );

  const valleyWingMeshes = useMemo(
    () => (valleyWings && valleyTex ? cloneMeshesWithMaterial(valleyWings, valleyMat) : []),
    [valleyWings, valleyTex, valleyMat]
  );

  const riverMeshes = useMemo(
    () => (riverGroup ? cloneMeshesWithMaterial(riverGroup, riverMat) : []),
    [riverGroup, riverMat]
  );

  const meadowMeshes = useMemo(
    () => (meadowGroup && meadowTex ? cloneMeshesWithMaterial(meadowGroup, meadowMat) : []),
    [meadowGroup, meadowTex, meadowMat]
  );

  const meadowWingMeshes = useMemo(
    () => (meadowWings && meadowTex ? cloneMeshesWithMaterial(meadowWings, meadowMat) : []),
    [meadowWings, meadowTex, meadowMat]
  );

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    ridgesMat.uniforms.uTime.value = t;
    valleyMat.uniforms.uTime.value = t;
    riverMat.uniforms.uTime.value = t;
    riverMat.uniforms.uMotion.value = reducedMotion ? 0 : 1;
  });

  return (
    <group name="environment-meshes">
      {ridgeMeshes.map((m, i) => (
        <primitive key={`r-${i}`} object={m} />
      ))}
      {ridgeWingMeshes.map((m, i) => (
        <primitive key={`rw-${i}`} object={m} />
      ))}
      {valleyMeshes.map((m, i) => (
        <primitive key={`v-${i}`} object={m} />
      ))}
      {valleyWingMeshes.map((m, i) => (
        <primitive key={`vw-${i}`} object={m} />
      ))}
      {riverMeshes.map((m, i) => (
        <primitive key={`w-${i}`} object={m} />
      ))}
      {villageGroup && <primitive object={villageGroup} />}
      {meadowMeshes.map((m, i) => (
        <primitive key={`m-${i}`} object={m} />
      ))}
      {meadowWingMeshes.map((m, i) => (
        <primitive key={`mw-${i}`} object={m} />
      ))}
    </group>
  );
}
