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
  const plan = JSON.parse(fs.readFileSync(path.join(args.projectDir, 'shots.json'), 'utf8'));
  const labels = ['Start', 'Early Middle', 'Deep Middle', 'Near-Ending', 'Final Ending'];
  const names = ['01_start_hook', '02_early_cutaway', '03_deep_mechanism', '04_near_climax', '05_final_ending'];
  if (plan.provisional !== false || plan.shots?.length !== labels.length ||
      !Number.isFinite(timeline.duration) || !Number.isFinite(plan.duration) || Math.abs(plan.duration - timeline.duration) > 1/60)
    throw Error('Need five voice-aligned shots in shots.json');
  const shots = plan.shots.map(({start,end,key,action}, i) => {
    const segment = timeline.scenes?.[labels[i]];
    const [a,b] = action ?? [];
    const last = i ? plan.shots[i-1].end : 0;
    if (![start,end,key,a,b,segment?.start,segment?.end].every(Number.isFinite) ||
        Math.abs(start-last) > 1e-5 || Math.abs(start-segment.start) > 1/60 ||
        Math.abs(end-segment.end) > 1/60 || (i === 4 && Math.abs(end-timeline.duration) > 1/60) ||
        !(0 <= start && start <= key && key < end && start <= a && a < b && b <= end))
      throw Error('Invalid timing or action region, shot ' + (i+1));
    return {name:names[i]+'.png', t:key, start, poses:[a,(a+b)/2,Math.max(a,Math.min(b,end-1/60))]};
  });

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

    if (!audioCheck.exists || !Number.isFinite(audioCheck.duration) || audioCheck.readyState < 1 ||
        !(Math.abs(audioCheck.duration - timeline.duration) <= .15)) errors.push('Missing or mismatched narration');
    async function capture(t, name) {
      await page.evaluate(seconds => window.seekTo(seconds), t);
      await page.evaluate(() => new Promise(requestAnimationFrame));
      await page.screenshot({ path:path.join(args.outDir, name), animations:'disabled' });
    }
    const clean = await page.evaluate(() => typeof window.setReviewClean === 'function');
    if (!clean) errors.push('Missing window.setReviewClean');
    for (const [i,shot] of shots.entries()) {
      await capture(shot.t, shot.name);
      if (i) {
        await capture(Math.max(0,shot.start-1/60), 'cut'+i+'-0.png');
        await capture(shot.start, 'cut'+i+'-1.png');
      }
      if (clean) await page.evaluate(() => window.setReviewClean(true));
      for (const [j,t] of shot.poses.entries()) await capture(t, 'motion'+i+'-'+j+'.png');
      if (clean) await page.evaluate(() => window.setReviewClean(false));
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

    const hiddenHud = () => hudPage.evaluate(() => {
      const el = document.getElementById('preview-hud');
      return !el || el.hidden || el.classList.contains('hud-hidden') || getComputedStyle(el).display === 'none';
    });
    if (await hiddenHud()) errors.push('HUD missing or hidden before H');
    await hudPage.keyboard.press('KeyH');
    await hudPage.waitForTimeout(120);
    const hidden = await hiddenHud();
    if (!hidden) errors.push('H key did not hide HUD');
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
