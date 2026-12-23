import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  Heart,
  ListEnd,
  Play,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useMuskanStore } from '../store/useMuskanStore';
import { LibraryTab, Track } from '../types/muskan';

interface LibraryDrawerProps {
  onSelectTrack: (id: string, autoPlay: boolean) => void;
  onAddMusicClick: () => void;
}

function fmtDur(d: number): string {
  if (!Number.isFinite(d) || d <= 0) return '--:--';
  const m = Math.floor(d / 60);
  const s = Math.floor(d % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function LibraryDrawer({ onSelectTrack, onAddMusicClick }: LibraryDrawerProps) {
  const activePanel = useMuskanStore((s) => s.activePanel);
  const setActivePanel = useMuskanStore((s) => s.setActivePanel);
  const libraryTab = useMuskanStore((s) => s.libraryTab);
  const setLibraryTab = useMuskanStore((s) => s.setLibraryTab);
  const tracks = useMuskanStore((s) => s.tracks);
  const queue = useMuskanStore((s) => s.queue);
  const favourites = useMuskanStore((s) => s.favourites);
  const currentTrackId = useMuskanStore((s) => s.currentTrackId);
  const isPlaying = useMuskanStore((s) => s.isPlaying);
  const toggleFavourite = useMuskanStore((s) => s.toggleFavourite);
  const playNextInQueue = useMuskanStore((s) => s.playNextInQueue);
  const reorderQueue = useMuskanStore((s) => s.reorderQueue);
  const removeFromQueue = useMuskanStore((s) => s.removeFromQueue);
  const removeTrack = useMuskanStore((s) => s.removeTrack);
  const pushToast = useMuskanStore((s) => s.pushToast);

  const [dragIdx, setDragIdx] = useState<number | null>(null);

  if (activePanel !== 'library') return null;

  const trackById = new Map(tracks.map((t) => [t.id, t]));
  const favTracks = tracks.filter((t) => favourites.includes(t.id));
  const queueTracks = queue.map((id) => trackById.get(id)).filter((t): t is Track => Boolean(t));

  const tabs: { id: LibraryTab; label: string; count: number }[] = [
    { id: 'tracks', label: 'Tracks', count: tracks.length },
    { id: 'favourites', label: 'Favourites', count: favTracks.length },
    { id: 'queue', label: 'Queue', count: queueTracks.length },
  ];

  const handleTrackPlay = (t: Track) => {
    if (t.needsRelink) {
      pushToast(`Reselect “${t.fileName ?? t.title}” from your device to play it.`, 'info');
      onAddMusicClick();
      return;
    }
    onSelectTrack(t.id, true);
  };

  return (
    <aside
      id="muskan-library-drawer"
      className="muskan-panel muskan-drawer"
      role="dialog"
      aria-label="Music library"
    >
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Library</h2>
          <p className="panel-sub">Local files stay on your device</p>
        </div>
        <button
          type="button"
          className="panel-close-btn"
          onClick={() => setActivePanel('none')}
          aria-label="Close library"
        >
          <X size={17} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      <div className="drawer-add-row">
        <button type="button" className="add-music-btn" onClick={onAddMusicClick}>
          <Plus size={15} strokeWidth={1.9} aria-hidden="true" />
          <span>Add music</span>
        </button>
        <span className="drop-hint">or drop audio files anywhere</span>
      </div>

      <div className="drawer-tabs" role="tablist" aria-label="Library sections">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={libraryTab === tab.id}
            className={`drawer-tab ${libraryTab === tab.id ? 'is-active' : ''}`}
            onClick={() => setLibraryTab(tab.id)}
          >
            <span>{tab.label}</span>
            <span className="tab-count">{tab.count}</span>
          </button>
        ))}
      </div>

      <div className="drawer-list" role="tabpanel">
        {libraryTab === 'queue' ? (
          queueTracks.length === 0 ? (
            <p className="empty-state">Your playback queue is empty.</p>
          ) : (
            <ul className="track-list">
              {queueTracks.map((t, idx) => {
                const active = t.id === currentTrackId;
                return (
                  <li
                    key={`${t.id}-${idx}`}
                    className={`track-row ${active ? 'is-current' : ''} ${dragIdx === idx ? 'is-dragging' : ''}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null && dragIdx !== idx) {
                        reorderQueue(dragIdx, idx);
                      }
                      setDragIdx(null);
                    }}
                    onDragEnd={() => setDragIdx(null)}
                  >
                    <button
                      type="button"
                      className="track-main-btn"
                      onClick={() => handleTrackPlay(t)}
                    >
                      <img src={t.coverUrl} alt="" width={36} height={36} className="track-thumb" />
                      <span className="track-text">
                        <span className="track-name">{t.title}</span>
                        <span className="track-sub">
                          {t.needsRelink ? 'Reselect local file' : t.artist}
                        </span>
                      </span>
                    </button>
                    <div className="track-row-actions">
                      <button
                        type="button"
                        className="row-icon-btn"
                        disabled={idx === 0}
                        onClick={() => reorderQueue(idx, idx - 1)}
                        aria-label={`Move ${t.title} up in queue`}
                        title="Move up"
                      >
                        <ArrowUp size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="row-icon-btn"
                        disabled={idx === queueTracks.length - 1}
                        onClick={() => reorderQueue(idx, idx + 1)}
                        aria-label={`Move ${t.title} down in queue`}
                        title="Move down"
                      >
                        <ArrowDown size={13} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="row-icon-btn"
                        disabled={queueTracks.length <= 1}
                        onClick={() => removeFromQueue(t.id)}
                        aria-label={`Remove ${t.title} from queue`}
                        title="Remove from queue"
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )
        ) : (
          (() => {
            const list = libraryTab === 'favourites' ? favTracks : tracks;
            if (list.length === 0) {
              return (
                <p className="empty-state">
                  {libraryTab === 'favourites'
                    ? 'No favourites yet. Select the heart beside any track to keep it here.'
                    : 'No tracks loaded.'}
                </p>
              );
            }
            return (
              <ul className="track-list">
                {list.map((t) => {
                  const active = t.id === currentTrackId;
                  const fav = favourites.includes(t.id);
                  return (
                    <li key={t.id} className={`track-row ${active ? 'is-current' : ''}`}>
                      <button
                        type="button"
                        className="track-main-btn"
                        onClick={() => handleTrackPlay(t)}
                      >
                        <span className="thumb-wrap">
                          <img src={t.coverUrl} alt="" width={36} height={36} className="track-thumb" />
                          {active && isPlaying && (
                            <span className="thumb-playing" aria-hidden="true">
                              <Play size={12} fill="currentColor" />
                            </span>
                          )}
                        </span>
                        <span className="track-text">
                          <span className="track-name">{t.title}</span>
                          <span className="track-sub">
                            {t.needsRelink ? (
                              <>
                                <FolderOpen size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                                Reselect file
                              </>
                            ) : (
                              `${t.artist}${t.instrument ? ` · ${t.instrument}` : ''}`
                            )}
                          </span>
                        </span>
                        <span className="track-dur">{fmtDur(t.duration)}</span>
                      </button>
                      <div className="track-row-actions">
                        <button
                          type="button"
                          className={`row-icon-btn ${fav ? 'is-fav' : ''}`}
                          onClick={() => toggleFavourite(t.id)}
                          aria-label={fav ? `Unfavourite ${t.title}` : `Favourite ${t.title}`}
                          aria-pressed={fav}
                          title={fav ? 'Remove favourite' : 'Favourite'}
                        >
                          <Heart size={13} fill={fav ? 'currentColor' : 'none'} aria-hidden="true" />
                        </button>
                        {!active && (
                          <button
                            type="button"
                            className="row-icon-btn"
                            onClick={() => {
                              playNextInQueue(t.id);
                              pushToast(`“${t.title}” will play next.`, 'info');
                            }}
                            aria-label={`Play ${t.title} next`}
                            title="Play next"
                          >
                            <ListEnd size={13} aria-hidden="true" />
                          </button>
                        )}
                        {t.source === 'local' && (
                          <button
                            type="button"
                            className="row-icon-btn"
                            onClick={() => {
                              removeTrack(t.id);
                              pushToast(`Removed “${t.title}” from library.`, 'info');
                            }}
                            aria-label={`Remove ${t.title} from library`}
                            title="Remove from library (original file untouched)"
                          >
                            <Trash2 size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            );
          })()
        )}
      </div>
    </aside>
  );
}
