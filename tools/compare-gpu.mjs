import {chromium} from 'playwright';
import {PNG} from 'pngjs';
import {createServer} from 'node:http';
import {mkdir, mkdtemp, readFile, writeFile, appendFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {performance} from 'node:perf_hooks';

const paths = new Map([
  ['/', 'tools/gpu-harness.html'],
  ['/scene.mjs', 'src/three-scene.mjs'],
  ['/pose.mjs', 'src/pose.mjs'],
  ...['three.module.js','three.core.js','three.webgpu.js','three.webgpu.nodes.js','three.tsl.js'].map(x => ['/three/' + x, 'node_modules/three/build/' + x]),
]);
const server = createServer(async (req, res) => {
  const path = paths.get(req.url);
  if (!path || req.method !== 'GET') { res.writeHead(404).end(); return; }
  try {
    const body = await readFile(path);
    res.writeHead(200, {'Content-Type': path.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8'});
    res.end(body);
  } catch { res.writeHead(404).end(); }
});
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const origin = 'http://127.0.0.1:' + server.address().port;
const frames = Array.from({length: 120}, (_, i) => i);
const sampleFrames = new Set([0, 30, 60, 90, 119]);
const out = resolve('out');
await mkdir(out, {recursive: true});
const dir = await mkdtemp(join(out, 'backend-'));
let browser;

async function setup(backend) {
  const page = await browser.newPage({viewport: {width: 640, height: 360}, deviceScaleFactor: 1});
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log(backend + ': ' + m.text()); });
  await page.goto(origin);
  await page.waitForFunction(() => window.framegraph);
  const meta = await page.evaluate(kind => window.framegraph.start(kind), backend);
  return {...meta, errors, async capture(frame) {
    const data = await page.evaluate(frame => window.framegraph.capture(frame), frame);
    const png = new PNG({width: 640, height: 360});
    png.data = Buffer.from(data, 'base64');
    if (png.data.length !== 640 * 360 * 4) throw Error('Unexpected image byte count');
    if (sampleFrames.has(frame)) await writeFile(join(dir, backend + '-' + frame + '.png'), PNG.sync.write(png));
    return png;
  }};
}

function compare(a, b) {
  let total = 0, changed = 0, aboveEight = 0;
  let colors = new Set();
  for (let i=0; i<a.data.length; i+=4) {
    const red = Math.abs(a.data[i] - b.data[i]);
    const green = Math.abs(a.data[i+1] - b.data[i+1]);
    const blue = Math.abs(a.data[i+2] - b.data[i+2]);
    total += red + green + blue;
    const max = Math.max(red, green, blue);
    if (max > 0) changed++;
    if (max > 8) aboveEight++;
    colors.add(a.data[i] * 65536 + a.data[i+1] * 256 + a.data[i+2]);
  }
  return {meanAbsRgb: +(total / (a.width * a.height * 3)).toFixed(3),
    changedPixels: changed, aboveEightPixels: aboveEight, colors: colors.size};
}

try {
  // Software GPU is deliberately enabled only for the trusted, loopback demo.
  browser = await chromium.launch({channel: 'chromium', headless: true, args: [
    '--enable-unsafe-webgpu','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-vulkan-surface'
  ]});
  const gl = await setup('webgl'), gpu = await setup('webgpu');
  const metrics = [], elapsedStart = performance.now();
  let firstGl, firstGpu, motionGl, motionGpu;
  for (const frame of frames) {
    const a = await gl.capture(frame), b = await gpu.capture(frame);
    metrics.push({frame, ...compare(a, b)});
    if (frame === 0) { firstGl = a; firstGpu = b; }
    if (frame === 60) { motionGl = compare(firstGl, a); motionGpu = compare(firstGpu, b); }
  }
  if (gl.errors.length || gpu.errors.length) throw Error([...gl.errors, ...gpu.errors].join('\n'));
  const worstMean = metrics.reduce((worst, m) => m.meanAbsRgb > worst.meanAbsRgb ? m : worst);
  const worstPixels = metrics.reduce((worst, m) => m.aboveEightPixels > worst.aboveEightPixels ? m : worst);
  const summary = {resolution: [640,360], framesCompared: metrics.length,
    elapsedMs: Math.round(performance.now()-elapsedStart), webGPUAdapter: gpu.adapter,
    worstMean, worstPixels, motionGl, motionGpu,
    limits: {meanAbsRgb: 0.5, fractionAboveEight: 0.01}};
  await writeFile(join(dir, 'report.json'), JSON.stringify({...summary, metrics},null,2) + '\n');
  console.log(JSON.stringify(summary,null,2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      '\n### WebGL vs confirmed WebGPU (Chromium, 640×360)\n\n' +
      '- Frames compared: ' + metrics.length + '\n' +
      '- Largest mean absolute RGB difference (0–255): ' + worstMean.meanAbsRgb + ' (frame ' + worstMean.frame + ')\n' +
      '- Most pixels with a channel difference above 8: ' + worstPixels.aboveEightPixels + ' of 230400 (frame ' + worstPixels.frame + ')\n');
  }
  for (const motion of [motionGl,motionGpu]) {
    if (motion.colors < 30 || motion.aboveEightPixels < 500) throw Error('A capture is blank or static');
  }
  if (metrics.length !== 120 || worstMean.meanAbsRgb > summary.limits.meanAbsRgb ||
      worstPixels.aboveEightPixels / (640*360) > summary.limits.fractionAboveEight) {
    throw Error('Full sequence did not meet the software-backend comparison threshold');
  }
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
