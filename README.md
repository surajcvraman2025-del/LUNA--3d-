<h1 align="center">
  <a href="https://surajcvraman2025-del.github.io/LUNA--3d-/">
    <img src="docs/muskan/banner.png" width="100%" alt="MUSKAN — Music Under the Stars">
  </a>
</h1>

<p align="center">
  <strong>For Muskan ❤️</strong><br>
  <em>I made this little corner of the night sky for you.<br>
  Play your favourite song and stay awhile.</em><br>
  — Suraj
</p>

<p align="center">
  <a href="https://surajcvraman2025-del.github.io/LUNA--3d-/"><strong>▶ Open Muskan</strong></a> &nbsp; · &nbsp;
  <a href="#music-library">Music library</a> &nbsp; · &nbsp;
  <a href="#controls">Controls</a>
</p>

**Muskan** is a 3D music player set on a mountaintop above a moonlit village. Press **Play**, then drag the view up to watch for shooting stars. Let go and the camera slowly drifts back to the lights below.

<p align="center">
  <img src="docs/muskan/player.png" width="49%" alt="Player design with Stillwater playing above the moonlit village">
  <img src="docs/muskan/starlight.gif" width="49%" alt="Animated view of the stars, full moon and village from the summit">
  <br>
  <em>Design previews of the player and the valley</em>
</p>

## Music library

![Artwork and waveforms for Stillwater, Blue Hour and Emberlight, each 48 seconds long](docs/muskan/soundtracks.png)

Start with the quiet piano of **Stillwater**, the guitar in **Blue Hour**, or the soft synths of **Emberlight**. For a first listen, try **Stillwater** with just enough **Flowing river** to hear the water between piano notes.

- **Bring your own music.** Drag songs onto the page or choose **Library → Add music**.
- **Choose what plays next.** Reorder the queue, mark favourites, shuffle or repeat.
- **Set the mood.** Adjust **Mountain wind** and **Flowing river** separately in Settings. Turn on **Still camera** to pause the gentle breathing motion.
- **Set a sleep timer.** Choose 15, 30, 60 or 90 minutes. The music and ambient sounds fade over the last 30 seconds.

## Controls

The player is designed for desktop and laptop screens.

| Control | Action |
| --- | --- |
| Click and drag | Look around the valley |
| <kbd>Space</kbd> | Play or pause |
| <kbd>←</kbd> / <kbd>→</kbd> | Seek back or forward 5 seconds |
| <kbd>↑</kbd> / <kbd>↓</kbd> | Raise or lower the volume by 5% |
| <kbd>M</kbd> | Mute or unmute |
| <kbd>L</kbd> | Open or close the library |
| <kbd>F</kbd> | Toggle fullscreen |
| <kbd>Esc</kbd> | Close the current panel or exit fullscreen |

## Privacy

Your songs play directly from your device. You can listen without an account or uploading your music. The browser remembers favourites, settings and local track details. After a refresh, you may need to select your local files again.

## Run locally

With Node.js 22 and npm installed, run these commands from the project folder.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) or the address Vite prints in your terminal. Run `npm run build` to type-check the project and create a production build in `dist/`.

The player uses React, TypeScript and Vite. Three.js and React Three Fiber render the landscape in WebGL 2. Zustand manages playback and library state.

## Behind the scene

I wanted a place where you could put on a song, watch a few lights in a sleeping village and forget about the controls for a while. That’s why the player fades out of view as you listen. Move the mouse to bring it back.

Created by **Suraj**.
