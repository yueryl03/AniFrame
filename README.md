# AniFrame

[Open the live AniFrame camera](https://aniframe-opal.vercel.app/)

AniFrame is a browser-based gesture-controlled camera. Form a frame with both hands to fill the selected polygon with lavender (`#AE79EE`). In **Effect processor**, choose a colour fill, the **Cyberpunk** or **Pixel art** filter, or the **Anime**, **Mosaic** and **Candy** neural styles. All effects support opacity and the numbered hand overlay.

## Live effects

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Candy</strong><br>
      <a href="docs/screenshots/candy.jpg"><img src="docs/screenshots/candy.jpg" alt="Candy adds bright, painterly colours inside a tapered frame across the eyes."></a>
    </td>
    <td align="center" width="50%">
      <strong>Mosaic</strong><br>
      <a href="docs/screenshots/mosaic.jpg"><img src="docs/screenshots/mosaic.jpg" alt="Mosaic creates a stained-glass effect between the fingertips."></a>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Cyberpunk</strong><br>
      <a href="docs/screenshots/cyberpunk.jpg"><img src="docs/screenshots/cyberpunk.jpg" alt="Cyberpunk traces neon edges inside a diagonal hand frame."></a>
    </td>
    <td align="center" width="50%">
      <strong>Animated rainbow</strong><br>
      <a href="docs/screenshots/animated-rainbow.jpg"><img src="docs/screenshots/animated-rainbow.jpg" alt="A rainbow gradient fills the quadrilateral between both thumbs and index fingers."></a>
    </td>
  </tr>
</table>

## Run locally

Use Node.js 22.12 or later and npm. From the project directory run these commands.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite and select **Start camera**. The viewfinder shows **Loading models** while it prepares hand tracking and the selected neural style, if any. The camera stays off during this stage. Select **Cancel** to return to standby, or allow camera access when prompted after loading. The hand tracker, Mosaic, Candy, runtime files, fonts and previews are served from the app’s own origin. Anime downloads its weights from the author on first use. Camera pixels always stay on the device. Installation copies the matching MediaPipe and ONNX Runtime Web assets into `public/vision/`. No account, API key or Python installation is needed to run the studio.

For a phone or tablet, serve the app over HTTPS. Desktop loopback addresses such as `localhost` also support webcam access. A plain HTTP LAN address generally cannot request a camera.

## Use the studio

1. Bring both hands into view. The frame appears as soon as AniFrame tracks a thumb tip and an index tip on each hand. Move your hands to resize or rotate it. Move either hand out of view to clear it.
2. Bring the two index tips together with thumbs apart, or touch your thumbs with index tips apart, for a triangle. Open both palms towards the camera with your wrists visible to frame the space between them.
3. For an hourglass, hold your hands side by side with thumbs pointing inward. Turn one wrist until one index finger points up and the other down. The two coloured lobes meet where the thumb-to-thumb and index-to-index lines cross.
4. Choose **Rainbow** in the colour palette for a continuously moving spectrum. It also animates when you hold your hands still. Click it again to restore the last solid colour, select any swatch, or use the colour picker. Open **Effect processor** for cyan and magenta edge lighting (**Cyberpunk**), a 24-colour pixel grid (**Pixel art**), illustrated scenery (**Anime**), tile outlines (**Mosaic**) or bright painterly textures (**Candy**). The effect starts when a frame appears. The preview uses the same effect on the standby landscape. The opacity slider blends any effect with the original scene.
5. **Hand landmarks** in Effect controls shows a colour-coded skeleton and joint IDs **00–20** for every detected hand. It starts enabled. The switch hides or shows the overlay while detection and effects continue. Labels stay upright when mirrored.
6. Use **Switch camera** to select the facing preference before starting, or cycle available video devices during capture. Front-facing video starts mirrored. The mirror control beside the facing label can reverse it. **Fullscreen** expands the viewfinder and **Stop camera** releases the camera.

The tracking status panel distinguishes no hands, one hand and two hands with missing fingertip coordinates. It reports polygon type and visible bounding dimensions in source pixels when a frame is active. Viewfinder FPS measures processed camera frames per second. The style panel separately counts distinct inference results actually drawn per second.

## Verify an HTTPS preview on iPhone

1. Open the preview link directly in Safari. Tap **Start camera** and deny access once. Check the permission message. In Safari’s settings for this website, change Camera to Ask or Allow, then start again. If you select Ask, allow the next prompt.
2. Hold both open palms towards the camera until **Frame detected** appears. Switch between the front and rear cameras, rotate the phone, and check that only the framed region changes. Stop the camera, check that capture ends, then restart it.
3. Use a similar hand position for each effect. Start with **Solid colour**, then select **Anime**, **Mosaic** and **Candy**. For each neural style, time the first visible change inside the frame. Once it appears, hold the frame for 30 seconds and note the usual viewfinder FPS, style FPS and displayed backend. A second person or a phone stand can help keep the frame steady.
4. Reload the same URL and try Anime again. Open **Model licenses and credits** in the effect panel to check the published notices. Report the iPhone model, iOS version, timing and FPS for each style, and any permission or rendering issue. Camera images are unnecessary.

## Source layout

```text
src/
  camera/
    CameraService.ts       Device selection, permission handling and stream lifetime
    CameraSession.ts       Animation loop, tracking lifecycle and telemetry
    useCamera.ts           React controls and session ownership
  tracking/
    HandTrackingService.ts MediaPipe Hand Landmarker in VIDEO mode, up to two hands
    HandSearch.ts          Full-frame detection and overlapping-window reacquisition
    GestureRecognizer.ts   Four fingertip anchors and optional whole-hand shapes
    polygon.ts             Convex outlines, crossed hourglass lobes and visible bounds
    ROITracker.ts          Immediate selection and per-vertex smoothing
    types.ts               Source-normalised geometry
  rendering/
    MaskRenderer.ts        Original-frame capture and effect compositing
    HandLandmarks.ts       Numbered joint overlay and label placement
  effects/
    EffectProcessor.ts     Replaceable per-region processing contract
    SolidColorEffect.ts    Solid colour and opacity
    RainbowEffect.ts       Animated gradient driven by frame timestamps
    NeuralStyleEffect.ts   Cropped snapshots, result lifetime and compositing
    CameraFilter.ts        Source-aligned Cyberpunk and Pixel art rendering
    filterPixels.ts        Neon edge lighting and palette quantisation
    animeModel.ts          Verified model download and local browser cache
    style.worker.ts        Local WebGPU or WASM inference in a dedicated worker
    styleFrames.ts         Crop geometry, RGB tensor conversion and worker messages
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
  models/                  Hand model, Mosaic and Candy weights and notices
  vision/                  MediaPipe and ONNX Runtime assets prepared by npm install
scripts/prepare-vision.mjs Local WebAssembly setup
tests/                     Gesture geometry and ROI tracker unit tests
```

## Frame processing

Each new decoded frame is drawn to a separate, unmirrored source canvas at the camera's native dimensions. A `requestAnimationFrame` loop consumes the latest presented frame once. It uses `requestVideoFrameCallback` when available and falls back to the decoded-frame counter or video timestamp. Hand detection and drawing run outside React. The UI only receives changed telemetry, at most eight times per second.

The detector requests up to two hands with palm detection and presence thresholds of 0.45 and a tracking threshold of 0.50. One inference supplies both screen landmarks and 3D world landmarks. After 300 ms with fewer than two hands, the detector searches overlapping portions of the image on successive frames. Each new video frame still runs one inference. Recovered joints are mapped back into source coordinates. Only the preceding window (at most 150 ms old) can contribute a second hand. Palm-joint distances remove duplicates in the overlap. When local search also falls short, detection returns to the full image. Hand counts and numbered joints are available even when the pose does not form a frame.

MediaPipe estimates 21 landmarks per hand. Two hands with finite image coordinates for their thumb tips (4) and index tips (8) produce a frame on the first processed sample. The tips can belong to bent fingers or a closed hand, as long as the detector still estimates their positions. The normal outline follows the convex hull of those four tips. If the tips coincide, line up or form a shape too small to display, a rectangle spans their visible positions with a minimum of 7% of the image on each axis. At the image edge the rectangle shifts inward to stay visible.

When the full skeletons are available, the recognizer can refine the shape. Tips from different hands within 32% of the smaller palm length can share a triangle corner. They separate beyond 47% to reduce flicker. Two front-facing open palms select the gap between their inner edges, using finger articulation, palm tilt and handedness. For the hourglass, the thumbs point inward and the index fingers point in opposite directions. The thumb-to-thumb and index-to-index diagonals must cross. Each lobe is clipped and measured separately. If a special shape cannot be identified, the four tips still select a region.

The tracker smooths corresponding vertices with a 65 ms time constant. Shape changes take effect immediately. Losing a required tip or hand clears the selection on that observation. Reacquisition starts from the newly observed positions. A thin lavender outline follows the selected region, including while a neural style prepares its first result. The opacity slider controls both the effect and its outline.

The renderer mirrors camera pixels and effects together. Landmark nodes follow the same position transform, while their numbered labels are drawn upright in display coordinates. CSS fits the entire output canvas inside the viewfinder with its source aspect ratio. Resizing and fullscreen preserve alignment.

### Replace the effect

Implement `EffectProcessor.apply(original, roi, destination, settings, timestamp)` and register the processor in `useCamera.ts`. The frame timestamp is in milliseconds. A running session can switch processors while retaining its camera and tracking state. The renderer supplies the original source canvas, a normalised ROI with ordered polygon vertices and a destination context clipped to that polygon. The ROI also carries the visible bounding box for cropping source pixels. Draw in unmirrored source pixels. The renderer owns the context transform and restores its state after the call.

Treat `original` as read-only. It is reused on the next video frame. A processor may implement `reset()` to invalidate snapshots when the gesture is released and `dispose()` to release resources on replacement or camera shutdown.

### How neural styling stays aligned

An effect with a model can implement `EffectProcessor.prepare()`. At startup AniFrame waits for the selected style’s worker to load its weights before requesting camera access. If you select a new neural style while the camera is live, its first active gesture loads it. Mosaic and Candy each use about 6.7 MB and Anime uses about 8.6 MB. Cyberpunk and Pixel art process a downsampled crop directly on each new camera frame. Their sampling grid stays fixed in camera coordinates as the hands move. ONNX Runtime uses WebGPU when available and falls back to single-threaded WebAssembly. The worker receives RGB pixels from a crop around the polygon with a small context margin. The crop keeps the camera aspect proportions and its dimensions are rounded for the strided convolutions. Its initial long edge is at most 224 pixels on GPU or 128 on CPU. The processor reduces this budget when inference falls behind.

Only one snapshot is in flight. The camera and hand tracker keep processing new frames while the worker runs. Each result is drawn at the source location that produced it, with the current shape, mirror transform, even-odd clipping and opacity. Results expire after 450 ms and are skipped if the shape or bounds have changed substantially. Releasing the gesture invalidates pending output. An initial model failure returns the app to standby. A style load failure during live capture leaves the camera usable. Select another effect and reselect the style to retry.

## Verify and build

```sh
npm test
npm run build
npm run preview
```

The tests cover valid and invalid hand configurations, mirrored inputs, portrait and landscape aspect ratios, tilted quadrilaterals, fingertip contact and separation, triangle selection, twists and untwists, visible hourglass lobes, polygon clipping, small or degenerate regions, immediate activation and release, minimum visible bounds, per-corner smoothing, animated colour, incomplete auxiliary joints, crop coordinate transforms, hand deduplication and short tracking interruptions. The neural tests also execute both bundled ONNX files against changing non-square inputs, check RGB conversion and exercise pending-frame invalidation. The production build is a static site in `dist/`.

### Browser measurements

In a local production-build test, a 960 × 480 simulated 24 FPS camera showed a pair of photographed hands with moving content between them. MediaPipe, the numbered landmark overlay, gesture recognition, mirroring and real model inference ran together. In steady eight-second WebGPU samples with a stable framing gesture, Mosaic displayed 193 fresh style frames in 8.01 seconds (24.1 FPS) and Candy displayed 140 in 8.00 seconds (17.5 FPS). The camera preview delivered 23–24 FPS. A busier run with intermittent tracking delivered about 8 fresh Mosaic frames per second. These measurements depend on hardware, crop size, system load and whether both hands maintain the gesture.

In a separate eight-second sample per style with the same simulated camera, Cyberpunk and Pixel art each displayed 192 new results in 8.00 seconds. AnimeGANv2 displayed 190 in 8.01 seconds with WebGPU. Its WASM fallback also passed the polygon tests.

Separate pixel checks exercised the styles on triangle, quadrilateral and hourglass masks, including mirror transforms. Both WebGPU and single-threaded WASM preserved every pixel outside the rasterised mask. The original frame stayed intact and zero opacity or gesture release restored the complete live image. These checks used a simulated input stream.

## Camera and tracking issues

- **Access blocked** — Allow camera access for this origin in the browser's site settings, then restart the camera.
- **Camera unavailable** — Connect a camera, close other applications using it or choose another camera.
- **Tracking unavailable** — Check that installation completed and the local model and WASM files are accessible. Stop and restart the camera. MediaPipe attempts GPU acceleration first and can fall back to CPU.
- **Show both thumbs and index fingers** — Bring both hands into view. Enable **Hand landmarks** to see where the tracker places each thumb tip (**04**) and index tip (**08**).

## Neural model sources

Mosaic and Candy are feed-forward Fast Neural Style Transfer networks. Both are bundled locally. The model-specific guide lists BSD-3-Clause and the Hugging Face metadata labels the distributions Apache-2.0. Both notices and the original and bundled SHA-256 hashes are in `public/models/`. AniFrame makes the spatial dimensions dynamic and uses the original trained parameters. To reproduce the conversion, run `python scripts/prepare-style-model.py <official-model.onnx> <output.onnx>` in an environment with `onnx==1.19.1`. [Mosaic](https://huggingface.co/onnxmodelzoo/mosaic-9) · [Candy](https://huggingface.co/onnxmodelzoo/candy-9) · [Model Zoo implementation notes](https://github.com/onnx/models/tree/main/validated/vision/style_transfer/fast_neural_style)

**Anime** uses Xin Chen’s original AnimeGANv2 Shinkai checkpoint. The author offers free non-commercial use and requires separate authorisation for commercial use. On first use AniFrame downloads a pinned model file from the author’s repository. AniFrame checks its SHA-256 and caches the verified bytes when browser storage permits. Subsequent sessions can reuse that cache offline. Only the model download contacts GitHub. [AnimeGANv2 terms and examples](https://github.com/TachibanaYoshino/AnimeGANv2#license) · [Original checkpoint](https://github.com/TachibanaYoshino/AnimeGANv2/blob/724b5ce75185c2e838d30c9077dbb967ab034254/pb_and_onnx_model/Shinkai_53.onnx)

For a self-hosted setup under those terms, place the exact checkpoint on your own server and set `VITE_ANIME_MODEL_URL` to its URL before starting Vite or building. The required SHA-256 is `4b57475c2bdc71348a52e6d495abc9e346242619fdb0e519a2957c7c7885c4bb`. If the first download fails, reconnect and reselect Anime. Cyberpunk and Pixel art use built-in Canvas filters and do not require any model weights.

## Model and artwork

The hand tracking asset is Google's version 1 float16 Hand Landmarker bundle. Its SHA-256 is `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. [Google's Hand Landmarker documentation](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker/web_js) · [Model download](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)

The lavender alpine landscape in `public/assets/standby.png` is a static illustration created with the built-in image generation tool. It appears while the camera is off. Runtime processing is entirely local to the browser.

<details>
<summary>Standby artwork prompt</summary>

Wide 16:9 cinematic pixel-art landscape wallpaper for a retro handheld camera's standby screen. Meticulously crafted 1990s 16-bit adventure game environment, obvious crisp square pixels, stepped silhouettes and dithered pixel clusters. A high alpine valley at lavender twilight, a very small crescent moon high on the right, a night sky gradient of deep muted indigo and dusty lilac with a few tiny pixel stars and long thin broken stratified pink-lavender clouds. Layers of craggy lavender and grape mountain ridges on the horizon, bold dark pine forests on both sides especially right and far left, a narrow glittering lavender lake and river in the lower middle leading into the distance. Low dark shoreline rocks and spruce silhouettes at bottom. The centre of the picture has airy quieter mauve atmospheric depth suitable for white UI text. Restrained analogue game palette with deep blueberry-black, plum, dusty rose, soft periwinkle and pale purple light on water. Flat full bleed artwork only. No text, no typography, no overlays, no border, no frames, no icons, no people. Landscape composition.

</details>
