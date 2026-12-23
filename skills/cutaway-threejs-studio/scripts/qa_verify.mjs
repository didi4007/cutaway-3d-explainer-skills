#!/usr/bin/env node
/**
 * Generic headless Chromium QA verifier for 9:16 Three.js cutaway explainer projects.
 * Checks: console/page errors, audio metadata loading, 5-stage screenshots, HUD toggle,
 * and byte-exact determinism across window.seekTo jumps.
 *
 * Usage:
 *   node qa_verify.mjs --url http://127.0.0.1:5173 --project-dir . --out-dir /tmp/qa_frames
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';

function parseArgs(argv) {
  const args = {
    url: 'http://127.0.0.1:5173',
    projectDir: process.cwd(),
    outDir: path.join(os.tmpdir(), 'cutaway_qa_frames'),
  };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === '--url' && v) { args.url = v.replace(/\/+$/, ''); i++; }
    else if (k === '--project-dir' && v) { args.projectDir = path.resolve(v); i++; }
    else if (k === '--out-dir' && v) { args.outDir = path.resolve(v); i++; }
  }
  return args;
}

function findChromium() {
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

async function main() {
  const args = parseArgs(process.argv);
  fs.mkdirSync(args.outDir, { recursive: true });

  const pkgPath = path.join(args.projectDir, 'package.json');
  const require = createRequire(pkgPath);
  const { chromium } = require('playwright-core');

  const timelinePath = path.join(args.projectDir, 'src', 'timeline.json');
  if (!fs.existsSync(timelinePath)) {
    throw new Error(`Missing timeline.json at ${timelinePath}`);
  }
  const timeline = JSON.parse(fs.readFileSync(timelinePath, 'utf-8'));
  const s = timeline.scenes || {};
  const mid = (key, fallback) => s[key] ? Number(((s[key].start + s[key].end) * 0.5).toFixed(2)) : fallback;

  const shots = [
    { name: '01_start_hook.png', t: mid('Start', 3.5) },
    { name: '02_early_cutaway.png', t: mid('Early Middle', 14.0) },
    { name: '03_deep_mechanism.png', t: mid('Deep Middle', 30.0) },
    { name: '04_near_climax.png', t: mid('Near-Ending', 50.0) },
    { name: '05_final_ending.png', t: mid('Final Ending', Math.max(1, timeline.duration - 4)) },
  ];

  const executablePath = findChromium();
  const browser = await chromium.launch({
    headless: true,
    executablePath,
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

  const errors = [];
  const badAssets = [];

  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('response', (res) => {
      if (res.status() >= 400) badAssets.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    await page.goto(`${args.url}/?hud=0`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => typeof window.seekTo === 'function' && window.__SCENE_READY__ === true, {
      timeout: 25000,
    });

    const audioCheck = await page.evaluate(async () => {
      const a = document.getElementById('voiceover-audio') || document.querySelector('audio');
      if (!a) return { exists: false };
      if (Number.isNaN(a.duration) || !a.duration) {
        await new Promise((res) => {
          a.addEventListener('loadedmetadata', res, { once: true });
          setTimeout(res, 2500);
        });
      }
      return { exists: true, src: a.src, duration: a.duration, readyState: a.readyState };
    });
    console.log('Audio:', JSON.stringify(audioCheck));

    for (const shot of shots) {
      await page.evaluate((sec) => window.seekTo(sec), shot.t);
      await page.waitForTimeout(80);
      await page.screenshot({ path: path.join(args.outDir, shot.name), animations: 'disabled' });
      console.log(`Saved ${shot.name} @ t=${shot.t}s`);
    }

    // Determinism check
    const tA = shots[3].t;
    const tB = shots[1].t;
    await page.evaluate((sec) => window.seekTo(sec), tA);
    await page.waitForTimeout(60);
    const buf1 = await page.screenshot({ type: 'png', animations: 'disabled' });
    await page.evaluate((sec) => window.seekTo(sec), tB);
    await page.waitForTimeout(60);
    await page.evaluate((sec) => window.seekTo(sec), tA);
    await page.waitForTimeout(60);
    const buf2 = await page.screenshot({ type: 'png', animations: 'disabled' });
    const exact = Buffer.compare(buf1, buf2) === 0;
    console.log(`Determinism byte-exact: ${exact} (${buf1.length} vs ${buf2.length})`);

    // HUD preview capture + H key check
    const hudPage = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
    hudPage.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`hud console.error: ${msg.text()}`);
    });
    await hudPage.goto(args.url, { waitUntil: 'networkidle' });
    await hudPage.waitForFunction(() => window.__SCENE_READY__ === true, { timeout: 25000 });
    await hudPage.evaluate((sec) => window.seekTo(sec), shots[1].t);
    await hudPage.waitForTimeout(100);
    await hudPage.screenshot({ path: path.join(args.outDir, '06_hud_preview.png'), animations: 'disabled' });

    await hudPage.keyboard.press('KeyH');
    await hudPage.waitForTimeout(120);
    const hidden = await hudPage.evaluate(() => {
      const el = document.getElementById('preview-hud');
      return el ? el.classList.contains('hud-hidden') : null;
    });
    console.log(`H key hides HUD: ${hidden}`);
    console.log(`Console/Page errors: ${errors.length}`, errors);
    console.log(`HTTP >=400 responses: ${badAssets.length}`, badAssets);
    console.log(`Screenshots saved to: ${args.outDir}`);

    if (errors.length > 0 || badAssets.length > 0 || !exact) {
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
