import {bundle} from '@remotion/bundler';
import {renderFrames, selectComposition} from '@remotion/renderer';
import {createHash} from 'node:crypto';
import {appendFile, mkdir, mkdtemp, readdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {PNG} from 'pngjs';

const root = resolve('out');
await mkdir(root, {recursive: true});
const run = await mkdtemp(join(root, 'verify-'));
const serveUrl = await bundle({entryPoint: resolve('src/index.tsx')});
const chromiumOptions = {gl: 'swangle'};
const composition = await selectComposition({serveUrl, id: 'FrameGraphReactor', chromiumOptions});

async function capture(name) {
  const outputDir = join(run, name);
  await mkdir(outputDir);
  const start = performance.now();
  await renderFrames({composition, serveUrl, outputDir, imageFormat: 'png', chromiumOptions, concurrency: 1});
  const ms = Math.round(performance.now() - start);
  const names = (await readdir(outputDir)).filter(n => n.endsWith('.png')).sort();
  if (names.length !== composition.durationInFrames) throw Error(name + ' frame count differs from composition');
  return {ms, names, outputDir};
}

const a = await capture('pass-a'), b = await capture('pass-b');
const digest = buffer => createHash('sha256').update(buffer).digest('hex');
const different = [], hashes = [];
for (const [i, name] of a.names.entries()) {
  if (name !== b.names[i]) throw Error('Frame naming changed between passes');
  const first = digest(await readFile(join(a.outputDir, name)));
  const second = digest(await readFile(join(b.outputDir, name)));
  hashes.push(first);
  if (first !== second) different.push(name);
}
const readFrame = async i => PNG.sync.read(await readFile(join(a.outputDir, a.names[i])));
const first = await readFrame(0);
const middle = await readFrame(Math.floor(a.names.length / 2));
if (first.width !== composition.width || first.height !== composition.height || middle.width !== first.width || middle.height !== first.height)
  throw Error('Unexpected image dimensions');

// Ignore UI text around the edges so the motion check measures the scene itself.
let changedPixels = 0;
const colors = new Set();
for (let y = Math.floor(first.height / 4); y < Math.floor(first.height * .75); y++) {
  for (let x = Math.floor(first.width / 4); x < Math.floor(first.width * .75); x++) {
    const i = (y * first.width + x) * 4;
    colors.add(first.data[i] * 65536 + first.data[i + 1] * 256 + first.data[i + 2]);
    if (first.data[i] !== middle.data[i] || first.data[i + 1] !== middle.data[i + 1] || first.data[i + 2] !== middle.data[i + 2])
      changedPixels++;
  }
}
const report = {backend: 'Three.js WebGL / Chromium swangle', framesPerPass: a.names.length, fps: composition.fps,
  size: [composition.width, composition.height], elapsedMs: [a.ms, b.ms], mismatches: different,
  centralColors: colors.size, movedPixels: changedPixels, firstFrameSha256: hashes[0]};
await writeFile(join(run, 'report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (process.env.GITHUB_STEP_SUMMARY) {
  await appendFile(process.env.GITHUB_STEP_SUMMARY,
    '\n### FrameGraph render verification\n\n' +
    '- Frames per pass: ' + report.framesPerPass + '\n' +
    '- Mismatched PNGs: ' + different.length + '\n' +
    '- Changed central pixels between frame 0 and the midpoint: ' + changedPixels + '\n' +
    '- Render passes (ms, including renderer overhead): ' + a.ms + ', ' + b.ms + '\n');
}
if (different.length || colors.size < 30 || changedPixels < 500) {
  throw Error('Expected repeatable captures of a non-static 3D scene');
}
