import { Library, Maximize2, Minimize2, SlidersHorizontal } from 'lucide-react';
import { useMuskanStore } from '../store/useMuskanStore';
import { MuskanLogo } from './MuskanLogo';

interface HeaderBarProps {
  onToggleFullscreen: () => void;
}

export function HeaderBar({ onToggleFullscreen }: HeaderBarProps) {
  const activePanel = useMuskanStore((s) => s.activePanel);
  const togglePanel = useMuskanStore((s) => s.togglePanel);
  const isFullscreen = useMuskanStore((s) => s.isFullscreen);

  return (
    <header className="muskan-header">
      <MuskanLogo />
      <nav className="muskan-header-actions" aria-label="Primary controls">
        <button
          type="button"
          className={`icon-pill-btn ${activePanel === 'library' ? 'is-active' : ''}`}
          onClick={() => togglePanel('library')}
          aria-expanded={activePanel === 'library'}
          aria-controls="muskan-library-drawer"
          aria-label="Library (L)"
          title="Library (L)"
        >
          <Library size={16} strokeWidth={1.7} aria-hidden="true" />
          <span className="btn-label">Library</span>
        </button>

        <button
          type="button"
          className={`icon-pill-btn ${activePanel === 'settings' ? 'is-active' : ''}`}
          onClick={() => togglePanel('settings')}
          aria-expanded={activePanel === 'settings'}
          aria-controls="muskan-settings-panel"
          aria-label="Graphics and audio settings"
          title="Graphics & Audio Settings"
        >
          <SlidersHorizontal size={16} strokeWidth={1.7} aria-hidden="true" />
          <span className="btn-label">Settings</span>
        </button>

        <button
          type="button"
          className="icon-circle-btn"
          onClick={onToggleFullscreen}
          aria-label={isFullscreen ? 'Exit fullscreen (F)' : 'Enter fullscreen (F)'}
          aria-pressed={isFullscreen}
          title={isFullscreen ? 'Exit fullscreen (F)' : 'Fullscreen (F)'}
        >
          {isFullscreen ? (
            <Minimize2 size={16} strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <Maximize2 size={16} strokeWidth={1.7} aria-hidden="true" />
          )}
        </button>
      </nav>
    </header>
  );
}
