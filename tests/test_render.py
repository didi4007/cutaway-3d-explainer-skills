import json, os, subprocess, tempfile, time, unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
STUDIO = ROOT / 'skills/cutaway-threejs-studio'
NODE_MODULES = Path(os.environ.get('TEST_MODULES', ROOT / 'node_modules')).resolve()
OUTPUT = 'final_3d_explainer.mp4'

def run(*args, cwd, check=True):
    return subprocess.run(args, cwd=cwd, text=True, capture_output=True, check=check, timeout=60)

class Render(unittest.TestCase):
    def setUp(self):
        self.work = tempfile.TemporaryDirectory()
        self.addCleanup(self.work.cleanup)
        self.root = Path(self.work.name)
        for name in ['assets', 'dist', 'src']:
            (self.root / name).mkdir()
        (self.root / 'node_modules').symlink_to(NODE_MODULES)
        (self.root / 'package.json').write_text('{"type":"module"}')
        self.out = self.root / OUTPUT
        self.out.write_bytes(b'last good film')
        self.timeline()
        self.scene()
        run('ffmpeg', '-v', 'error', '-f', 'lavfi', '-i', 'sine=d=0.25:r=48000', 'assets/voice.wav', cwd=self.root)

    def timeline(self, audio='voice.wav', duration=0.25):
        data = dict(duration=duration, audioMeta=dict(file=audio))
        (self.root / 'src/timeline.json').write_text(json.dumps(data))

    def scene(self, extra=''):
        (self.root / 'dist/index.html').write_text('''<!doctype html><link rel="icon" href="data:,">
            <style>body {background:#258}</style><h1>字幕</h1>
            <script>window.__SCENE_READY__=true
            window.seekTo=t=>{
              document.body.style.background=t<0.12?'#258':'#c32'
              document.querySelector('h1').textContent='字幕'+t.toFixed(3)
              ''' + extra + '}</script>')

    def render(self, ok=False):
        start = time.monotonic()
        result = run('node', STUDIO / 'scripts/render.js', cwd=self.root, check=False)
        print(self._testMethodName, round(time.monotonic()-start,3), flush=True)
        self.assertFalse(list(self.root.glob('*.part*')))
        if ok:
            self.assertEqual(result.returncode, 0, result.stderr[-1000:])
        else:
            self.assertEqual(self.out.read_bytes()[:15], b'last good film')
            self.assertNotEqual(result.returncode, 0)
        return result.stderr

    def test_normal(self):
        self.render(ok=True)
        report = run('ffprobe','-v','error','-show_streams','-of','json',OUTPUT,cwd=self.root)
        v,a = json.loads(report.stdout)['streams']
        self.assertEqual((v['codec_name'],v['width'],v['height'],v['r_frame_rate'],int(v['nb_frames'])),
                         ('h264',1080,1920,'60/1',15))
        self.assertEqual(a['codec_name'],'aac')
        self.assertAlmostEqual(float(a['duration']),0.25,delta=1/60)

    def test_wrong_voice(self):
        self.timeline('assets/missing.wav')
        self.assertIn('missing.wav', self.render())

    def test_mismatched_duration(self):
        self.timeline(duration=0.5)
        self.assertIn('duration', self.render().lower())

    def test_seek_failure(self):
        self.scene("if(t>0.15) throw Error('bad frame')")
        self.assertIn('bad frame', self.render())

    def test_silent_voice(self):
        run('ffmpeg','-v','error','-f','lavfi','-i','anullsrc','-t','0.25','assets/silent.wav',cwd=self.root)
        self.timeline('assets/silent.wav')
        self.assertIn('Silent',self.render())

    def test_cancel(self):
        self.scene("return new Promise(done=>setTimeout(done,90))")
        child = subprocess.Popen(['node',STUDIO/'scripts/render.js'],cwd=self.root,
                                 stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        try:
            deadline = time.monotonic()+12
            while not list(self.root.glob('*.part*')) and child.poll() is None:
                if time.monotonic()>deadline:
                    self.fail('Encoder did not start')
                time.sleep(0.02)
            child.terminate()
            self.assertNotEqual(child.wait(timeout=10),0)
            self.assertEqual(self.out.read_bytes(),b'last good film')
            self.assertFalse(list(self.root.glob('*.part*')))
        finally:
            if child.poll() is None:
                child.kill()
                child.wait()

    def preview_plan(self):
        labels = ['Start','Early Middle','Deep Middle','Near-Ending','Final Ending']
        shots = [dict(start=i*13,end=(i+1)*13,key=i*13+4,action=[i*13+1,i*13+10],
                      roi=[0,0,1,1],reference='ref.png') for i in range(5)]
        (self.root/'shots.json').write_text(json.dumps(dict(shots=shots,duration=65,provisional=False)))
        (self.root/'src/timeline.json').write_text(json.dumps(dict(duration=65,scenes=dict(zip(labels,shots)))))
        run('ffmpeg','-v','error','-f','lavfi','-i','color=s=32x32','-frames:v','1','ref.png',cwd=self.root)
        return shots

    def test_missing_plan(self):
        r = run('node',STUDIO/'scripts/qa_verify.mjs','--url','http://127.0.0.1:1','--out-dir','frames',cwd=self.root,check=False)
        self.assertIn('shots.json',r.stderr)

    def test_misaligned_preview(self):
        shots = self.preview_plan()
        shots[2]['start'] += 1
        (self.root/'shots.json').write_text(json.dumps(dict(shots=shots,duration=65,provisional=False)))
        r = run('node',STUDIO/'scripts/qa_verify.mjs','--url','http://127.0.0.1:1','--out-dir','frames',cwd=self.root,check=False)
        self.assertIn('Invalid timing or action region, shot 3',r.stderr)

    def test_broken_preview(self):
        self.preview_plan()
        html = self.root / 'dist/index.html'
        html.write_text(html.read_text()+'<div id="preview-hud">Visible</div><script>window.setReviewClean=()=>{}</script>')
        server = ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=self.root/'dist'))
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        Thread(target=server.serve_forever,daemon=True).start()
        url = 'http://127.0.0.1:'+str(server.server_port)
        r = run('node',STUDIO/'scripts/qa_verify.mjs','--url',url,'--out-dir','frames',cwd=self.root,check=False)
        self.assertNotEqual(r.returncode,0)
        self.assertIn('Missing or mismatched narration',r.stdout+r.stderr)
        self.assertIn('H key did not hide HUD',r.stdout+r.stderr)
        for frame in ('motion2-0.png','motion2-1.png','motion2-2.png','cut2-0.png','cut2-1.png'):
            self.assertTrue((self.root/'frames'/frame).exists())

    def test_shader_failure(self):
        self.scene("if(t>0.15) console.error('shader failed')")
        self.assertIn('shader failed', self.render())

if __name__ == '__main__':
    unittest.main()
