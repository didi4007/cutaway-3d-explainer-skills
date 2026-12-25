#!/usr/bin/env node
// Run from the built project after preview approval. Capture the whole stage, including DOM captions.
import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { pipeline } from 'node:stream/promises'
import { createRequire } from 'node:module'

const require = createRequire(path.resolve('package.json'))
const output = 'final_3d_explainer.mp4'
const temp = output + '.part-' + process.pid + '.mp4'
const width = 1080, height = 1920, fps = 60
const {duration, audioMeta} = JSON.parse(fs.readFileSync('src/timeline.json', 'utf8'))
const frames = Math.round(duration * fps)
if (!Number.isFinite(duration) || frames < 1) throw Error('Invalid timeline duration')
if (!fs.existsSync('dist/index.html')) throw Error('Missing dist/index.html. Run npm run build first.')

function voiceFile(file) {
  if (file) {
    const candidates = path.basename(file) === file ? ['assets/' + file, file] : [file]
    for (const candidate of candidates) if (fs.statSync(candidate, {throwIfNoEntry:false})?.isFile()) return candidate
    throw Error('Missing narration: ' + file)
  }
  const files = fs.readdirSync('assets').filter(f => !f.startsWith('.') && /\.(wav|mp3|m4a)$/i.test(f))
  if (files.length !== 1) throw Error('Specify audioMeta.file for the final narration')
  return 'assets/' + files[0]
}

const audio = path.resolve(voiceFile(audioMeta?.file))
const check = spawnSync('ffmpeg', ['-hide_banner','-nostats','-i',audio,'-map','0:a:0',
  '-af','aresample=48000,astats=measure_perchannel=none:measure_overall=Number_of_samples+Peak_level',
  '-f','null','-'], {stdio:['ignore','ignore','pipe'], encoding:'utf8'})
if (check.status !== 0) throw check.error || Error(check.stderr)
const samples = Number(check.stderr.match(/Number of samples: (\d+)/)?.[1])
const peak = Number(check.stderr.match(/Peak level dB: (\S+)/)?.[1])
if (!Number.isFinite(peak)) throw Error('Silent or unreadable narration')
if (!(Math.abs(samples / 48000 - duration) <= 1 / fps)) throw Error('Narration duration differs from timeline')

async function* capture(page) {
  let failure
  page.on('pageerror', error => failure = error)
  page.on('console', msg => { if (msg.type() === 'error') failure = Error(msg.text()) })
  page.on('response', res => { if (res.status() >= 400) failure = Error(res.status()+' '+res.url()) })
  await page.goto(url, {waitUntil:'load'})
  await page.waitForFunction(() => window.__SCENE_READY__ && typeof window.seekTo === 'function')
  await page.evaluate(() => document.fonts.ready.then(() => true))
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.seekTo(t), i / fps)
    const image = await page.screenshot({animations:'disabled'})
    if (failure) throw failure
    yield image
    if ((i + 1) % 180 === 0) console.log(i + 1, '/', frames)
  }
}

function verify() {
  const {streams:[video, sound]} = JSON.parse(execFileSync('ffprobe',
    ['-v','error','-of','json','-show_streams',temp]))
  if (video?.codec_name !== 'h264' || sound?.codec_name !== 'aac' ||
      video.width !== width || video.height !== height || video.r_frame_rate !== fps + '/1' ||
      Number(video.nb_frames) !== frames || !(Math.abs(sound.duration - video.duration) <= 1 / fps))
    throw Error('Invalid export: check streams, frames and duration')
}

const {chromium} = require('playwright-core')
// Intercept only built files and legacy assets, without an extra Vite server or its exit handlers.
const url = 'http://127.0.0.1/?hud=0'
const roots = ['dist','assets'].filter(p => fs.existsSync(p)).map(p => fs.realpathSync(p) + path.sep)
async function serve(route) {
  try {
    const request = new URL(route.request().url())
    if (request.origin !== new URL(url).origin) return route.abort()
    const name = decodeURIComponent(request.pathname.slice(1)) || 'index.html'
    if (name === 'favicon.ico') return route.fulfill({status:204})
    const file = fs.realpathSync(fs.existsSync(path.join('dist',name)) ? path.join('dist',name) : name)
    if (roots.some(root => file.startsWith(root)) && fs.statSync(file).isFile()) {
      return route.fulfill({path:file})
    }
  } catch {}
  return route.fulfill({status:404})
}
let browser, encoder, stopped, closed
function cancel() {
  stopped = true
  encoder?.kill()
  browser?.close().catch(() => {})
}
process.once('SIGINT', cancel)
process.once('SIGTERM', cancel)
try {
  const mac = process.platform === 'darwin'
  let executablePath = chromium.executablePath()
  if (!fs.existsSync(executablePath)) {
    const cache = path.join(homedir(), 'Library/Caches/ms-playwright')
    const builds = mac && fs.existsSync(cache) ? fs.readdirSync(cache).filter(d => /^chromium-\d+$/.test(d)).sort().reverse() : []
    executablePath = builds.flatMap(d => [
      path.join(cache,d,'chrome-mac-'+process.arch,'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
      path.join(cache,d,'chrome-mac/Chromium.app/Contents/MacOS/Chromium')
    ]).find(p => fs.existsSync(p))
  }
  browser = await chromium.launch({executablePath, handleSIGINT:false, handleSIGTERM:false,
    args:mac ? ['--ignore-gpu-blocklist','--use-angle=metal'] : []})
  if (stopped) throw Error('Render cancelled')
  const page = await browser.newPage({viewport:{width,height}, deviceScaleFactor:1})
  await page.route('**/*', serve)
  encoder = spawn('ffmpeg',['-v','error','-n','-f','image2pipe','-framerate',String(fps),'-i','-',
    '-i',audio,'-map','0:v:0','-map','1:a:0','-c:v','libx264','-crf','16','-preset','fast',
    '-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',temp],
    {stdio:['pipe','ignore','inherit']})
  closed = once(encoder,'close')
  const [[code]] = await Promise.all([closed, pipeline(capture(page), encoder.stdin)])
  if (stopped || code !== 0) throw Error('FFmpeg exited ' + code)
  verify()
  fs.renameSync(temp, output)
  console.log(output, frames, 'frames')
} finally {
  if (encoder?.exitCode === null) encoder.kill()
  await Promise.allSettled([closed, browser?.close()])
  fs.rmSync(temp, {force:true})
}
