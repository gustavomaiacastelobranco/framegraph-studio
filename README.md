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

The tested path uses the Three.js WebGL renderer through Chromium's software
backend. Same-run repeatability does not imply matching output across GPUs
or driver versions. WebGPU, hardware comparison, and adapter-loss handling
are not implemented yet. Top-level dependency versions are pinned; add a
lockfile before making cross-environment reproducibility claims.

## Next milestones

1. Add an equivalent Three.js WebGPU renderer behind the same scene interface.
   Validate actual backend selection and compare against WebGL with pixel
   tolerances, not exact equality across drivers.
2. Add a manifest adapter for Render Manifest Checker, named layers and a
   machine-readable render report.
3. Build a preview with a frame-diff overlay, then add offline export presets.
