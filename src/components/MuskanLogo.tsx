export function MuskanLogo() {
  return (
    <div className="muskan-brand" aria-label="MUSKAN — Music and Starlight">
      <svg
        className="muskan-mark"
        width="36"
        height="30"
        viewBox="0 0 36 30"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="muskanGold" x1="2" y1="2" x2="34" y2="28" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f3dfb7" />
            <stop offset="52%" stopColor="#dfc086" />
            <stop offset="100%" stopColor="#b89355" />
          </linearGradient>
        </defs>
        {/* Mountain-shaped M silhouette */}
        <path
          d="M3 26L11.2 9.5L18 19.8L24.8 7.5L33 26"
          stroke="url(#muskanGold)"
          strokeWidth="2.15"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8.6 26L12.6 18.2L15.6 22.8"
          stroke="url(#muskanGold)"
          strokeWidth="1.25"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.58"
        />
        {/* Integrated four-point star perched above the twin peaks */}
        <path
          d="M18 1.5L19.05 5.05L22.6 6.1L19.05 7.15L18 10.7L16.95 7.15L13.4 6.1L16.95 5.05L18 1.5Z"
          fill="#f6e6c3"
        />
      </svg>
      <div className="muskan-wordmark">
        <span className="muskan-title">MUSKAN</span>
        <span className="muskan-subtitle">Music &amp; Starlight</span>
      </div>
    </div>
  );
}
