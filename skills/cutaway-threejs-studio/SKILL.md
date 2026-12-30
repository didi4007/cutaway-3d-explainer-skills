---
name: cutaway-threejs-studio
description: >-
  Stage 4 of the cutaway workflow. Use NVlabs nano-code2video for Three.js or Blender
  scene generation and shot previews. Keep voice alignment, interactive review,
  deterministic captions and approved 1080x1920 60fps delivery.
---

# 3D 剖面工作室 · Nano Code2Video

动笔前按`~/.agents/skills/mengdi-zaoqidian/references/attention-first.md`的十二条检查本次可改的部分。写分镜或构图前，对齐口播首句、首镜里的具体动作、下一镜能解释的机制和封面焦点。试模先静音核动作，再对声核顺序，缩小到目标信息流宽度核主体。已有音频和确认的镜头保持不变，纯技术修复不改稿。独立安装若缺此文件，先按本段检查，再按本阶段原有约定交付。

## 第 4 阶段从这里开始

调用本阶段时，先读 [NVlabs 的 nano-code2video](../nano-code2video/SKILL.md)，再按引擎只读 [Three.js](../nano-code2video/references/threejs.md) 或 [Blender](../nano-code2video/references/blender.md)。同一任务只加载一次。Studio 负责输入、审片和交付，Nano 负责第一版场景代码、动画和试渲染。下文是本项目明确要求，优先保留真实旁白、Vite 预览、字幕、QA 与既有工程文件。不要创建合成旁白、第二套成片驱动，也不要按上游清理建议删除用户文件。

1. 找到项目根目录和本技能实际目录（下称 `STUDIO`，先解析软链接）。已有工程先跑原构建并记录失败镜头和秒数。保留可用模型、字幕和入口。只修问题镜头及必要依赖。新镜头先做难度最高的一镜。
2. 读取五张参考、分镜和时间轴。以 `shots.json` 的 `shots` 为唯一镜头表，顺序是 Start、Early Middle、Deep Middle、Near-Ending、Final Ending。总时长用秒数 `duration`，每镜含 `start,end,key,action:[起,止],roi:[x,y,w,h],cue,watch,reference`，ROI 使用画幅比例。缺表时按已有资料补齐。未对齐时标记 `provisional:true`，只做试模。
3. 核实用户原始 WAV、MP3 或 M4A。用 `ffprobe` 检查时长和音轨，保留原文件和采样率。沿用已核准的 `src/timeline.json`。缺失时按下面命令提取，逐词校正同音字、断句和触发点，按实录修订镜头表和 timeline.scenes 后才设 `provisional:false`。正式制作需要五张参考和最终录音。

```bash
uv run --with faster-whisper --with numpy python3 "$STUDIO/scripts/extract_timestamps.py" --audio assets/voiceover.wav --out src/timeline.json --model medium --prompt "本期术语"
```

## 场景写一次，试渲染与预览共用

- 一张表驱动镜头、动作与相机。复用几何、材质、灯光和缓动。固定随机种子，姿态只依赖绝对时间。先看轮廓、接触和剖切内壁，再看材质、折射和运动。禁止用参考图推拉代替三维动作。不要为了缩行删除物理细节。
- 默认 Three.js。新项目根目录 `scene.js` 提供 `window.initFilm(W,H)`，返回 `{gl,draw(t)}`。使用 `window.SHOTS`，试模脚本会自动注入，Vite 入口从同一 JSON 设置它。试模只支持单模块和 `three`、`three/addons/`，场景不得依赖网页控件。全屏后处理平面设 `frustumCulled=false`。按传入宽高创建 WebGL 缓冲区，像素比 1。每次更新后同步相机与对象矩阵。
- 已有多模块、贴图或 DOM 依赖的工程直接复用 Vite 的 `window.seekTo(t)` 和原 QA 取样，禁止为适配单模块而重写整片。新增的独立部件可单独试模。
- 选用 Blender 时，根目录 `scene.py` 读取同一 `shots.json`，第 1 帧对应 0 秒，60 fps。用 `--python-exit-code 1` 后台试帧。能复用的模型转入原场景。离线渲染的复杂镜头按绝对帧同步到同一预览，保留字幕和审片。Blender 的原生场景无需模拟浏览器 API。若用户明确要求纯 Blender 交付，按官方 Blender 指引处理，保留原音与确认流程。

从工程根目录运行下列试模命令。根目录只放当前引擎的 `scene.js` 或 `scene.py`。数字选镜头，省略时采样五个关键帧和尾帧。输出 `qa/nano-3.jpg` 或 `qa/nano-all.jpg`。Three.js 复用官方 `assets/capture.cjs`，临时副本只改规格行，额外回跳一帧做一致性检查。仅运行受信任的本地场景。

```bash
python3 "$STUDIO/scripts/nano_preview.py" 3
python3 "$STUDIO/scripts/nano_preview.py"
```

先看一张六帧对照图。定位到具体时刻和动作，只重做失败镜头，复查相邻切点。共享函数改动需重查所有受影响镜头。若画面漂移，先查随机数、增量更新、异步加载和缓存，禁止靠加延时掩盖。连续动作需实速及慢放复核。

## 原工程接口与交付

1. 保留 `index.html`、Vite、ES 模块和 `playwright-core`。外置 ExFAT 盘用 `npm install --no-bin-links`，脚本直接调用 `node ./node_modules/vite/bin/vite.js`。构建时将音频与资源复制进 `dist`。遇到环境问题再读[避坑手册](references/pitfalls-and-lighting.md)。
2. 旁白时钟驱动预览。网页的 `window.seekTo(seconds)` 调用同一个 draw 并更新逐词高亮字幕和三维投影标注。加载后设 `window.__SCENE_READY__=true`。提供 `window.setReviewClean(bool)` 隐藏和恢复文字及引导线。`?hud=0` 隐藏控件并关闭过渡，保留字幕。支持播放、暂停、拖动、五镜跳转与 H 键。窄屏控件不能挡住画面。
3. 构建并预览，在工程内执行 `node "$STUDIO/scripts/qa_verify.mjs" --url http://127.0.0.1:5173 --project-dir . --out-dir qa`。检查真实语音、镜头前中后、切点、倒拖重播、HUD 与控制台。实机帧与参考图分开，记录未解决问题。静帧、像素一致或构建成功都不能代替审片。
4. 先交预览。确认用户认可当前版本后，使用本阶段 `scripts/render.js` 作为工程的 `render.js`，保留旧项目的必要定制。只运行一次 `node render.js`。成片包含网页字幕与原旁白，不能只抓 WebGL。核验 `final_3d_explainer.mp4` 的 H.264、AAC、1080×1920、60fps、帧数、首尾和切点。中断后从头重新导出。
