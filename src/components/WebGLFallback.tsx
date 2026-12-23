export function WebGLFallback({ message }: { message: string }) {
  return (
    <div className="webgl-fallback" role="alert">
      <div className="fallback-card">
        <h2>Interactive 3D view unavailable</h2>
        <p>{message}</p>
        <p className="fallback-note">
          Your music player, local audio playback, ambient sound controls, and library remain available.
        </p>
        <button type="button" className="add-music-btn" onClick={() => window.location.reload()}>
          Reload page
        </button>
      </div>
    </div>
  );
}
