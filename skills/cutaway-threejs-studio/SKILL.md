---
name: cutaway-threejs-studio
description: >-
  Builds a deterministic 1080x1920 60fps Vite + Three.js + Playwright + FFmpeg 3D cutaway
  explainer video from 5 reference images and 1 user-supplied voiceover audio file.
  Handles ffprobe inspection, faster-whisper word timestamps, Three.js scene/cutaway/animation,
  synced word-highlight captions, 3D projected callouts, Preview HUD, headless visual QA,
  and confirmed final MP4 export.
  Use when the user provides 5 3D reference frames and a voiceover audio file to build a
  Three.js cutaway explainer video (e.g. "用Three.js做3D剖面视频", "根据5张参考图和旁白生成视频").
---

# Vite + Three.js 3D 剖面视频工作室（cutaway-threejs-studio）

将用户提供的 **5 张 9:16 3D 参考图 + 1 份最终旁白音频** 转化为连续、确定性驱动（`window.seekTo(seconds)`）、可交互预览且可逐帧导出 `1080×1920 @ 60fps` MP4 的完整 3D 剖面科普视频工程。

开始前建议阅读避坑手册：[references/pitfalls-and-lighting.md](./references/pitfalls-and-lighting.md)。

## 一、执行前硬性门禁（缺一不可）

1. **逐一确认附件真实可读**：
   - 5 张参考图片（依次对应 `Start`、`Early Middle`、`Deep Middle`、`Near-Ending`、`Final Ending`）；
   - 1 份完整原始旁白音频（WAV / MP3 / M4A）。
2. 若任何附件缺失或不可读，**立即暂停并明确告知用户**；严禁假设文件存在、严禁私自用 TTS 重新配音、严禁将 5 张图片简单拼成幻灯片。

## 二、标准工程结构

在工作区创建 `Explanation video/<TOPIC_FOLDER>/`：

```text
Explanation video/<TOPIC_FOLDER>/
├── index.html
├── package.json            # script 使用 node ./node_modules/vite/bin/vite.js 兼容 ExFAT
├── vite.config.js          # 支持 /assets Range 请求与音频复制
├── render.js               # 可直接复制自本技能 scripts/render.js
├── assets/
│   ├── reference_1..5.png
│   └── voiceover.<ext>
├── src/
│   ├── main.js             # 入口、音频同步、Preview HUD（H 键显隐）、?hud=0 渲染模式
│   ├── scene.js            # #17212B->#263341 渐变背景、RoomEnvironment、三点光、克制 Bloom
│   ├── models.js           # 按参考图忠实还原外部主体、剖切双半壳、内部结构与微距世界
│   ├── camera.js           # 5 阶段连续运镜（每次 lookAt 后强制 camera.updateMatrixWorld(true)）
│   ├── animation.js        # 纯时间函数 window.seekTo(seconds)，严禁帧累积状态
│   ├── captions.js         # 底部 22% 安全区逐词高亮字幕 + 3D 投影白色引导线标注
│   ├── timeline.json       # 由 extract_timestamps.py 生成并人工按语义边界校准
│   └── styles.css
└── scripts/
    └── extract_timestamps.py
```

## 三、严格执行顺序

### 第 1 步：音频检测与逐词时间戳提取
1. 使用 `ffprobe` 校验音频格式、采样率、声道数与精确总时长 `duration`。
2. 使用 `uv run` 运行通用脚本提取逐词时间戳（避开 ExFAT 盘 `.venv` 问题与 PyAV 崩溃）：
   ```bash
   uv run --with faster-whisper --with numpy python3 scripts/extract_timestamps.py \
     --audio assets/voiceover.wav \
     --out src/timeline.json \
     --model medium \
     --prompt "<填入主题核心专业词，提高中文准确率>"
   ```
3. **完整读取 `src/timeline.json` 并校准**：
   - 修复明显同音错字（绝不改写原意）；
   - 若 ASR 输出单字 token，按语义合并为 2–4 字自然词块并严格继承原字符时间戳；
   - **按语义切换点手动核准 5 个 scene 的 `start`/`end`**，禁止机械五等分！

### 第 2 步：构建 Vite + Three.js 确定性场景
1. **外置盘兼容性**：若项目位于 ExFAT 盘，执行 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --no-bin-links`。
2. **视觉与材质规范**：
   - 深灰蓝 `#17212B` → 石墨灰 `#263341` 摄影棚渐变背景（避免纯黑）；
   - `RoomEnvironment` 环境反射（强度约 `0.35–0.45`，防白瓷过曝）；
   - `UnrealBloomPass` 必须克制（`threshold >= 0.92`, `strength <= 0.36`, `radius <= 0.38`），仅让HDR高能发光体泛光；
   - **重要**：透明玻璃外壳若需清晰展示内部雕塑主体，优先使用 Fresnel 半透明玻璃（`transparent: true, depthWrite: false`）而非重度 `transmission`，同时将内部白瓷主体保持 `transparent: false`；
   - 所有动画统一由 `window.seekTo(seconds)` 驱动，绝不使用 `+= dt` 状态累积。
3. **字幕与标注**：
   - 字幕位于底部约 22% 安全区，每次 2–3 个重点词块，当前朗读词用暖金或冰青高亮；
   - 悬浮标注使用纤细白色引导线与锚点，实时从 3D 世界坐标投影（必须先执行 `camera.updateMatrixWorld(true)`）。
   - 提供可由 **`H`** 键显隐的 Preview HUD（播放/暂停、拖动条、时间读数、5 阶段快捷跳转、同步音频）；URL 含 `?hud=0` 时自动隐藏并关闭字幕 CSS 过渡。

### 第 3 步：构建与无头 Chromium 多时间点自检（严禁只看构建成功！）
1. 执行 `npm run build` 确认零打包错误。
2. 后台启动 Vite 预览服务（默认 `http://127.0.0.1:5173/`）。
3. 运行本技能内置质检脚本：
   ```bash
   node scripts/qa_verify.mjs \
     --url http://127.0.0.1:5173 \
     --project-dir . \
     --out-dir /tmp/qa_frames
   ```
4. **用读图工具逐张目视检查全部截图**（包含 5 个阶段关键帧 + 1 张带 HUD 预览图）：
   - 核查是否忠实对应 5 张参考图、构图是否完整（主体不裁切）、白瓷是否有立体阴影而非过曝、玻璃是否遮挡内部主体、标注引导线是否精准指中目标且不越界、控制台报错是否为 `0`、确定性两次截图是否逐字节一致（`byte-exact: true`）。
   - 发现问题立即修复代码并重新构建 + 复检，直至全部过关。

### 第 4 步：交付预览，确认后再导出 60fps MP4
- **暂停并向用户汇报预览地址、操作方式、时间轴划分与实测结果**。
- **门禁 3**：仅在用户明确回复确认预览效果后，才运行：
  ```bash
  node render.js
  ```
  自动通过 Playwright 无头 Chromium（`1080×1920`, `?hud=0`）逐帧调用 `window.seekTo(frame / 60)` 并经 FFmpeg（`-c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 192k`）完整导出 `final_3d_explainer.mp4`。
