import { useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { GRAPHICS_PRESETS, PRESET_ORDER } from '../config/graphicsPresets';
import { useMuskanStore } from '../store/useMuskanStore';

/**
 * Measures real frame rates, triangle count, and draw calls.
 * Applies adaptive pixel ratio and automatic quality adjustment when autoQuality is enabled.
 */
export function PerformanceManager() {
  const { gl } = useThree();
  const sampleRef = useRef({
    frames: 0,
    elapsed: 0,
    lowFpsStreak: 0,
    highFpsStreak: 0,
    dpr: gl.getPixelRatio(),
  });

  useFrame((_, delta) => {
    const st = sampleRef.current;
    // Ignore giant tab-switch spikes
    if (delta > 0.5) return;
    st.frames += 1;
    st.elapsed += delta;

    if (st.elapsed >= 0.75) {
      const fps = Math.round(st.frames / st.elapsed);
      const frameMs = Number(((st.elapsed / st.frames) * 1000).toFixed(1));
      st.frames = 0;
      st.elapsed = 0;

      const store = useMuskanStore.getState();
      const preset = GRAPHICS_PRESETS[store.qualityPreset];
      const [minDpr, maxDpr] = preset.dprRange;
      const targetMax = Math.min(window.devicePixelRatio || 1, maxDpr);

      if (store.autoQuality) {
        if (fps < 34) {
          st.lowFpsStreak += 1;
          st.highFpsStreak = 0;
          if (st.dpr > minDpr + 0.05) {
            st.dpr = Math.max(minDpr, st.dpr - 0.15);
            gl.setPixelRatio(st.dpr);
          } else if (st.lowFpsStreak >= 4) {
            const idx = PRESET_ORDER.indexOf(store.qualityPreset);
            if (idx < PRESET_ORDER.length - 1) {
              const lower = PRESET_ORDER[idx + 1];
              store.setQualityPreset(lower, false);
              store.pushToast(`Adjusted quality to ${GRAPHICS_PRESETS[lower].label} for smoother playback.`, 'info');
              st.lowFpsStreak = 0;
            }
          }
        } else if (fps >= 55) {
          st.lowFpsStreak = 0;
          st.highFpsStreak += 1;
          if (st.dpr < targetMax - 0.05 && st.highFpsStreak >= 2) {
            st.dpr = Math.min(targetMax, st.dpr + 0.1);
            gl.setPixelRatio(st.dpr);
          }
        } else {
          st.lowFpsStreak = 0;
        }
      } else {
        st.dpr = targetMax;
        if (Math.abs(gl.getPixelRatio() - targetMax) > 0.05) {
          gl.setPixelRatio(targetMax);
        }
      }

      const info = gl.info;
      store.setPerfStats({
        fps,
        frameMs,
        triangles: info.render.triangles,
        drawCalls: info.render.calls,
        dpr: Number(gl.getPixelRatio().toFixed(2)),
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        activePreset: store.qualityPreset,
      });
    }
  });

  return null;
}
