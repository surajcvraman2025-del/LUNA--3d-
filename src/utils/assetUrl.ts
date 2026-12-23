/**
 * Resolves public asset paths relative to Vite's BASE_URL so the app works
 * identically at root (/), on GitHub Pages subpaths (/<repo>/), and locally.
 */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${path.replace(/^\/+/, '')}`;
}
