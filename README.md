# MUSKAN — Music & Starlight

A real-time 3D nighttime mountaintop music-player web application built with React, TypeScript, Vite, Three.js, React Three Fiber, Drei, Web Audio API, Zustand, custom GLSL shaders, and WebGL 2.

Concept and art direction: **Suraj**  
3D art, audio and development assistance: **ChatGPT**

---

## Quick Start

```bash
npm install
npm run dev      # Development server at http://127.0.0.1:5173
npm run build    # Typecheck + production bundle into dist/
npm run preview  # Serve production build at http://127.0.0.1:4173
```

---

## Source Assets & Optimization Pipeline

The original high-poly master (`Luna_HighPoly.glb`, ~484 MB, 20,963,015 triangles) and supplied audio tracks are **preserved untouched** in their source location. All runtime browser assets in `public/` are derived from that source:

- **`scripts/build_assets.py`** — Reconstructs exact structured terrain grids (`01 | Alpine ridges`, `02 | Valley slopes`, `03 | River`, `06 | Overlook cliff meadow`) directly from `Luna_HighPoly.glb`, bakes full-resolution vertex color buffers into compressed WebP color maps (`ridges_color.webp`, `valley_color.webp`, `meadow_color.webp`), exports 4 LOD tiers (`ultra`, `high`, `medium`, `low`), extracts `04 | Village` (all 31 residential buildings + watchtower + porches/balconies/streetlights, 77,068 triangles) verbatim into `village.glb`, extracts the embedded 4096×1536 `starfield.png` sky & moon texture into `sky_starfield.webp` (+ 1k progressive preview), and exports the exact 385-frame `Summit | 16 seconds` camera animation.
- **`scripts/build_instances.py`** — Extracts lit window centroids, 20 streetlight pole tops, and the watchtower beacon directly from `village.glb`; samples terrain heights from the reconstructed GLB grids; and writes compact binary GPU instance buffers (`pines.bin`: 20,966 pines, `stones.bin`: 1,600 river stones, `meadow_rocks.bin`: 950 foreground rocks, `grass.bin`: 4,200 grass tufts, `wildflowers.bin`: 276 cupped-petal wildflowers).
- **`scripts/build_wings.py`** — Generates mirrored, C⁰-continuous terrain flank wings (`ridges_wings.glb`, `valley_wings.glb`, `meadow_wings.glb`) so panning horizontally never exposes a vertical cliff cutoff.

To regenerate optimized assets (requires Python 3 with `numpy` and `Pillow`):

```bash
python scripts/build_assets.py
python scripts/build_instances.py
python scripts/build_wings.py
```

---

## Architecture

```
src/
├── audio/
│   ├── audioEngine.ts          # HTMLAudioElement playback + Web Audio API wind/river synth + 30s sleep fade
│   └── metadataExtractor.ts    # Client-side ID3v2 / FLAC Vorbis & embedded artwork extraction
├── components/
│   ├── HeaderBar.tsx           # Gold mountain M logo, Library, Settings, Fullscreen
│   ├── InfoPanel.tsx           # Bottom-right ⓘ button & creator credits panel
│   ├── LibraryDrawer.tsx       # Tracks, Favourites, Queue (reorder, play next, remove), Add music
│   ├── LoadingOverlay.tsx      # Progressive loading indicator
│   ├── MuskanLogo.tsx          # Custom gold mountain-shaped M SVG with integrated star
│   ├── PlayerBar.tsx           # Bottom-centre translucent dark-blue player
│   ├── SettingsPanel.tsx       # Graphics presets, auto-quality, still camera, wind/river, sleep timer, telemetry
│   └── WebGLFallback.tsx       # Graceful fallback if WebGL 2 is unavailable or context is lost
├── config/
│   └── graphicsPresets.ts      # Ultra, High, Medium, Low specs & hardware recommendation
├── scene/
│   ├── assetLoader.ts          # Cached progressive GLB / texture / binary instance loader
│   ├── AtmosphereEffects.tsx   # Drifting valley mist veils, amber lamp halos, firefly particles
│   ├── EnvironmentMeshes.tsx   # Alpine ridges, valley slopes, village, river shader, meadow & wings
│   ├── FoliageAndRocks.tsx     # Chunked frustum-culled GPU-instanced pines, rocks, grass, wildflowers & 4 hero pines
│   ├── HybridCameraController.tsx # 3 cycles / 16s breathing, canvas-only drag, auto-return, meteor glance
│   ├── MuskanScene.tsx         # R3F WebGL 2 Canvas, progressive upgrade loader, ErrorBoundary
│   ├── PerformanceManager.tsx  # Real FPS/frame-time/tris/draw-call measurement, adaptive DPR, auto downshift
│   ├── shaders.ts              # Custom GLSL shaders (sky dome, twinkling stars, river, wind foliage, mist, halos, fireflies)
│   └── SkySystem.tsx           # 360° sky dome with exact moon projection, twinkling stars, shooting stars
├── store/
│   └── useMuskanStore.ts       # Zustand state with safe localStorage persistence
└── types/
    └── muskan.ts               # Shared TypeScript interfaces
```

---

## Features

- **Real-time 3D Environment**: Photorealistic nighttime mountain valley derived directly from `Luna_HighPoly.glb` (No MP4 video background). Dynamic twinkling multicoloured stars, periodic shooting stars, flowing moonlit river reflections, wind-swaying pines/grass/wildflowers, drifting mist veils, subtle amber village lamp halos, and golden fireflies.
- **Hybrid Camera**: Natural breathing motion (3 cycles per 16 seconds), subtle upward glance during shooting stars, drag-to-look strictly bound to the WebGL canvas (UI controls never move the camera), smooth auto-return after 4.5s inactivity, still-camera toggle, and `prefers-reduced-motion` support.
- **Music Player & Privacy**: Three original bundled instrumentals (*Stillwater* — quiet piano, *Blue Hour* — ambient guitar, *Emberlight* — soft synthesizer). Supports local file selection, drag-and-drop anywhere on the page, embedded ID3v2/FLAC title/artist/cover art extraction, favourites, shuffle without repeat until queue finishes, repeat off/all/one, and editable/reorderable queue. Local audio stays strictly on the user's device; session refs persist safely in `localStorage` without copying audio bytes.
- **Ambient Sound & Sleep Timer**: Independent Web Audio API synthesized **Mountain wind** and **Flowing river** channels (both start silent). Sleep timers of 15, 30, 60, and 90 minutes with a gradual 30-second fade-out covering both music and ambient sound.
- **Minimalist Quiet Mode**: Interface fades out automatically after 4 seconds of inactivity while playing (remains visible when paused, when a panel is open, or while a control has keyboard focus).

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` | Play / Pause |
| `←` / `→` | Seek ±5 seconds |
| `↑` / `↓` | Adjust volume ±5% |
| `M` | Mute / Unmute |
| `L` | Toggle Library |
| `F` | Toggle Fullscreen |
| `Esc` | Close active panel or exit fullscreen |

Shortcuts never override normal input behavior when a form control has focus.

---

## Measured Performance (1440×900 Desktop Browser, Headless Preview)

Measured directly via `PerformanceManager` live telemetry on `http://127.0.0.1:4173` (production build) after progressive asset loading completed:

| Preset | FPS (Range) | Frame Time | Triangles | Draw Calls |
| --- | --- | --- | --- | --- |
| **Ultra** | 41–48 FPS | 20.9–24.2 ms | 1,457k | 32–34 |
| **High** | 36–60 FPS | 16.6–27.5 ms | 699k–943k | 31 |
| **Medium** | 52–60 FPS | 16.6–19.3 ms | 585k | 30–32 |
| **Low** | 58 FPS | 17.2–17.3 ms | 371k | 29–31 |

*Triangle counts vary slightly during idle breathing/frustum culling as spatial chunks enter and leave view. Actual desktop GPUs with full hardware rasterization typically exceed headless browser measurements.*
