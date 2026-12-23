import { Info, X } from 'lucide-react';
import { useMuskanStore } from '../store/useMuskanStore';

export function InfoPanel() {
  const activePanel = useMuskanStore((s) => s.activePanel);
  const togglePanel = useMuskanStore((s) => s.togglePanel);
  const setActivePanel = useMuskanStore((s) => s.setActivePanel);
  const isOpen = activePanel === 'info';

  return (
    <>
      <button
        type="button"
        className={`info-fab ${isOpen ? 'is-active' : ''}`}
        onClick={() => togglePanel('info')}
        aria-label="Behind the scene information"
        aria-expanded={isOpen}
        aria-controls="muskan-info-panel"
        title="About MUSKAN"
      >
        <Info size={18} strokeWidth={1.6} aria-hidden="true" />
      </button>

      {isOpen && (
        <aside
          id="muskan-info-panel"
          className="muskan-panel muskan-info"
          role="dialog"
          aria-labelledby="info-heading"
        >
          <div className="panel-head">
            <h2 id="info-heading" className="panel-title info-title">
              MUSKAN — Music &amp; Starlight
            </h2>
            <button
              type="button"
              className="panel-close-btn"
              onClick={() => setActivePanel('none')}
              aria-label="Close information panel"
            >
              <X size={16} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>

          <p className="info-story">
            A quiet mountaintop overlooking a sleeping village, created as a place to escape noise,
            listen to music and experience the peaceful beauty of the night.
          </p>

          <dl className="info-credits">
            <div>
              <dt>Concept and art direction:</dt>
              <dd>Suraj</dd>
            </div>
            <div>
              <dt>3D art, audio and development assistance:</dt>
              <dd>ChatGPT</dd>
            </div>
          </dl>

          <p className="info-shortcuts">
            Space Play/Pause · ←/→ Seek 5s · ↑/↓ Volume · M Mute · L Library · F Fullscreen · Esc Close
          </p>
        </aside>
      )}
    </>
  );
}
