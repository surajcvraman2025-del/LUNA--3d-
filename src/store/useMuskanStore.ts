import { create } from 'zustand';
import {
  LibraryTab,
  LoadProgress,
  PerformanceStats,
  QualityPreset,
  RepeatMode,
  SleepTimerMinutes,
  ToastMessage,
  Track,
} from '../types/muskan';
import { detectRecommendedPreset } from '../config/graphicsPresets';
import { assetUrl } from '../utils/assetUrl';

const STORAGE_KEY = 'muskan-state-v1';

export const BUNDLED_TRACKS: Track[] = [
  {
    id: 'bundled-stillwater',
    title: 'Stillwater',
    artist: 'Muskan Originals',
    album: 'Starlight Sessions',
    instrument: 'Quiet piano',
    duration: 48,
    url: assetUrl('audio/stillwater.wav'),
    coverUrl: assetUrl('covers/stillwater.svg'),
    source: 'bundled',
  },
  {
    id: 'bundled-blue-hour',
    title: 'Blue Hour',
    artist: 'Muskan Originals',
    album: 'Starlight Sessions',
    instrument: 'Ambient guitar',
    duration: 48,
    url: assetUrl('audio/blue-hour.wav'),
    coverUrl: assetUrl('covers/blue-hour.svg'),
    source: 'bundled',
  },
  {
    id: 'bundled-emberlight',
    title: 'Emberlight',
    artist: 'Muskan Originals',
    album: 'Starlight Sessions',
    instrument: 'Soft synthesizer',
    duration: 48,
    url: assetUrl('audio/emberlight.wav'),
    coverUrl: assetUrl('covers/emberlight.svg'),
    source: 'bundled',
  },
];

interface PersistedState {
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  favourites: string[];
  lastTrackId: string;
  lastPosition: number;
  qualityPreset: QualityPreset;
  autoQuality: boolean;
  stillCamera: boolean;
  windVolume: number;
  riverVolume: number;
  localTrackRefs: {
    id: string;
    title: string;
    artist: string;
    fileKey: string;
    fileName: string;
    fileSize: number;
    duration: number;
  }[];
}

function safeReadStorage(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

function safeWriteStorage(data: PersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Playback stays fully usable if localStorage is blocked or full
  }
}

const initialPref = safeReadStorage();
const restoredLocalTracks: Track[] = (initialPref.localTrackRefs ?? []).map((ref) => ({
  id: ref.id,
  title: ref.title,
  artist: ref.artist,
  fileKey: ref.fileKey,
  fileName: ref.fileName,
  fileSize: ref.fileSize,
  duration: ref.duration || 0,
  url: '',
  coverUrl: assetUrl('covers/stillwater.svg'),
  source: 'local',
  needsRelink: true,
}));

const initialTracks = [...BUNDLED_TRACKS, ...restoredLocalTracks];
const initialQueue = initialTracks.map((t) => t.id);
const initialTrackId = initialTracks.some((t) => t.id === initialPref.lastTrackId)
  ? (initialPref.lastTrackId as string)
  : BUNDLED_TRACKS[0].id;

const prefersReduced =
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export type ActivePanel = 'none' | 'library' | 'settings' | 'info';

let toastSeq = 1;

interface MuskanState {
  // Tracks & queue
  tracks: Track[];
  queue: string[];
  shuffleHistory: string[];
  currentTrackId: string;
  favourites: string[];

  // Playback
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;

  // Ambient & Sleep timer
  windVolume: number;
  riverVolume: number;
  sleepTimerMinutes: SleepTimerMinutes;
  sleepTimerEndAt: number | null;

  // Graphics & Camera
  qualityPreset: QualityPreset;
  autoQuality: boolean;
  stillCamera: boolean;
  reducedMotion: boolean;
  loadProgress: LoadProgress;
  perfStats: PerformanceStats;
  webglError: string | null;

  // UI state
  activePanel: ActivePanel;
  libraryTab: LibraryTab;
  uiVisible: boolean;
  isFullscreen: boolean;
  isDraggingFile: boolean;
  toasts: ToastMessage[];

  // Actions
  setCurrentTrack: (id: string, autoPlay?: boolean, seekTo?: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setTrackDuration: (id: string, d: number) => void;
  setVolume: (v: number) => void;
  toggleMute: () => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  toggleFavourite: (id: string) => void;
  addTracks: (newTracks: Track[]) => void;
  relinkTrack: (fileKey: string, url: string, meta?: Partial<Track>) => boolean;
  playNextInQueue: (id: string) => void;
  reorderQueue: (fromIdx: number, toIdx: number) => void;
  removeFromQueue: (id: string) => void;
  removeTrack: (id: string) => void;
  markShufflePlayed: (id: string) => void;
  resetShuffleHistory: (keepId?: string) => void;

  setWindVolume: (v: number) => void;
  setRiverVolume: (v: number) => void;
  setSleepTimer: (minutes: SleepTimerMinutes) => void;

  setQualityPreset: (preset: QualityPreset, manual?: boolean) => void;
  setAutoQuality: (auto: boolean) => void;
  setStillCamera: (still: boolean) => void;
  setReducedMotion: (rm: boolean) => void;
  setLoadProgress: (patch: Partial<LoadProgress>) => void;
  setPerfStats: (stats: PerformanceStats) => void;
  setWebglError: (err: string | null) => void;

  setActivePanel: (panel: ActivePanel) => void;
  togglePanel: (panel: Exclude<ActivePanel, 'none'>) => void;
  setLibraryTab: (tab: LibraryTab) => void;
  setUiVisible: (visible: boolean) => void;
  setIsFullscreen: (fs: boolean) => void;
  setIsDraggingFile: (dragging: boolean) => void;
  pushToast: (text: string, kind?: ToastMessage['kind']) => void;
  dismissToast: (id: number) => void;

  persist: () => void;
}

export const useMuskanStore = create<MuskanState>((set, get) => {
  const persist = () => {
    const s = get();
    safeWriteStorage({
      volume: s.volume,
      muted: s.muted,
      repeat: s.repeat,
      shuffle: s.shuffle,
      favourites: s.favourites,
      lastTrackId: s.currentTrackId,
      lastPosition: s.currentTime,
      qualityPreset: s.qualityPreset,
      autoQuality: s.autoQuality,
      stillCamera: s.stillCamera,
      windVolume: s.windVolume,
      riverVolume: s.riverVolume,
      localTrackRefs: s.tracks
        .filter((t) => t.source === 'local' && t.fileKey)
        .map((t) => ({
          id: t.id,
          title: t.title,
          artist: t.artist,
          fileKey: t.fileKey as string,
          fileName: t.fileName ?? t.title,
          fileSize: t.fileSize ?? 0,
          duration: t.duration,
        })),
    });
  };

  return {
    tracks: initialTracks,
    queue: initialQueue,
    shuffleHistory: [initialTrackId],
    currentTrackId: initialTrackId,
    favourites: initialPref.favourites ?? [],

    isPlaying: false, // Always restore paused per project plan
    currentTime: initialPref.lastPosition ?? 0,
    duration: initialTracks.find((t) => t.id === initialTrackId)?.duration ?? 48,
    volume: typeof initialPref.volume === 'number' ? Math.max(0, Math.min(1, initialPref.volume)) : 0.7,
    muted: initialPref.muted ?? false,
    repeat: initialPref.repeat ?? 'off',
    shuffle: initialPref.shuffle ?? false,

    // Ambient nature sounds always start silent per specification
    windVolume: 0,
    riverVolume: 0,
    sleepTimerMinutes: 0,
    sleepTimerEndAt: null,

    qualityPreset: initialPref.qualityPreset ?? detectRecommendedPreset(),
    autoQuality: initialPref.autoQuality ?? true,
    stillCamera: initialPref.stillCamera ?? false,
    reducedMotion: prefersReduced,
    loadProgress: { phase: 'Preparing mountaintop scene…', progress: 0.05, ready: false, upgraded: false, error: null },
    perfStats: {
      fps: 0,
      frameMs: 0,
      triangles: 0,
      drawCalls: 0,
      dpr: 1,
      geometries: 0,
      textures: 0,
      activePreset: initialPref.qualityPreset ?? detectRecommendedPreset(),
    },
    webglError: null,

    activePanel: 'none',
    libraryTab: 'tracks',
    uiVisible: true,
    isFullscreen: false,
    isDraggingFile: false,
    toasts: [],

    setCurrentTrack: (id, autoPlay, seekTo) => {
      const t = get().tracks.find((x) => x.id === id);
      if (!t) return;
      set((s) => ({
        currentTrackId: id,
        currentTime: seekTo ?? 0,
        duration: t.duration || 0,
        isPlaying: autoPlay !== undefined ? autoPlay : s.isPlaying,
        queue: s.queue.includes(id) ? s.queue : [...s.queue, id],
      }));
      persist();
    },

    setIsPlaying: (isPlaying) => set({ isPlaying }),
    setCurrentTime: (currentTime) => set({ currentTime }),
    setDuration: (duration) => set({ duration }),
    setTrackDuration: (id, duration) => {
      set((s) => ({
        tracks: s.tracks.map((t) => (t.id === id ? { ...t, duration } : t)),
        duration: s.currentTrackId === id ? duration : s.duration,
      }));
    },

    setVolume: (v) => {
      const clamped = Math.max(0, Math.min(1, v));
      set({ volume: clamped, muted: clamped === 0 ? true : false });
      persist();
    },

    toggleMute: () => {
      set((s) => ({ muted: !s.muted }));
      persist();
    },

    cycleRepeat: () => {
      set((s) => {
        const order: RepeatMode[] = ['off', 'all', 'one'];
        return { repeat: order[(order.indexOf(s.repeat) + 1) % order.length] };
      });
      persist();
    },

    toggleShuffle: () => {
      set((s) => ({
        shuffle: !s.shuffle,
        shuffleHistory: !s.shuffle ? [s.currentTrackId] : [],
      }));
      persist();
    },

    toggleFavourite: (id) => {
      set((s) => ({
        favourites: s.favourites.includes(id)
          ? s.favourites.filter((f) => f !== id)
          : [...s.favourites, id],
      }));
      persist();
    },

    addTracks: (newTracks) => {
      if (newTracks.length === 0) return;
      set((s) => ({
        tracks: [...s.tracks, ...newTracks],
        queue: [...s.queue, ...newTracks.map((t) => t.id)],
      }));
      persist();
    },

    relinkTrack: (fileKey, url, meta) => {
      const existing = get().tracks.find((t) => t.fileKey === fileKey && t.needsRelink);
      if (!existing) return false;
      set((s) => ({
        tracks: s.tracks.map((t) =>
          t.id === existing.id
            ? {
                ...t,
                url,
                needsRelink: false,
                title: meta?.title || t.title,
                artist: meta?.artist || t.artist,
                coverUrl: meta?.coverUrl || t.coverUrl,
                duration: meta?.duration || t.duration,
              }
            : t
        ),
      }));
      persist();
      return true;
    },

    playNextInQueue: (id) => {
      set((s) => {
        const filtered = s.queue.filter((qid) => qid !== id);
        const curIdx = filtered.indexOf(s.currentTrackId);
        const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
        filtered.splice(insertAt, 0, id);
        return { queue: filtered };
      });
    },

    reorderQueue: (fromIdx, toIdx) => {
      set((s) => {
        if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0 || fromIdx >= s.queue.length || toIdx >= s.queue.length) {
          return s;
        }
        const next = [...s.queue];
        const [item] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, item);
        return { queue: next };
      });
    },

    removeFromQueue: (id) => {
      set((s) => {
        const next = s.queue.filter((qid) => qid !== id);
        return { queue: next.length > 0 ? next : s.queue };
      });
    },

    removeTrack: (id) => {
      const t = get().tracks.find((x) => x.id === id);
      if (!t || t.source === 'bundled') return;
      if (t.url.startsWith('blob:')) {
        URL.revokeObjectURL(t.url);
      }
      set((s) => {
        const tracks = s.tracks.filter((x) => x.id !== id);
        const queue = s.queue.filter((qid) => qid !== id);
        const favourites = s.favourites.filter((fid) => fid !== id);
        const currentTrackId = s.currentTrackId === id ? (queue[0] ?? BUNDLED_TRACKS[0].id) : s.currentTrackId;
        return { tracks, queue, favourites, currentTrackId };
      });
      persist();
    },

    markShufflePlayed: (id) => {
      set((s) => ({
        shuffleHistory: s.shuffleHistory.includes(id) ? s.shuffleHistory : [...s.shuffleHistory, id],
      }));
    },

    resetShuffleHistory: (keepId) => {
      set({ shuffleHistory: keepId ? [keepId] : [] });
    },

    setWindVolume: (v) => set({ windVolume: Math.max(0, Math.min(1, v)) }),
    setRiverVolume: (v) => set({ riverVolume: Math.max(0, Math.min(1, v)) }),

    setSleepTimer: (minutes) => {
      set({
        sleepTimerMinutes: minutes,
        sleepTimerEndAt: minutes > 0 ? Date.now() + minutes * 60 * 1000 : null,
      });
    },

    setQualityPreset: (qualityPreset, manual = true) => {
      set((s) => ({
        qualityPreset,
        autoQuality: manual ? false : s.autoQuality,
        perfStats: { ...s.perfStats, activePreset: qualityPreset },
      }));
      persist();
    },

    setAutoQuality: (autoQuality) => {
      set({ autoQuality });
      persist();
    },

    setStillCamera: (stillCamera) => {
      set({ stillCamera });
      persist();
    },

    setReducedMotion: (reducedMotion) => set({ reducedMotion }),

    setLoadProgress: (patch) => set((s) => ({ loadProgress: { ...s.loadProgress, ...patch } })),
    setPerfStats: (perfStats) => set({ perfStats }),
    setWebglError: (webglError) => set({ webglError }),

    setActivePanel: (activePanel) => set({ activePanel, uiVisible: true }),
    togglePanel: (panel) => set((s) => ({ activePanel: s.activePanel === panel ? 'none' : panel, uiVisible: true })),
    setLibraryTab: (libraryTab) => set({ libraryTab }),
    setUiVisible: (uiVisible) => set({ uiVisible }),
    setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
    setIsDraggingFile: (isDraggingFile) => set({ isDraggingFile }),

    pushToast: (text, kind = 'info') => {
      const id = toastSeq++;
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, kind }] }));
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 4500);
    },

    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

    persist,
  };
});
