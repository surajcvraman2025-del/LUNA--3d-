import { useEffect, useState } from 'react';
import { Moon, Waves, Wind, X } from 'lucide-react';
import { GRAPHICS_PRESETS, PRESET_ORDER } from '../config/graphicsPresets';
import { useMuskanStore } from '../store/useMuskanStore';
import { SleepTimerMinutes } from '../types/muskan';

const TIMER_OPTIONS: { value: SleepTimerMinutes; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: 15, label: '15m' },
  { value: 30, label: '30m' },
  { value: 60, label: '60m' },
  { value: 90, label: '90m' },
];

function fmtRemaining(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SettingsPanel() {
  const activePanel = useMuskanStore((s) => s.activePanel);
  const setActivePanel = useMuskanStore((s) => s.setActivePanel);
  const qualityPreset = useMuskanStore((s) => s.qualityPreset);
  const autoQuality = useMuskanStore((s) => s.autoQuality);
  const setQualityPreset = useMuskanStore((s) => s.setQualityPreset);
  const setAutoQuality = useMuskanStore((s) => s.setAutoQuality);
  const stillCamera = useMuskanStore((s) => s.stillCamera);
  const setStillCamera = useMuskanStore((s) => s.setStillCamera);
  const reducedMotion = useMuskanStore((s) => s.reducedMotion);
  const windVolume = useMuskanStore((s) => s.windVolume);
  const riverVolume = useMuskanStore((s) => s.riverVolume);
  const setWindVolume = useMuskanStore((s) => s.setWindVolume);
  const setRiverVolume = useMuskanStore((s) => s.setRiverVolume);
  const sleepTimerMinutes = useMuskanStore((s) => s.sleepTimerMinutes);
  const sleepTimerEndAt = useMuskanStore((s) => s.sleepTimerEndAt);
  const setSleepTimer = useMuskanStore((s) => s.setSleepTimer);
  const perfStats = useMuskanStore((s) => s.perfStats);

  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!sleepTimerEndAt) {
      setRemainingMs(0);
      return;
    }
    const tick = () => setRemainingMs(Math.max(0, sleepTimerEndAt - Date.now()));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [sleepTimerEndAt]);

  if (activePanel !== 'settings') return null;

  return (
    <aside
      id="muskan-settings-panel"
      className="muskan-panel muskan-settings"
      role="dialog"
      aria-label="Atmosphere and graphics settings"
    >
      <div className="panel-head">
        <div>
          <h2 className="panel-title">Settings</h2>
          <p className="panel-sub">Graphics, ambient sound &amp; motion</p>
        </div>
        <button
          type="button"
          className="panel-close-btn"
          onClick={() => setActivePanel('none')}
          aria-label="Close settings"
        >
          <X size={17} strokeWidth={1.7} aria-hidden="true" />
        </button>
      </div>

      {/* Graphics Presets */}
      <section className="settings-section" aria-labelledby="gfx-heading">
        <h3 id="gfx-heading" className="section-label">Graphics Quality</h3>
        <div className="segmented-row" role="group" aria-label="Graphics quality preset">
          {PRESET_ORDER.map((id) => (
            <button
              key={id}
              type="button"
              className={`seg-btn ${qualityPreset === id ? 'is-active' : ''}`}
              aria-pressed={qualityPreset === id}
              onClick={() => setQualityPreset(id, true)}
            >
              {GRAPHICS_PRESETS[id].label}
            </button>
          ))}
        </div>
        <p className="settings-hint">{GRAPHICS_PRESETS[qualityPreset].description}</p>
        <label className="toggle-row">
          <span>Automatic quality adjustment</span>
          <input
            type="checkbox"
            checked={autoQuality}
            onChange={(e) => setAutoQuality(e.target.checked)}
          />
        </label>
      </section>

      {/* Camera */}
      <section className="settings-section" aria-labelledby="cam-heading">
        <h3 id="cam-heading" className="section-label">Camera</h3>
        <label className="toggle-row">
          <span>Still camera</span>
          <input
            type="checkbox"
            checked={stillCamera || reducedMotion}
            disabled={reducedMotion}
            onChange={(e) => setStillCamera(e.target.checked)}
          />
        </label>
        {reducedMotion && (
          <p className="settings-hint">System reduced-motion preference is active.</p>
        )}
      </section>

      {/* Ambient Nature Sounds */}
      <section className="settings-section" aria-labelledby="amb-heading">
        <h3 id="amb-heading" className="section-label">Ambient Sound</h3>
        <div className="slider-field">
          <div className="slider-field-head">
            <label htmlFor="wind-slider" className="slider-label">
              <Wind size={14} strokeWidth={1.7} aria-hidden="true" />
              <span>Mountain wind</span>
            </label>
            <span className="slider-val">{Math.round(windVolume * 100)}%</span>
          </div>
          <input
            id="wind-slider"
            type="range"
            className="muskan-slider"
            min={0}
            max={1}
            step={0.01}
            value={windVolume}
            onChange={(e) => setWindVolume(Number(e.target.value))}
            style={{ '--fill': `${windVolume * 100}%` } as React.CSSProperties}
          />
        </div>

        <div className="slider-field">
          <div className="slider-field-head">
            <label htmlFor="river-slider" className="slider-label">
              <Waves size={14} strokeWidth={1.7} aria-hidden="true" />
              <span>Flowing river</span>
            </label>
            <span className="slider-val">{Math.round(riverVolume * 100)}%</span>
          </div>
          <input
            id="river-slider"
            type="range"
            className="muskan-slider"
            min={0}
            max={1}
            step={0.01}
            value={riverVolume}
            onChange={(e) => setRiverVolume(Number(e.target.value))}
            style={{ '--fill': `${riverVolume * 100}%` } as React.CSSProperties}
          />
        </div>
      </section>

      {/* Sleep Timer */}
      <section className="settings-section" aria-labelledby="sleep-heading">
        <div className="section-head-inline">
          <h3 id="sleep-heading" className="section-label">
            <Moon size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} aria-hidden="true" />
            Sleep Timer
          </h3>
          {sleepTimerEndAt && remainingMs > 0 && (
            <span className="timer-badge">{fmtRemaining(remainingMs)}</span>
          )}
        </div>
        <div className="segmented-row timer-row" role="group" aria-label="Sleep timer duration">
          {TIMER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              className={`seg-btn ${sleepTimerMinutes === opt.value ? 'is-active' : ''}`}
              aria-pressed={sleepTimerMinutes === opt.value}
              onClick={() => setSleepTimer(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
        <p className="settings-hint">Gradual 30-second fade-out for music and ambient sound.</p>
      </section>

      {/* Real-time Telemetry */}
      <section className="settings-section telemetry-section" aria-label="Measured rendering performance">
        <h3 className="section-label">Live Telemetry</h3>
        <div className="telemetry-grid">
          <div>
            <span className="tel-val">{perfStats.fps}</span>
            <span className="tel-key">FPS</span>
          </div>
          <div>
            <span className="tel-val">{perfStats.frameMs}ms</span>
            <span className="tel-key">Frame</span>
          </div>
          <div>
            <span className="tel-val">{Math.round(perfStats.triangles / 1000)}k</span>
            <span className="tel-key">Tris</span>
          </div>
          <div>
            <span className="tel-val">{perfStats.drawCalls}</span>
            <span className="tel-key">Calls</span>
          </div>
        </div>
      </section>
    </aside>
  );
}
