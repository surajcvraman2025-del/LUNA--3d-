import { useCallback, useEffect, useRef } from 'react';
import { audioEngine } from './audio/audioEngine';
import {
  cleanFileTitle,
  extractAudioMetadata,
  isSupportedAudioFile,
  probeAudioDuration,
} from './audio/metadataExtractor';
import { HeaderBar } from './components/HeaderBar';
import { InfoPanel } from './components/InfoPanel';
import { LibraryDrawer } from './components/LibraryDrawer';
import { LoadingOverlay } from './components/LoadingOverlay';
import { PlayerBar } from './components/PlayerBar';
import { SettingsPanel } from './components/SettingsPanel';
import { WebGLFallback } from './components/WebGLFallback';
import { MuskanScene } from './scene/MuskanScene';
import { useMuskanStore } from './store/useMuskanStore';
import { Track } from './types/muskan';
import { assetUrl } from './utils/assetUrl';

function isFormControlFocused(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

export default function App() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const idleTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef(0);

  const webglError = useMuskanStore((s) => s.webglError);
  const uiVisible = useMuskanStore((s) => s.uiVisible);
  const isPlaying = useMuskanStore((s) => s.isPlaying);
  const isDraggingFile = useMuskanStore((s) => s.isDraggingFile);
  const activePanel = useMuskanStore((s) => s.activePanel);
  const toasts = useMuskanStore((s) => s.toasts);
  const dismissToast = useMuskanStore((s) => s.dismissToast);
  const loadProgress = useMuskanStore((s) => s.loadProgress);

  const wakeUi = useCallback(() => {
    const store = useMuskanStore.getState();
    if (!store.uiVisible) {
      store.setUiVisible(true);
    }
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
    }
    idleTimerRef.current = window.setTimeout(() => {
      const s = useMuskanStore.getState();
      const focused = document.activeElement;
      const controlFocused =
        focused instanceof HTMLElement &&
        (focused.tagName === 'BUTTON' || focused.tagName === 'INPUT' || focused.tagName === 'SELECT');
      if (s.isPlaying && s.activePanel === 'none' && !controlFocused) {
        s.setUiVisible(false);
      }
    }, 4000);
  }, []);

  // Re-arm quiet-UI timer whenever playback or panel state changes
  useEffect(() => {
    wakeUi();
    return () => {
      if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    };
  }, [isPlaying, activePanel, wakeUi]);

  // Select and optionally play a track
  const playTrackById = useCallback(
    async (id: string, autoPlay: boolean, seekTo = 0) => {
      const store = useMuskanStore.getState();
      const track = store.tracks.find((t) => t.id === id);
      if (!track) return;
      if (track.needsRelink || !track.url) {
        store.pushToast(`Please reselect “${track.fileName ?? track.title}” from your device.`, 'info');
        fileInputRef.current?.click();
        return;
      }
      store.setCurrentTrack(id, false, seekTo);
      if (store.shuffle) {
        store.markShufflePlayed(id);
      }
      audioEngine.load(track.url, seekTo);
      if (autoPlay) {
        const ok = await audioEngine.play();
        if (ok) {
          store.setIsPlaying(true);
        } else {
          store.pushToast('Audio playback could not start. Click play to try again.', 'warn');
        }
      }
      wakeUi();
    },
    [wakeUi]
  );

  const handleTogglePlay = useCallback(async () => {
    const store = useMuskanStore.getState();
    const track = store.tracks.find((t) => t.id === store.currentTrackId);
    if (!track) return;
    if (track.needsRelink || !track.url) {
      store.pushToast(`Please reselect “${track.fileName ?? track.title}” from your device.`, 'info');
      fileInputRef.current?.click();
      return;
    }
    if (audioEngine.element.paused) {
      audioEngine.load(track.url, store.currentTime);
      const ok = await audioEngine.play();
      if (ok) {
        store.setIsPlaying(true);
      } else {
        store.pushToast('Unable to play this audio file in your browser.', 'error');
      }
    } else {
      audioEngine.pause();
      store.setIsPlaying(false);
    }
    wakeUi();
  }, [wakeUi]);

  const handleNext = useCallback(
    (autoTriggered = false) => {
      const store = useMuskanStore.getState();
      const playableQueue = store.queue.filter((id) => {
        const t = store.tracks.find((x) => x.id === id);
        return t && !t.needsRelink;
      });
      if (playableQueue.length === 0) return;

      if (store.repeat === 'one' && autoTriggered) {
        audioEngine.seek(0);
        audioEngine.play().catch(() => {});
        return;
      }

      if (store.shuffle) {
        const remaining = playableQueue.filter((id) => !store.shuffleHistory.includes(id));
        if (remaining.length === 0) {
          if (store.repeat === 'off' && autoTriggered) {
            audioEngine.pause();
            store.setIsPlaying(false);
            return;
          }
          store.resetShuffleHistory();
          const pool = playableQueue.filter((id) => id !== store.currentTrackId);
          const pick = pool[Math.floor(Math.random() * pool.length)] ?? playableQueue[0];
          playTrackById(pick, true, 0);
          return;
        }
        const pick = remaining[Math.floor(Math.random() * remaining.length)];
        playTrackById(pick, true, 0);
        return;
      }

      const idx = playableQueue.indexOf(store.currentTrackId);
      const isLast = idx >= playableQueue.length - 1;
      if (isLast && store.repeat === 'off' && autoTriggered) {
        audioEngine.pause();
        store.setIsPlaying(false);
        return;
      }
      const nextId = playableQueue[(idx + 1) % playableQueue.length];
      playTrackById(nextId, true, 0);
    },
    [playTrackById]
  );

  const handlePrev = useCallback(() => {
    const store = useMuskanStore.getState();
    if (audioEngine.element.currentTime > 3) {
      audioEngine.seek(0);
      store.setCurrentTime(0);
      wakeUi();
      return;
    }
    const playableQueue = store.queue.filter((id) => {
      const t = store.tracks.find((x) => x.id === id);
      return t && !t.needsRelink;
    });
    if (playableQueue.length === 0) return;
    const idx = playableQueue.indexOf(store.currentTrackId);
    const prevId = playableQueue[(idx - 1 + playableQueue.length) % playableQueue.length];
    playTrackById(prevId, store.isPlaying || true, 0);
  }, [playTrackById, wakeUi]);

  const handleSeek = useCallback(
    (time: number) => {
      audioEngine.seek(time);
      useMuskanStore.getState().setCurrentTime(time);
      useMuskanStore.getState().persist();
      wakeUi();
    },
    [wakeUi]
  );

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      useMuskanStore.getState().pushToast('Fullscreen is unavailable in this window.', 'warn');
    }
    wakeUi();
  }, [wakeUi]);

  // Add local audio files purely on-device (metadata + artwork extracted locally)
  const ingestFiles = useCallback(async (files: FileList | File[]) => {
    const store = useMuskanStore.getState();
    const list = Array.from(files);
    if (list.length === 0) return;

    const added: Track[] = [];
    const skippedUnsupported: string[] = [];
    let relinked = 0;
    let duplicates = 0;

    for (const file of list) {
      if (!isSupportedAudioFile(file)) {
        skippedUnsupported.push(file.name);
        continue;
      }
      const fileKey = `${file.name}::${file.size}`;
      const existing = useMuskanStore.getState().tracks.find((t) => t.fileKey === fileKey);
      if (existing && !existing.needsRelink) {
        duplicates++;
        continue;
      }

      const url = URL.createObjectURL(file);
      const [meta, dur] = await Promise.all([extractAudioMetadata(file), probeAudioDuration(url)]);
      if (dur === 0 && file.size > 0 && !file.type.startsWith('audio/')) {
        URL.revokeObjectURL(url);
        skippedUnsupported.push(file.name);
        continue;
      }

      if (existing && existing.needsRelink) {
        useMuskanStore.getState().relinkTrack(fileKey, url, {
          title: meta.title || cleanFileTitle(file.name),
          artist: meta.artist || 'Local file',
          coverUrl: meta.coverUrl,
          duration: dur,
        });
        relinked++;
      } else {
        added.push({
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          title: meta.title || cleanFileTitle(file.name),
          artist: meta.artist || 'Local file',
          album: meta.album,
          duration: dur,
          url,
          coverUrl: meta.coverUrl || assetUrl('covers/blue-hour.svg'),
          source: 'local',
          fileKey,
          fileName: file.name,
          fileSize: file.size,
        });
      }
    }

    if (added.length > 0) {
      store.addTracks(added);
      store.pushToast(
        added.length === 1
          ? `Added “${added[0].title}” to your library.`
          : `Added ${added.length} tracks to your library.`,
        'info'
      );
    }
    if (relinked > 0) {
      store.pushToast(`Restored ${relinked} local ${relinked === 1 ? 'track' : 'tracks'}.`, 'info');
    }
    if (duplicates > 0 && added.length === 0 && relinked === 0) {
      store.pushToast(`Skipped ${duplicates} duplicate ${duplicates === 1 ? 'file' : 'files'}.`, 'info');
    }
    if (skippedUnsupported.length > 0) {
      store.pushToast(
        `Could not play: ${skippedUnsupported.slice(0, 2).join(', ')}${skippedUnsupported.length > 2 ? '…' : ''}`,
        'warn'
      );
    }
  }, []);

  // Wire HTMLAudioElement events & restore last track paused
  useEffect(() => {
    const store = useMuskanStore.getState();
    const initialTrack = store.tracks.find((t) => t.id === store.currentTrackId);
    if (initialTrack && initialTrack.url && !initialTrack.needsRelink) {
      audioEngine.load(initialTrack.url, store.currentTime);
    }
    audioEngine.setVolume(store.volume);
    audioEngine.setMuted(store.muted);

    const el = audioEngine.element;
    let lastPersist = 0;

    const onTimeUpdate = () => {
      const s = useMuskanStore.getState();
      s.setCurrentTime(el.currentTime);
      const now = performance.now();
      if (now - lastPersist > 2500) {
        lastPersist = now;
        s.persist();
      }
    };
    const onDuration = () => {
      if (Number.isFinite(el.duration) && el.duration > 0) {
        const s = useMuskanStore.getState();
        s.setTrackDuration(s.currentTrackId, el.duration);
      }
    };
    const onEnded = () => handleNext(true);
    const onPlay = () => useMuskanStore.getState().setIsPlaying(true);
    const onPause = () => useMuskanStore.getState().setIsPlaying(false);
    const onError = () => {
      const s = useMuskanStore.getState();
      s.setIsPlaying(false);
      if (el.src) {
        s.pushToast('This audio file could not be decoded by your browser.', 'error');
      }
    };

    el.addEventListener('timeupdate', onTimeUpdate);
    el.addEventListener('loadedmetadata', onDuration);
    el.addEventListener('ended', onEnded);
    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('error', onError);

    return () => {
      el.removeEventListener('timeupdate', onTimeUpdate);
      el.removeEventListener('loadedmetadata', onDuration);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('error', onError);
    };
  }, [handleNext]);

  // Keep AudioEngine synced to volume / mute / ambient sound store changes
  useEffect(() => {
    const unsub = useMuskanStore.subscribe((state, prev) => {
      if (state.volume !== prev.volume) audioEngine.setVolume(state.volume);
      if (state.muted !== prev.muted) audioEngine.setMuted(state.muted);
      if (state.windVolume !== prev.windVolume) audioEngine.setWindVolume(state.windVolume);
      if (state.riverVolume !== prev.riverVolume) audioEngine.setRiverVolume(state.riverVolume);
    });
    return unsub;
  }, []);

  // Sleep timer with smooth 30-second audio fade-out
  useEffect(() => {
    const id = window.setInterval(() => {
      const store = useMuskanStore.getState();
      if (!store.sleepTimerEndAt) {
        audioEngine.setFadeMultiplier(1.0);
        return;
      }
      const remaining = store.sleepTimerEndAt - Date.now();
      if (remaining <= 0) {
        audioEngine.pause();
        audioEngine.setFadeMultiplier(1.0);
        store.setIsPlaying(false);
        store.setWindVolume(0);
        store.setRiverVolume(0);
        store.setSleepTimer(0);
        store.pushToast('Sleep timer finished. Good night.', 'info');
      } else if (remaining <= 30_000) {
        audioEngine.setFadeMultiplier(remaining / 30_000);
      } else {
        audioEngine.setFadeMultiplier(1.0);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, []);

  // System reduced-motion & fullscreen listeners
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMq = () => useMuskanStore.getState().setReducedMotion(mq.matches);
    mq.addEventListener('change', onMq);

    const onFs = () => useMuskanStore.getState().setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      mq.removeEventListener('change', onMq);
      document.removeEventListener('fullscreenchange', onFs);
    };
  }, []);

  // Global keyboard shortcuts (never overriding focused form controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      wakeUi();
      const store = useMuskanStore.getState();

      if (e.key === 'Escape') {
        if (store.activePanel !== 'none') {
          store.setActivePanel('none');
          return;
        }
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        return;
      }

      if (isFormControlFocused(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleSeek(audioEngine.element.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(Math.max(0, audioEngine.element.currentTime - 5));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        store.setVolume(store.volume + 0.05);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        store.setVolume(store.volume - 0.05);
      } else if (key === 'm') {
        store.toggleMute();
      } else if (key === 'l') {
        store.togglePanel('library');
      } else if (key === 'f') {
        handleToggleFullscreen();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wakeUi, handleTogglePlay, handleSeek, handleToggleFullscreen]);

  // Global drag-and-drop audio ingestion anywhere on the page
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
        dragDepthRef.current++;
        useMuskanStore.getState().setIsDraggingFile(true);
      }
    };
    const onDragOver = (e: DragEvent) => {
      if (e.dataTransfer?.types?.includes('Files')) {
        e.preventDefault();
      }
    };
    const onDragLeave = () => {
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        useMuskanStore.getState().setIsDraggingFile(false);
      }
    };
    const onDrop = (e: DragEvent) => {
      if (!e.dataTransfer?.files?.length) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      useMuskanStore.getState().setIsDraggingFile(false);
      ingestFiles(e.dataTransfer.files);
    };
    const onPointerMove = () => wakeUi();
    const onPointerDown = (e: PointerEvent) => {
      wakeUi();
      const s = useMuskanStore.getState();
      if (s.activePanel === 'none') return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest('.muskan-panel') ||
        target.closest('.muskan-header-actions') ||
        target.closest('.info-fab')
      ) {
        return;
      }
      s.setActivePanel('none');
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, true);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [ingestFiles, wakeUi]);

  return (
    <div className={`muskan-root ${uiVisible ? 'ui-visible' : 'ui-quiet'}`}>
      {/* Primary Interactive Real-Time 3D Mountaintop Environment */}
      <main className="scene-main">
        {webglError ? <WebGLFallback message={webglError} /> : <MuskanScene />}
      </main>

      {/* Subtle cinematic vignette framing the landscape */}
      <div className="cinematic-vignette" aria-hidden="true" />

      {/* Minimalist Overlay Interface */}
      <div className="ui-chrome">
        <HeaderBar onToggleFullscreen={handleToggleFullscreen} />

        {!isPlaying && loadProgress.ready && activePanel === 'none' && (
          <p className="quiet-hint" aria-hidden="true">
            Drag to look around · Space to play
          </p>
        )}

        <PlayerBar
          onTogglePlay={handleTogglePlay}
          onPrev={handlePrev}
          onNext={() => handleNext(false)}
          onSeek={handleSeek}
        />

        <InfoPanel />
      </div>

      {/* Floating Side Panels (do not interrupt music or camera view) */}
      <LibraryDrawer
        onSelectTrack={(id, autoPlay) => playTrackById(id, autoPlay, 0)}
        onAddMusicClick={() => fileInputRef.current?.click()}
      />
      <SettingsPanel />

      {/* Local Audio Picker (stays purely on device) */}
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.ogg,.flac,.m4a,.aac"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) ingestFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Drag-and-Drop Overlay */}
      {isDraggingFile && (
        <div className="drop-overlay" aria-live="polite">
          <div className="drop-box">
            <span>Drop audio files to add to your local library</span>
          </div>
        </div>
      )}

      {/* Subtle Toast Notifications */}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`muskan-toast toast-${t.kind}`}
            onClick={() => dismissToast(t.id)}
          >
            {t.text}
          </button>
        ))}
      </div>

      {/* Progressive Loading Curtain */}
      <LoadingOverlay />
    </div>
  );
}
