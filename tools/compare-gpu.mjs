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
const frames = [0, 30, 60, 90, 119];
const out = resolve('out');
await mkdir(out, {recursive: true});
const dir = await mkdtemp(join(out, 'backend-'));
let browser;

async function capture(backend) {
  const page = await browser.newPage({viewport: {width: 640, height: 360}, deviceScaleFactor: 1});
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.origin === origin ? route.continue() : route.abort();
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') console.log(backend + ': ' + m.text()); });
  try {
    await page.goto(origin);
    await page.waitForFunction(() => window.framegraph);
    const start = performance.now();
    const meta = await page.evaluate(kind => window.framegraph.start(kind), backend);
    const captured = [];
    for (const frame of frames) {
      await page.evaluate(frame => window.framegraph.draw(frame), frame);
      const buffer = await page.locator('#scene').screenshot({animations: 'disabled'});
      await writeFile(join(dir, backend + '-' + frame + '.png'), buffer);
      const png = PNG.sync.read(buffer);
      if (png.width !== 640 || png.height !== 360) throw Error('unexpected screenshot size');
      captured.push(png);
    }
    if (errors.length) throw Error(errors.join('\n'));
    return {...meta, captureMs: Math.round(performance.now() - start), captured};
  } finally { await page.close(); }
}

function compare(a, b) {
  let total = 0, changed = 0, aboveEight = 0;
  let colors = new Set();
  for (let i=0; i<a.data.length; i+=4) {
    const d = [0, 1, 2].map(c => Math.abs(a.data[i+c] - b.data[i+c]));
    total += d[0] + d[1] + d[2];
    const max = Math.max(...d);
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
  const gl = await capture('webgl'), gpu = await capture('webgpu');
  const metrics = frames.map((frame, i) => ({frame, ...compare(gl.captured[i], gpu.captured[i])}));
  for (const mode of [gl,gpu]) {
    const motion = compare(mode.captured[0], mode.captured[2]);
    if (motion.colors < 30 || motion.aboveEightPixels < 500) throw Error(mode.backend + ' capture is blank or static');
  }
  const report = {resolution: [640,360], frames, webGLCaptureMs: gl.captureMs,
    webGPUCaptureMs: gpu.captureMs, webGPUAdapter: gpu.adapter, metrics};
  await writeFile(join(dir, 'report.json'), JSON.stringify(report,null,2) + '\n');
  console.log(JSON.stringify(report,null,2));
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY,
      '\n### WebGL vs confirmed WebGPU (Chromium, 640×360)\n\n' +
      '| Frame | Mean absolute RGB difference (0–255) | Pixels with any channel difference > 8 |\n|---:|---:|---:|\n' +
      metrics.map(m => '| ' + m.frame + ' | ' + m.meanAbsRgb + ' | ' + m.aboveEightPixels + ' |').join('\n') + '\n');
  }
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
