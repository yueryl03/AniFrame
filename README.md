# AniFrame

AniFrame is a browser-based gesture-controlled camera. Form a frame with both hands to fill the selected rectangle with lavender (`#AE79EE`). Colour, opacity and landmark debugging are adjustable while the camera runs.

## Run locally

Use Node.js 22.12 or later and npm. From the project directory run these commands.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite, select **Start camera**, and grant camera access. The model, WebAssembly, fonts and standby artwork are served from the app's own origin. Installation copies the matching MediaPipe runtime into `public/vision/wasm/`.

For a phone or tablet, serve the app over HTTPS. Desktop loopback addresses such as `localhost` also support webcam access. A plain HTTP LAN address generally cannot request a camera.

## Use the studio

1. Face both palms towards the camera. Extend both thumbs and index fingers into L shapes and curl the remaining fingers.
2. Place the L shapes at opposite corners of your intended frame, with the extended fingers pointing along its edges towards the inside. Hold the pose briefly.
3. Move your hands to move or resize the fill. Release either hand to clear it.
4. Choose a preset or click the hex colour field to open the colour picker. Opacity ranges from transparent to fully opaque.
5. Turn on **Debug mode** to display all 21 landmarks and their connections on each hand. Green points mark the thumb tip (4) and index tip (8).
6. Use **Switch camera** to select the facing preference before starting, or cycle available video devices during capture. Front-facing video starts mirrored. The mirror control beside the facing label can reverse it. **Fullscreen** expands the viewfinder and **Stop camera** releases the camera.

The tracking status panel shows the detected hand count, gesture state and selected dimensions in source pixels. FPS measures processed camera frames per second.

## Source layout

```text
src/
  camera/
    CameraService.ts       Device selection, permission handling and stream lifetime
    CameraSession.ts       Animation loop, tracking lifecycle and telemetry
    useCamera.ts           React controls and session ownership
  tracking/
    HandTrackingService.ts MediaPipe Hand Landmarker in VIDEO mode, up to two hands
    GestureRecognizer.ts   Finger configuration, pair validation and four-tip bounds
    ROITracker.ts          Activation hold and time-based smoothing
    types.ts               Source-normalised geometry
  rendering/
    MaskRenderer.ts        Original-frame capture, compositing and debug drawing
  effects/
    EffectProcessor.ts     Replaceable per-region processing contract
    SolidColorEffect.ts    Solid colour and opacity
  components/
    CameraView.tsx         Canvas viewfinder and camera controls
    ControlPanel.tsx       Effect and debug settings
    TrackingStatus.tsx     Low-frequency telemetry
    GestureGuide.tsx       In-app framing instructions
    PixelCamera.tsx        Camera glyph
  App.tsx                  Studio layout
  main.tsx                 React entry point
  styles.css               Tailwind and responsive studio styles
public/
  assets/                  Standby artwork
  models/                  Bundled hand landmark model
  vision/wasm/             Generated during npm install
scripts/prepare-vision.mjs Local WebAssembly setup
tests/                     Gesture geometry and ROI tracker unit tests
```

## Frame processing

Each new decoded frame is drawn to a separate, unmirrored source canvas at the camera's native dimensions. A `requestAnimationFrame` loop consumes the latest presented frame once. It uses `requestVideoFrameCallback` when available and falls back to the decoded-frame counter or video timestamp. Hand detection and drawing run outside React. The UI only receives changed telemetry, at most eight times per second.

The recognizer measures finger angles in aspect-corrected coordinates. It checks extension, thumb–index separation, curled fingers and inward-facing edges. It bounds the four fingertips, clips the bounds to the image and requires at least 9% of frame width, 8.5% of height and 1.6% of frame area. Activation requires three valid samples spanning at least 110 ms. Once active, exponential smoothing uses a 65 ms time constant. A rejected or missing gesture clears the region on that processed frame.

The renderer applies one shared mirror transform to the camera image, effect and debug landmarks. CSS fits the entire output canvas inside the viewfinder with its source aspect ratio. Resizing and fullscreen preserve alignment.

### Replace the effect

Implement `EffectProcessor.apply(original, roi, destination, settings)` and inject the processor when constructing `CameraSession` in `useCamera.ts`. The renderer supplies the original source canvas, a normalised ROI and a destination context clipped to that region. Draw in unmirrored source pixels. The renderer owns the context transform and restores its state after the call.

Treat `original` as read-only. It is reused on the next video frame. A future asynchronous processor can snapshot the required pixels before returning, tag results with the source frame and discard stale results when the gesture changes. The hand tracker and gesture recognizer are independent of the processor.

## Verify and build

```sh
npm test
npm run build
npm run preview
```

The tests cover valid and invalid hand configurations, mirrored inputs, portrait and landscape aspect ratios, four-tip bounds, clipping, small regions, delayed activation, smoothing and release. The production build is a static site in `dist/`.

## Camera and tracking issues

- **Access blocked** — Allow camera access for this origin in the browser's site settings, then restart the camera.
- **Camera unavailable** — Connect a camera, close other applications using it or choose another camera.
- **Tracking unavailable** — Check that installation completed and the local model and WASM files are accessible. Stop and restart the camera. MediaPipe attempts GPU acceleration first and can fall back to CPU.
- **Hands detected, waiting for gesture** — Keep both hands visible, spread the frame wider, tuck the other fingers and use the debug overlay to check fingertip positions.

## Model and artwork

The hand tracking asset is Google's version 1 float16 Hand Landmarker bundle. Its SHA-256 is `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. [Google's Hand Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) · [Model download](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)

The lavender alpine landscape in `public/assets/standby.png` is a static illustration created with the built-in image generation tool. It appears while the camera is off. Runtime processing is entirely local to the browser.

<details>
<summary>Standby artwork prompt</summary>

Wide 16:9 cinematic pixel-art landscape wallpaper for a retro handheld camera's standby screen. Meticulously crafted 1990s 16-bit adventure game environment, obvious crisp square pixels, stepped silhouettes and dithered pixel clusters. A high alpine valley at lavender twilight, a very small crescent moon high on the right, a night sky gradient of deep muted indigo and dusty lilac with a few tiny pixel stars and long thin broken stratified pink-lavender clouds. Layers of craggy lavender and grape mountain ridges on the horizon, bold dark pine forests on both sides especially right and far left, a narrow glittering lavender lake and river in the lower middle leading into the distance. Low dark shoreline rocks and spruce silhouettes at bottom. The centre of the picture has airy quieter mauve atmospheric depth suitable for white UI text. Restrained analogue game palette with deep blueberry-black, plum, dusty rose, soft periwinkle and pale purple light on water. Flat full bleed artwork only. No text, no typography, no overlays, no border, no frames, no icons, no people. Landscape composition.

</details>
