import { useMuskanStore } from '../store/useMuskanStore';

export function LoadingOverlay() {
  const loadProgress = useMuskanStore((s) => s.loadProgress);
  if (loadProgress.ready && !loadProgress.error) return null;

  return (
    <div className="loading-overlay" role="status" aria-live="polite">
      <div className="loading-card">
        <div className="loading-star" aria-hidden="true">✦</div>
        <h1 className="loading-title">MUSKAN</h1>
        <p className="loading-subtitle">Music &amp; Starlight</p>
        {loadProgress.error ? (
          <p className="loading-error">{loadProgress.error}</p>
        ) : (
          <>
            <div className="loading-bar-track" aria-hidden="true">
              <div
                className="loading-bar-fill"
                style={{ width: `${Math.round(loadProgress.progress * 100)}%` }}
              />
            </div>
            <p className="loading-phase">{loadProgress.phase}</p>
          </>
        )}
      </div>
    </div>
  );
}
