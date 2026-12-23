#!/usr/bin/env node
/**
 * Deterministic 1080x1920 @ 60fps renderer using Playwright Chromium + FFmpeg pipe.
 * Run inside project directory after `npm run build` and explicit user preview approval.
 */

import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const ROOT = process.cwd();
const DIST_DIR = path.join(ROOT, 'dist');
const TIMELINE_PATH = path.join(ROOT, 'src', 'timeline.json');
const OUT_MP4 = path.join(ROOT, 'final_3d_explainer.mp4');

const WIDTH = 1080;
const HEIGHT = 1920;
const FPS = 60;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.svg': 'image/svg+xml',
};

function findAudioPath(timeline) {
  const rel = timeline?.audioMeta?.file;
  if (rel) {
    const p1 = path.join(ROOT, rel);
    if (fs.existsSync(p1)) return p1;
    const p2 = path.join(ROOT, 'assets', path.basename(rel));
    if (fs.existsSync(p2)) return p2;
  }
  const assetsDir = path.join(ROOT, 'assets');
  if (fs.existsSync(assetsDir)) {
    const candidate = fs.readdirSync(assetsDir).find((f) => /\.(wav|mp3|m4a)$/i.test(f) && !f.startsWith('._'));
    if (candidate) return path.join(assetsDir, candidate);
  }
  throw new Error('Could not locate voiceover audio file inside assets/.');
}

function findChromiumExecutable() {
  const cacheRoot = path.join(os.homedir(), 'Library', 'Caches', 'ms-playwright');
  if (fs.existsSync(cacheRoot)) {
    const dirs = fs.readdirSync(cacheRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const dir of dirs) {
      const candidates = [
        path.join(cacheRoot, dir, 'chrome-mac-arm64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(cacheRoot, dir, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
        path.join(cacheRoot, dir, 'chrome-mac', 'Chromium.app', 'Contents', 'MacOS', 'Chromium'),
      ];
      for (const c of candidates) {
        if (fs.existsSync(c)) return c;
      }
    }
  }
  return undefined;
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const cleanPath = (req.url || '/').split('?')[0];
      const rel = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
      let filePath = path.join(DIST_DIR, rel);
      if (!fs.existsSync(filePath)) filePath = path.join(ROOT, rel);
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}/?hud=0` });
    });
  });
}

async function main() {
  if (!fs.existsSync(DIST_DIR)) throw new Error('dist/ not found. Run `npm run build` first.');
  if (!fs.existsSync(TIMELINE_PATH)) throw new Error('src/timeline.json not found.');

  const require = createRequire(path.join(ROOT, 'package.json'));
  const { chromium } = require('playwright-core');

  const timeline = JSON.parse(fs.readFileSync(TIMELINE_PATH, 'utf-8'));
  const audioPath = findAudioPath(timeline);
  const duration = Number(timeline.duration);
  const totalFrames = Math.ceil(duration * FPS);

  console.log(`[render] Audio: ${audioPath}`);
  console.log(`[render] Duration: ${duration.toFixed(6)}s | Frames: ${totalFrames} @ ${FPS}fps | Out: ${OUT_MP4}`);

  const { server, url } = await startStaticServer();
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
      '--use-gl=angle',
      '--use-angle=metal',
      '--enable-unsafe-swiftshader',
    ],
  });

  const ffmpeg = spawn(
    'ffmpeg',
    [
      '-y',
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(FPS),
      '-i', '-',
      '-i', audioPath,
      '-map', '0:v:0',
      '-map', '1:a:0',
      '-c:v', 'libx264',
      '-crf', '16',
      '-preset', 'medium',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      OUT_MP4,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] }
  );

  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof window.seekTo === 'function' && window.__SCENE_READY__ === true, {
      timeout: 30000,
    });

    const t0 = Date.now();
    for (let frame = 0; frame < totalFrames; frame++) {
      const t = Math.min(duration, frame / FPS);
      await page.evaluate((sec) => window.seekTo(sec), t);
      const buf = await page.screenshot({ type: 'png', animations: 'disabled' });
      if (!ffmpeg.stdin.write(buf)) {
        await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
      }
      if (frame % 60 === 0 || frame === totalFrames - 1) {
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        const pct = (((frame + 1) / totalFrames) * 100).toFixed(1);
        console.log(`[render] ${frame + 1}/${totalFrames} (${pct}%) | t=${t.toFixed(2)}s | elapsed=${elapsed}s`);
      }
    }

    ffmpeg.stdin.end();
    await new Promise((resolve, reject) => {
      ffmpeg.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}`))));
    });
    console.log(`[render] Done: ${OUT_MP4}`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
