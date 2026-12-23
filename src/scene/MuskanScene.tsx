import { Component, ErrorInfo, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { GRAPHICS_PRESETS } from '../config/graphicsPresets';
import { useMuskanStore } from '../store/useMuskanStore';
import {
  InstanceBuffer,
  loadCameraPath,
  loadGlbCached,
  loadInstanceBin,
  loadSceneMeta,
  loadTextureCached,
} from './assetLoader';
import { AtmosphereEffects } from './AtmosphereEffects';
import { EnvironmentMeshes } from './EnvironmentMeshes';
import { FoliageAndRocks } from './FoliageAndRocks';
import { HybridCameraController } from './HybridCameraController';
import { PerformanceManager } from './PerformanceManager';
import { SkySystem } from './SkySystem';
import { SceneMeta } from '../types/muskan';
import { assetUrl } from '../utils/assetUrl';

interface SceneAssetsState {
  village: THREE.Group | null;
  ridges: THREE.Group | null;
  ridgesWings: THREE.Group | null;
  valley: THREE.Group | null;
  valleyWings: THREE.Group | null;
  river: THREE.Group | null;
  meadow: THREE.Group | null;
  meadowWings: THREE.Group | null;
  skyTex: THREE.Texture | null;
  ridgesTex: THREE.Texture | null;
  valleyTex: THREE.Texture | null;
  meadowTex: THREE.Texture | null;
  pines: InstanceBuffer | null;
  stones: InstanceBuffer | null;
  meadowRocks: InstanceBuffer | null;
  grass: InstanceBuffer | null;
  wildflowers: InstanceBuffer | null;
  meta: SceneMeta | null;
  baseFovDeg: number;
}

class SceneErrorBoundary extends Component<{ children: ReactNode; onError: (msg: string) => void }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: Error, _info: ErrorInfo) {
    this.props.onError(err.message || '3D scene failed to render.');
  }
  render() {
    return this.state.hasError ? null : this.props.children;
  }
}

function SceneContent() {
  const qualityPreset = useMuskanStore((s) => s.qualityPreset);
  const stillCamera = useMuskanStore((s) => s.stillCamera);
  const reducedMotion = useMuskanStore((s) => s.reducedMotion);
  const setLoadProgress = useMuskanStore((s) => s.setLoadProgress);
  const preset = GRAPHICS_PRESETS[qualityPreset];
  const meteorGlanceRef = useRef(0);

  const [assets, setAssets] = useState<SceneAssetsState>({
    village: null,
    ridges: null,
    ridgesWings: null,
    valley: null,
    valleyWings: null,
    river: null,
    meadow: null,
    meadowWings: null,
    skyTex: null,
    ridgesTex: null,
    valleyTex: null,
    meadowTex: null,
    pines: null,
    stones: null,
    meadowRocks: null,
    grass: null,
    wildflowers: null,
    meta: null,
    baseFovDeg: 48.725,
  });

  // Progressive Phase 1: fast core scene (low LOD preview + sky preview + village + camera)
  useEffect(() => {
    let cancelled = false;
    async function loadCore() {
      try {
        setLoadProgress({ phase: 'Loading night sky and camera…', progress: 0.12 });
        const [skyPrev, meta, camPath, rTexLow, vTexLow, mTex] = await Promise.all([
          loadTextureCached(assetUrl('assets/textures/sky_starfield_preview.webp'), true, false),
          loadSceneMeta(),
          loadCameraPath(),
          loadTextureCached(assetUrl('assets/textures/ridges_color_low.webp'), true, false),
          loadTextureCached(assetUrl('assets/textures/valley_color_low.webp'), true, false),
          loadTextureCached(assetUrl('assets/textures/meadow_color.webp'), true, false),
        ]);
        if (cancelled) return;
        const fovDeg = (camPath.yfov * 180) / Math.PI;
        setAssets((prev) => ({
          ...prev,
          skyTex: skyPrev,
          ridgesTex: rTexLow,
          valleyTex: vTexLow,
          meadowTex: mTex,
          meta,
          baseFovDeg: fovDeg,
        }));
        setLoadProgress({ phase: 'Loading alpine terrain and village…', progress: 0.36 });

        const [ridgesLow, ridgesWings, valleyLow, valleyWings, riverLow, meadowLow, meadowWings, village] = await Promise.all([
          loadGlbCached(assetUrl('assets/ridges_low.glb')),
          loadGlbCached(assetUrl('assets/ridges_wings.glb')),
          loadGlbCached(assetUrl('assets/valley_low.glb')),
          loadGlbCached(assetUrl('assets/valley_wings.glb')),
          loadGlbCached(assetUrl('assets/river_low.glb')),
          loadGlbCached(assetUrl('assets/meadow_low.glb')),
          loadGlbCached(assetUrl('assets/meadow_wings.glb')),
          loadGlbCached(assetUrl('assets/village.glb')),
        ]);
        if (cancelled) return;
        setAssets((prev) => ({
          ...prev,
          ridges: ridgesLow,
          ridgesWings,
          valley: valleyLow,
          valleyWings,
          river: riverLow,
          meadow: meadowLow,
          meadowWings,
          village,
        }));
        setLoadProgress({ phase: 'Placing forests, stones, and wildflowers…', progress: 0.68, ready: true });

        const [pines, stones, meadowRocks, grass, wildflowers] = await Promise.all([
          loadInstanceBin(assetUrl('assets/instances/pines.bin')),
          loadInstanceBin(assetUrl('assets/instances/stones.bin')),
          loadInstanceBin(assetUrl('assets/instances/meadow_rocks.bin')),
          loadInstanceBin(assetUrl('assets/instances/grass.bin')),
          loadInstanceBin(assetUrl('assets/instances/wildflowers.bin')),
        ]);
        if (cancelled) return;
        setAssets((prev) => ({
          ...prev,
          pines,
          stones,
          meadowRocks,
          grass,
          wildflowers,
        }));
        setLoadProgress({ phase: 'Refining moonlight sky and terrain…', progress: 0.88, ready: true });

        // High-res sky texture upgrade
        const skyFull = await loadTextureCached(assetUrl('assets/textures/sky_starfield.webp'), true, false);
        if (cancelled) return;
        setAssets((prev) => ({ ...prev, skyTex: skyFull }));
        setLoadProgress({ phase: 'Ready', progress: 1.0, ready: true, upgraded: true });
      } catch (err) {
        if (!cancelled) {
          setLoadProgress({
            error: err instanceof Error ? err.message : 'Unable to load 3D scene assets.',
            phase: 'Error',
          });
        }
      }
    }
    loadCore();
    return () => {
      cancelled = true;
    };
  }, [setLoadProgress]);

  // Progressive Phase 2: upgrade/switch LOD meshes & textures whenever quality preset changes
  useEffect(() => {
    let cancelled = false;
    async function syncPresetLods() {
      try {
        const rTexUrl = assetUrl(
          preset.useLowTextures
            ? 'assets/textures/ridges_color_low.webp'
            : 'assets/textures/ridges_color.webp'
        );
        const vTexUrl = assetUrl(
          preset.useLowTextures
            ? 'assets/textures/valley_color_low.webp'
            : 'assets/textures/valley_color.webp'
        );
        const [ridges, valley, river, meadow, ridgesTex, valleyTex] = await Promise.all([
          loadGlbCached(assetUrl(`assets/ridges_${preset.ridgeLod}.glb`)),
          loadGlbCached(assetUrl(`assets/valley_${preset.valleyLod}.glb`)),
          loadGlbCached(assetUrl(`assets/river_${preset.riverLod}.glb`)),
          loadGlbCached(assetUrl(`assets/meadow_${preset.meadowLod}.glb`)),
          loadTextureCached(rTexUrl, true, false),
          loadTextureCached(vTexUrl, true, false),
        ]);
        if (!cancelled) {
          setAssets((prev) => ({ ...prev, ridges, valley, river, meadow, ridgesTex, valleyTex }));
        }
      } catch {
        // Keep currently loaded LODs gracefully if upgrade fails
      }
    }
    syncPresetLods();
    return () => {
      cancelled = true;
    };
  }, [preset.ridgeLod, preset.valleyLod, preset.riverLod, preset.meadowLod, preset.useLowTextures]);

  const onMeteorArc = useCallback((active: boolean, elevOffset: number) => {
    meteorGlanceRef.current = active ? elevOffset : 0;
  }, []);

  return (
    <>
      <color attach="background" args={['#060d1f']} />
      <SkySystem
        skyTexture={assets.skyTex}
        starCount={preset.starCount}
        reducedMotion={reducedMotion}
        onMeteorArc={onMeteorArc}
      />
      <EnvironmentMeshes
        ridgesGroup={assets.ridges}
        ridgesWings={assets.ridgesWings}
        ridgesTex={assets.ridgesTex}
        valleyGroup={assets.valley}
        valleyWings={assets.valleyWings}
        valleyTex={assets.valleyTex}
        villageGroup={assets.village}
        riverGroup={assets.river}
        meadowGroup={assets.meadow}
        meadowWings={assets.meadowWings}
        meadowTex={assets.meadowTex}
        reducedMotion={reducedMotion}
      />
      <FoliageAndRocks
        pines={assets.pines}
        stones={assets.stones}
        meadowRocks={assets.meadowRocks}
        grass={assets.grass}
        wildflowers={assets.wildflowers}
        pineRatio={preset.pineRatio}
        stoneRatio={preset.stoneRatio}
        meadowRockRatio={preset.meadowRockRatio}
        grassRatio={preset.grassRatio}
        flowerRatio={preset.flowerRatio}
        heroPineDetail={preset.heroPineDetail}
        reducedMotion={reducedMotion}
      />
      <AtmosphereEffects
        lamps={assets.meta?.lamps ?? []}
        fireflyCount={preset.fireflyCount}
        mistLayers={preset.mistLayers}
        haloOpacity={preset.haloOpacity}
        reducedMotion={reducedMotion}
      />
      <HybridCameraController
        stillCamera={stillCamera}
        reducedMotion={reducedMotion}
        meteorGlanceRef={meteorGlanceRef}
        baseFovDeg={assets.baseFovDeg}
      />
      <PerformanceManager />
    </>
  );
}

export function MuskanScene() {
  const qualityPreset = useMuskanStore((s) => s.qualityPreset);
  const setWebglError = useMuskanStore((s) => s.setWebglError);
  const preset = GRAPHICS_PRESETS[qualityPreset];
  const [canvasKey] = useState(0);

  return (
    <div className="scene-container" aria-label="Interactive 3D nighttime mountain village scene">
      <SceneErrorBoundary onError={(msg) => setWebglError(msg)}>
        <Canvas
          key={canvasKey}
          dpr={preset.dprRange}
          gl={{
            antialias: preset.antialias,
            powerPreference: 'high-performance',
            toneMapping: THREE.NoToneMapping,
            outputColorSpace: THREE.SRGBColorSpace,
            preserveDrawingBuffer: false,
            failIfMajorPerformanceCaveat: false,
          }}
          camera={{ position: [-0.902, 93.973, -0.29], fov: 48.725, near: 0.25, far: 14000 }}
          onCreated={({ gl }) => {
            if (!gl.capabilities.isWebGL2) {
              // WebGL 1 still renders most effects, warn gently only if context fails
              console.warn('WebGL 2 unavailable; running in fallback mode.');
            }
            const onLost = (e: Event) => {
              e.preventDefault();
              setWebglError('WebGL rendering context was lost. Please reload or lower graphics quality.');
            };
            const onRestored = () => {
              setWebglError(null);
            };
            gl.domElement.addEventListener('webglcontextlost', onLost, false);
            gl.domElement.addEventListener('webglcontextrestored', onRestored, false);
          }}
        >
          <SceneContent />
        </Canvas>
      </SceneErrorBoundary>
    </div>
  );
}
