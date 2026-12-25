"""Capture six stage-4 poses without muxing or touching a final film."""
import json
import math
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory, NamedTemporaryFile

nano = Path(__file__).resolve().parents[2] / 'nano-code2video'
plan = json.loads(Path('shots.json').read_text())
shots = plan['shots']
index = sys.argv[1] if len(sys.argv) > 1 else None
if len(shots) != 5 or (index and index not in ('1','2','3','4','5')):
    sys.exit('Expected five shots and optional shot number 1..5')
def valid_number(t):
    return type(t) in (int, float) and math.isfinite(t)

last = 0
for i,s in enumerate(shots,1):
    try:
        start,end,key = s['start'],s['end'],s['key']
        a,b = s['action']
        ok = (all(map(valid_number,[start,end,key,a,b])) and abs(start-last) < 1e-5
              and 0 <= start <= key < end and start <= a < b <= end)
    except (KeyError,TypeError,ValueError):
        ok = False
    if not ok:
        sys.exit(f'Invalid shot {i}: check start/end, key and action')
    last = end
if not valid_number(plan.get('duration')) or abs(last-plan['duration']) >= 1e-5:
    sys.exit('Invalid plan duration')
if index:
    shot = shots[int(index)-1]
    a, b = shot['action']
    b = min(b, shot['end'] - 1/60)
    if not shot['start'] <= a < b:
        sys.exit('Invalid action window')
    times = [a + (b-a)*i/5 for i in range(6)]
else:
    times = [s['key'] for s in shots] + [shots[-1]['end'] - 1/60]
if not all(0 <= t < plan['duration'] for t in times):
    sys.exit('Invalid preview times')
if Path('scene.js').exists() == Path('scene.py').exists():
    sys.exit('Expected exactly one scene.js or scene.py in project root')

with TemporaryDirectory() as tmp:
    work = Path(tmp)
    if Path('scene.js').is_file():
        driver = (nano/'assets/capture.cjs').read_text().splitlines()
        driver[3] = f"const W=1080,H=1920,FPS=60,DUR={float(plan['duration'])},N=Math.round(FPS*DUR)"
        (work/'capture.cjs').write_text('\n'.join(driver)+'\n')
        (work/'scene.js').write_text('window.SHOTS='+json.dumps(shots)+';\n'+Path('scene.js').read_text())
        env = dict(os.environ, NODE_PATH=str(Path('node_modules').resolve()))
        subprocess.run(['node',work/'capture.cjs',work,*map(str,times+[times[1]])],check=True,env=env)
        if (work/'f02.jpg').read_bytes() != (work/'f07.jpg').read_bytes():
            sys.exit('non-deterministic draw(t) after seek')
        pattern = work/'f%02d.jpg'
    else:
        blender = shutil.which('blender') or '/Applications/Blender.app/Contents/MacOS/Blender'
        frames = [1+int(t*60) for t in times]
        subprocess.run([blender,'-b','--factory-startup','--python-exit-code','1','-P','scene.py',
                        '-o',work/'pose####','-F','PNG','-f',','.join(map(str,frames))],check=True)
        for i,frame in enumerate(frames,1):
            shutil.copyfile(work/f'pose{frame:04}.png',work/f'f{i:02}.png')
        pattern = work/'f%02d.png'
    dest = Path('qa')/f'nano-{index or "all"}.jpg'
    dest.parent.mkdir(exist_ok=True)
    with NamedTemporaryFile(dir=dest.parent, suffix='.jpg', delete=False) as f:
        pending = Path(f.name)
    try:
        subprocess.run(['ffmpeg','-v','error','-y','-start_number','1','-i',pattern,'-vf','scale=360:-2,tile=3x2',
                        '-frames:v','1','-q:v','2',pending],check=True)
        if not pending.stat().st_size:
            sys.exit('Missing preview')
        pending.replace(dest)
    finally:
        pending.unlink(missing_ok=True)
    print('seconds:', *(round(t,3) for t in times))
    print(dest)
