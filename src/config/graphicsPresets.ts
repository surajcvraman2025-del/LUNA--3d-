import { GraphicsPresetConfig, QualityPreset } from '../types/muskan';

export const GRAPHICS_PRESETS: Record<QualityPreset, GraphicsPresetConfig> = {
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    description: 'Full detail terrain, dense alpine forest, rich foliage and mist.',
    dprRange: [1.0, 1.75],
    ridgeLod: 'ultra',
    valleyLod: 'ultra',
    riverLod: 'high',
    meadowLod: 'high',
    useLowTextures: false,
    pineRatio: 1.0,
    stoneRatio: 1.0,
    meadowRockRatio: 1.0,
    grassRatio: 1.0,
    flowerRatio: 1.0,
    heroPineDetail: 2,
    starCount: 3800,
    fireflyCount: 68,
    mistLayers: 5,
    haloOpacity: 1.0,
    antialias: true,
    shadowsEnabled: true,
  },
  high: {
    id: 'high',
    label: 'High',
    description: 'Balanced cinematic fidelity and smooth 60 FPS on desktops.',
    dprRange: [1.0, 1.5],
    ridgeLod: 'high',
    valleyLod: 'high',
    riverLod: 'high',
    meadowLod: 'high',
    useLowTextures: false,
    pineRatio: 0.72,
    stoneRatio: 0.8,
    meadowRockRatio: 0.8,
    grassRatio: 0.78,
    flowerRatio: 1.0,
    heroPineDetail: 1,
    starCount: 2800,
    fireflyCount: 56,
    mistLayers: 4,
    haloOpacity: 0.95,
    antialias: true,
    shadowsEnabled: false,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    description: 'Optimized for ordinary laptops and integrated graphics.',
    dprRange: [0.85, 1.25],
    ridgeLod: 'medium',
    valleyLod: 'medium',
    riverLod: 'low',
    meadowLod: 'low',
    useLowTextures: false,
    pineRatio: 0.45,
    stoneRatio: 0.55,
    meadowRockRatio: 0.55,
    grassRatio: 0.5,
    flowerRatio: 0.8,
    heroPineDetail: 1,
    starCount: 1800,
    fireflyCount: 40,
    mistLayers: 3,
    haloOpacity: 0.85,
    antialias: true,
    shadowsEnabled: false,
  },
  low: {
    id: 'low',
    label: 'Low',
    description: 'Lightweight geometry for older hardware and battery saving.',
    dprRange: [0.75, 1.0],
    ridgeLod: 'low',
    valleyLod: 'low',
    riverLod: 'low',
    meadowLod: 'low',
    useLowTextures: true,
    pineRatio: 0.24,
    stoneRatio: 0.35,
    meadowRockRatio: 0.35,
    grassRatio: 0.28,
    flowerRatio: 0.55,
    heroPineDetail: 0,
    starCount: 1100,
    fireflyCount: 26,
    mistLayers: 2,
    haloOpacity: 0.75,
    antialias: false,
    shadowsEnabled: false,
  },
};

export const PRESET_ORDER: QualityPreset[] = ['ultra', 'high', 'medium', 'low'];

export function detectRecommendedPreset(): QualityPreset {
  if (typeof window === 'undefined') return 'high';
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = nav.deviceMemory ?? 8;
  const cores = navigator.hardwareConcurrency ?? 8;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 768;
  if (isMobile || mem <= 2) return 'low';
  if (mem <= 4 || cores <= 4) return 'medium';
  return 'high';
}
