export type QualityPreset = 'ultra' | 'high' | 'medium' | 'low';

export type RepeatMode = 'off' | 'all' | 'one';

export type LibraryTab = 'tracks' | 'favourites' | 'queue';

export type SleepTimerMinutes = 0 | 15 | 30 | 60 | 90;

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  duration: number;
  url: string;
  coverUrl: string;
  source: 'bundled' | 'local';
  /** Fingerprints a local file for deduplication and persistence references without copying audio bytes */
  fileKey?: string;
  fileName?: string;
  fileSize?: number;
  /** True when restored from localStorage after a reload — user must reselect the local file */
  needsRelink?: boolean;
  instrument?: string;
}

export interface LampPoint {
  p: [number, number, number];
  c: [number, number, number];
  s: number;
  kind: 'window' | 'street' | 'tower';
}

export interface SceneMeta {
  lamps: LampPoint[];
  riverCenter: [number, number, number][];
  towerSpire: [number, number, number];
  houseCount?: number;
  windowCount?: number;
  streetlightCount?: number;
}

export interface CameraPathData {
  duration: number;
  yfov: number;
  znear: number;
  zfar: number;
  times: number[];
  positions: [number, number, number][];
  rotations: [number, number, number, number][];
}

export interface GraphicsPresetConfig {
  id: QualityPreset;
  label: string;
  description: string;
  dprRange: [number, number];
  ridgeLod: 'ultra' | 'high' | 'medium' | 'low';
  valleyLod: 'ultra' | 'high' | 'medium' | 'low';
  riverLod: 'high' | 'low';
  meadowLod: 'high' | 'low';
  useLowTextures: boolean;
  pineRatio: number;
  stoneRatio: number;
  meadowRockRatio: number;
  grassRatio: number;
  flowerRatio: number;
  heroPineDetail: 0 | 1 | 2;
  starCount: number;
  fireflyCount: number;
  mistLayers: number;
  haloOpacity: number;
  antialias: boolean;
  shadowsEnabled: boolean;
}

export interface PerformanceStats {
  fps: number;
  frameMs: number;
  triangles: number;
  drawCalls: number;
  dpr: number;
  geometries: number;
  textures: number;
  activePreset: QualityPreset;
}

export interface LoadProgress {
  phase: string;
  progress: number; // 0..1
  ready: boolean;
  upgraded: boolean;
  error: string | null;
}

export interface ToastMessage {
  id: number;
  text: string;
  kind: 'info' | 'warn' | 'error';
}
