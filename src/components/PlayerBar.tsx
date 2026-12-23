import {
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useMuskanStore } from '../store/useMuskanStore';
import { assetUrl } from '../utils/assetUrl';

interface PlayerBarProps {
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function PlayerBar({ onTogglePlay, onPrev, onNext, onSeek }: PlayerBarProps) {
  const tracks = useMuskanStore((s) => s.tracks);
  const currentTrackId = useMuskanStore((s) => s.currentTrackId);
  const favourites = useMuskanStore((s) => s.favourites);
  const isPlaying = useMuskanStore((s) => s.isPlaying);
  const currentTime = useMuskanStore((s) => s.currentTime);
  const duration = useMuskanStore((s) => s.duration);
  const volume = useMuskanStore((s) => s.volume);
  const muted = useMuskanStore((s) => s.muted);
  const repeat = useMuskanStore((s) => s.repeat);
  const shuffle = useMuskanStore((s) => s.shuffle);
  const setVolume = useMuskanStore((s) => s.setVolume);
  const toggleMute = useMuskanStore((s) => s.toggleMute);
  const cycleRepeat = useMuskanStore((s) => s.cycleRepeat);
  const toggleShuffle = useMuskanStore((s) => s.toggleShuffle);
  const toggleFavourite = useMuskanStore((s) => s.toggleFavourite);

  const track = tracks.find((t) => t.id === currentTrackId) ?? tracks[0];
  const isFav = track ? favourites.includes(track.id) : false;
  const effectiveDuration = duration > 0 ? duration : 0;
  const progressPct = effectiveDuration > 0 ? Math.min(100, (currentTime / effectiveDuration) * 100) : 0;
  const volPct = (muted ? 0 : volume) * 100;

  return (
    <footer className="muskan-player-wrap" aria-label="Music player">
      <div className="muskan-player">
        {/* Track Identity */}
        <div className="player-track">
          <img
            className="player-cover"
            src={track?.coverUrl || assetUrl('covers/stillwater.svg')}
            alt={track ? `${track.title} album artwork` : 'Album artwork'}
            width={48}
            height={48}
          />
          <div className="player-meta">
            <div className="player-title-row">
              <span className="player-title">{track?.title ?? 'Stillwater'}</span>
              {track && (
                <button
                  type="button"
                  className={`player-fav-btn ${isFav ? 'is-fav' : ''}`}
                  onClick={() => toggleFavourite(track.id)}
                  aria-label={isFav ? `Remove ${track.title} from favourites` : `Add ${track.title} to favourites`}
                  aria-pressed={isFav}
                  title={isFav ? 'Remove from favourites' : 'Add to favourites'}
                >
                  <Heart size={14} strokeWidth={1.7} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="player-artist">
              {track?.artist ?? 'Muskan Originals'}
              {track?.instrument ? <span className="player-dot"> · {track.instrument}</span> : null}
            </div>
          </div>
        </div>

        {/* Center Transport + Seek */}
        <div className="player-center">
          <div className="player-controls">
            <button
              type="button"
              className={`ctrl-btn ${shuffle ? 'is-active' : ''}`}
              onClick={toggleShuffle}
              aria-label="Shuffle"
              aria-pressed={shuffle}
              title="Shuffle"
            >
              <Shuffle size={15} strokeWidth={1.7} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="ctrl-btn"
              onClick={onPrev}
              aria-label="Previous track"
              title="Previous"
            >
              <SkipBack size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>

            <button
              type="button"
              className="play-btn"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
            >
              {isPlaying ? (
                <Pause size={18} strokeWidth={2} fill="currentColor" aria-hidden="true" />
              ) : (
                <Play size={18} strokeWidth={2} fill="currentColor" style={{ marginLeft: 2 }} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className="ctrl-btn"
              onClick={onNext}
              aria-label="Next track"
              title="Next"
            >
              <SkipForward size={16} strokeWidth={1.8} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={`ctrl-btn ${repeat !== 'off' ? 'is-active' : ''}`}
              onClick={cycleRepeat}
              aria-label={`Repeat mode: ${repeat}`}
              title={repeat === 'off' ? 'Repeat off' : repeat === 'all' ? 'Repeat all' : 'Repeat one'}
            >
              {repeat === 'one' ? (
                <Repeat1 size={15} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Repeat size={15} strokeWidth={1.7} aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="player-progress">
            <span className="time-label" aria-live="off">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              className="muskan-slider seek-slider"
              aria-label="Seek playback position"
              min={0}
              max={effectiveDuration || 100}
              step={0.1}
              value={Math.min(currentTime, effectiveDuration || 100)}
              onChange={(e) => onSeek(Number(e.target.value))}
              style={{ '--fill': `${progressPct}%` } as React.CSSProperties}
            />
            <span className="time-label">{formatTime(effectiveDuration)}</span>
          </div>
        </div>

        {/* Volume Control */}
        <div className="player-volume">
          <button
            type="button"
            className="ctrl-btn"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute (M)' : 'Mute (M)'}
            aria-pressed={muted}
            title={muted ? 'Unmute (M)' : 'Mute (M)'}
          >
            {muted || volume === 0 ? (
              <VolumeX size={16} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Volume2 size={16} strokeWidth={1.7} aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            className="muskan-slider vol-slider"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            style={{ '--fill': `${volPct}%` } as React.CSSProperties}
          />
        </div>
      </div>
    </footer>
  );
}
