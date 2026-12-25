import json, os, subprocess, tempfile, unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / 'skills/cutaway-threejs-studio/scripts/nano_preview.py'
NANO = ROOT / 'skills/nano-code2video'

class Preview(unittest.TestCase):
    def test_routing(self):
        for p in ['SKILL.md', 'skills/cutaway-3d-pipeline/SKILL.md','skills/cutaway-threejs-studio/SKILL.md']:
            self.assertIn('nano-code2video', (ROOT/p).read_text())
        self.assertIn('allow_implicit_invocation: false', (NANO/'agents/openai.yaml').read_text())
        self.assertIn('disable-model-invocation: true', (NANO/'SKILL.md').read_text())
        self.assertTrue((NANO/'assets/capture.cjs').is_file())
        for engine in ['threejs','blender']:
            self.assertTrue((NANO / f'references/{engine}.md').is_file())

    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        (self.root/'node_modules').symlink_to(Path(os.environ.get('TEST_MODULES',ROOT/'node_modules')).resolve())
        shots = [dict(start=i,end=i+1,key=i+.5,action=[i+.1,i+.9]) for i in range(5)]
        (self.root/'shots.json').write_text(json.dumps(dict(duration=5,shots=shots,provisional=True)))
        (self.root/'scene.js').write_text("""
          import * as T from 'three'
          window.initFilm=(w,h)=>{
            const r=new T.WebGLRenderer()
            r.setSize(w,h)
            return {gl:r.getContext(),draw(t){
              if(window.SHOTS.length!==5) throw Error('missing shots')
              r.setClearColor(new T.Color(t/5,0.2,0.1))
              r.clear()
            }}
          }
        """)

    def preview(self, *args):
        return subprocess.run(['python3', SCRIPT, *args], cwd=self.root,
                              text=True,capture_output=True,timeout=60)

    def test_sheet(self):
        for args in [(),('3',)]:
            r = self.preview(*args)
            self.assertEqual(r.returncode,0,r.stderr[-800:])
            self.assertTrue((self.root / r.stdout.strip().splitlines()[-1]).read_bytes().startswith(b'\xff\xd8'))
            self.assertFalse((self.root/'final_3d_explainer.mp4').exists())

    def test_invalid_shot(self):
        self.assertIn('1..5',self.preview('0').stderr)

    def test_invalid_plan(self):
        path = self.root/'shots.json'
        for change in [dict(key=3.5),dict(start=1.9),dict(action=[2.1,3.1]),dict(key=float('nan'))]:
            data = json.loads(path.read_text())
            data['shots'][2] = dict(dict(start=2,end=3,key=2.5,action=[2.1,2.9]),**change)
            path.write_text(json.dumps(data))
            with self.subTest(change=change):
                self.assertIn('Invalid shot 3', self.preview('3').stderr)

    def test_history_dependent_draw(self):
        scene = self.root/'scene.js'
        scene.write_text(scene.read_text().replace('t/5','(window.counter=(window.counter||0)+1)/10'))
        self.assertIn('non-deterministic',self.preview().stderr)

if __name__ == '__main__':
    unittest.main()
