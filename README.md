# 螺旋丸 · Rasengan AR

A hand-tracked chakra-orb simulation that runs entirely in the browser.
Open your palm to summon a glowing Rasengan; close your fist to dissipate it.
Inspired by Naruto and the [HandConnect](https://axshatt.github.io/HandConnect/) project.

> **Tech:** Pure HTML / CSS / vanilla JS · MediaPipe Hands · Canvas 2D · Web Audio API · no build step.

---

## Features

- Realistic layered Rasengan: outer halo, pulsing aura rings, 4-arm logarithmic spiral chakra streams, perspective vortex rings, inner glowing core, electric arcs, particle sparks, motion trails.
- Tracks **palm center**, **finger openness**, **hand spread**, **rotation**, **velocity**, and **pinch**.
- Behaviors:
  - Open hand → orb forms and grows (caps near bowling-ball size).
  - Pinch → orb compresses.
  - Spread fingers → orb expands.
  - Rotate hand → vortex follows.
  - Move hand fast → motion-blur energy trail.
  - Two hands close together → combined giant Rasengan.
  - Closed fist → orb fades out smoothly.
- Dynamic Web Audio: low chakra hum that pitches up with size, crackle that scales with motion, impact burst when fully formed.
- Cinematic anime backdrop: floating embers, fog, vignette, film grain.
- Glassmorphism HUD: FPS, hand count, chakra %, stability %, state, velocity, rotation.
- Mobile responsive.

---

## Run locally

Just open `index.html` in a modern browser. **Camera access requires a secure context**, so:

```bash
# any static server works — pick one:
npx serve .
# or
python3 -m http.server 8080
```

Then visit `http://localhost:8080` (or whatever port). The first run will prompt for camera access.

> Tip: Chrome/Edge/Safari all work. Firefox works but MediaPipe is slower there.

---

## Deploy to GitHub Pages (≈ 60 seconds)

I can't push to your GitHub for you, but here's the entire flow:

1. **Create the repo.** On https://github.com/new, create a public repo named e.g. `rasengan-ar`.
2. **Upload these three files** (`index.html`, `style.css`, `app.js`) plus this README. You can drag-and-drop on the GitHub repo page.
3. **Enable Pages.** Repo → **Settings** → **Pages** → under "Build and deployment" set:
   - Source: **Deploy from a branch**
   - Branch: **main** · folder: **/ (root)** · click **Save**.
4. Wait ~30 seconds, then your site is live at:
   ```
   https://<your-username>.github.io/rasengan-ar/
   ```
5. Open it on any device with a camera. On iOS, use Safari (it has the best `getUserMedia` support).

### Alternative: Netlify drop (even faster)

Drag the project folder onto https://app.netlify.com/drop — you get a live HTTPS URL instantly.

---

## Editing later

The whole project is three files:

| File | What's inside |
|---|---|
| `index.html` | DOM scaffolding, HUD, intro screen, library imports |
| `style.css`  | Theme variables, glassmorphism, animations, mobile layout |
| `app.js`     | Hand tracking, rendering, audio, render loop |

Common tweaks:

- **Max orb size** — in `app.js`, search `maxR = Math.min(vw, vh) * 0.28` and adjust the multiplier.
- **Color palette** — in `style.css`, change the `--cyan-*` CSS variables. Make it red for a Kurama theme, purple for Sage Mode, etc.
- **Audio volume** — in `app.js`, `audio.update()` clamps master gain to `0.55`. Lower it for quieter output.
- **Spiral arms** — in `drawRasengan()` change `const arms = 4`.
- **Confidence thresholds** — in `mpHands.setOptions(...)`, lower `minDetectionConfidence` if tracking drops in low light.

---

## Performance notes

- Targets 60 FPS on a modern laptop or recent phone.
- Heaviest cost is the MediaPipe inference, not the rendering. If you need more speed, set `modelComplexity: 0` in `mpHands.setOptions`.
- DPR is capped at 2 to keep the canvas reasonable on retina displays.

---

## Privacy

Everything happens on-device. The webcam stream goes to MediaPipe's WASM running locally in your browser — no frames are uploaded anywhere.

---

## Credits

- [MediaPipe Hands](https://google.github.io/mediapipe/solutions/hands) by Google.
- Inspired by [HandConnect](https://axshatt.github.io/HandConnect/).
- Rasengan: created by Masashi Kishimoto for *Naruto*. This is a non-commercial fan visualization.
