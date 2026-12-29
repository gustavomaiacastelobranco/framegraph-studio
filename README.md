# FrameGraph Studio

A rendering lab for reproducible video from code. The first scene,
Reactor Study, is original silent 3D: an orbiting camera, rotating rings
and an animated core, all driven by frame number rather than wall-clock time.

```sh
npm ci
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
The local Chromium harness compares all 120 frames of the same Three.js scene
in WebGL and WebGPU, rejects silent WebGL fallback, and writes five pairs of sample PNGs plus RGB
difference metrics to `out/backend-*`. It tests a software graphics path,
not a physical GPU. These are comparison captures, not a WebGPU Remotion export.
Frames are read back from offscreen RGBA targets at native resolution. Comparison uses a fixed tolerance for this scene: each frame must have a mean
absolute RGB difference no greater than 0.5 on the 0–255 scale, with no more than 1% of its
pixels changing by more than eight levels in any channel. The results are not
a hardware performance benchmark. Dependency versions are locked via npm.

## Next milestones

1. Add WebGPU to full Remotion export, compare using a physical GPU, and
   define pixel tolerance and adapter-loss handling based on those results.
2. Add a manifest adapter for Render Manifest Checker, named layers and a
   machine-readable render report.
3. Build a preview with a frame-diff overlay, then add offline export presets.

## Source and dependencies

The project source is [MIT-licensed](LICENSE). Dependencies have their own
terms; see the [Remotion license and terms](https://www.remotion.dev/docs/license).
The release is a research/demo project, not a hosted editor or a full WebGPU
video exporter. The Render determinism workflow also produces a silent MP4 demo.
