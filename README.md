# FrameGraph Studio

A private rendering lab for reproducible video from code. The first scene,
Reactor Study, is original silent 3D: an orbiting camera, rotating rings
and an animated core, all driven by frame number rather than wall-clock time.

```sh
npm install --no-package-lock
npm test
npm run verify
```

Verification renders the 5-second Remotion composition twice at 640×360,
24 fps. It expects exactly 120 PNGs per pass, compares corresponding files
byte-for-byte via SHA-256, and checks that the central scene actually changes.
The report and both PNG sequences are written to a fresh `out/verify-*`
directory. The timing includes renderer overhead; it is not a GPU benchmark.

The Remotion export uses Three.js WebGL in Chromium. Same-run repeatability
does not imply matching output across GPUs or driver versions.

## Compare graphics backends

Run `npx playwright install chromium` and `npm run compare:gpu`.
The local Chromium harness captures five frames of the same Three.js scene
in WebGL and WebGPU, rejects silent WebGL fallback, and writes PNGs plus RGB
difference metrics to `out/backend-*`. It tests a software graphics path,
not a physical GPU. These are comparison captures, not a WebGPU Remotion export.
Frames are read back from offscreen RGBA targets at native resolution. Timing
includes browser setup, buffer readback, and PNG encoding; it is not a GPU benchmark. Top-level dependency versions are pinned; add a
lockfile before making cross-environment reproducibility claims.

## Next milestones

1. Add WebGPU to full Remotion export, compare using a physical GPU, and
   define pixel tolerance and adapter-loss handling based on those results.
2. Add a manifest adapter for Render Manifest Checker, named layers and a
   machine-readable render report.
3. Build a preview with a frame-diff overlay, then add offline export presets.
