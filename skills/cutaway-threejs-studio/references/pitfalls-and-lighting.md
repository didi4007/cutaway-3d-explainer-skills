# 实战避坑手册：Three.js 3D 剖面科普视频工程

以下 6 条均来自真实项目（`闻香识白酒`，76.15s / 1080×1920 / 60fps）的实机踩坑与修复验证。

## 1. ExFAT 外置盘不支持符号链接

- **现象**：在 macOS ExFAT 移动硬盘上裸跑 `npm install` 或创建 Python `.venv` 会报 `EPERM` / symlink 错误，或 `vite: command not found`。
- **解法**：
  - 安装依赖强制使用 `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --no-bin-links`；
  - `package.json` 的 script 写 `node ./node_modules/vite/bin/vite.js` 而非裸写 `vite`；
  - 用 `uv run --with faster-whisper --with numpy python3 ...` 运行 Whisper，环境缓存会自动落在系统 APFS 盘的 `~/.cache/uv`。

## 2. `faster-whisper` 触发 PyAV `metadata_errors` 崩溃

- **现象**：`TypeError: open() got an unexpected keyword argument 'metadata_errors'`。
- **解法**：不要把音频路径直接传给 `model.transcribe(path)`。改为先用 `ffmpeg` 解码为 16kHz 单声道 `f32le` PCM 字节流，转为 `np.frombuffer(pcm_bytes, dtype=np.float32)` 后传入 `model.transcribe(audio_np, ...)`，完全绕开 PyAV。

## 3. Three.js `transmission` 玻璃会「吃掉」内部半透明主体

- **现象**：给玻璃外壳设 `transmission > 0` 后，如果内部大脑或零件设了 `transparent: true`，它们会从 Three.js 透射缓冲中直接消失，只剩几个孤零零的不透明零件。
- **解法**：
  - 内部雕塑主体（如玉瓷大脑、细胞、骨板）严格保持 `transparent: false`；
  - 外层透明玻璃头壳/罩壳改用 Fresnel 半透明玻璃（`transmission: 0, transparent: true, opacity: 0.24–0.44, depthWrite: false, clearcoat: 1.0`），确保内部解剖结构、流体丝带与星图在所有角度都清晰可见。

## 4. `UnrealBloomPass` 阈值过低导致白瓷和切面过曝成大白块

- **现象**：`RoomEnvironment` (`0.72`) + 高强度 `keyLight` (`2.15`) + `bloom threshold 0.74`，会让白色大脑褶皱、骨板微孔全糊成刺眼白光，丧失立体质感。
- **解法**：
  - 下调 `scene.environmentIntensity` 到 `0.34–0.42`、`keyLight` 到 `1.2–1.35`、`toneMappingExposure` 到 `0.95–1.0`；
  - 把「白瓷」基础色压到冷石膏灰（`#aabccd` / `#b7c6d4`, `roughness: 0.52–0.62`），让褶皱和微孔在光影下自带清晰阴影；
  - 把 `UnrealBloomPass` 阈值提到 `0.95–1.05`，`strength` 压到 `0.26–0.36`，只让 HDR 高能发光体泛光。

## 5. 3D 投影悬浮标注慢一帧、指向空气

- **现象**：调用 `vector.project(camera)` 后，引导线锚点停留在上一个镜头位置，切换阶段时甚至飞到屏幕外。
- **解法**：在 `cameraRig.sample(t)` 中调用 `camera.lookAt(targetOut)` 后，**立刻紧跟 `camera.updateMatrixWorld(true)`**，再执行标注坐标投影。同时根据引导线向左还是向右延伸，分别预留充足的水平安全边距防止标签文字裁切。

## 6. CSS `transition` 破坏逐帧渲染的字节级确定性

- **现象**：`seekTo(48) → seekTo(12) → seekTo(48)` 两次截图 PNG 大小不一致（差几 KB）。
- **解法**：在 `?hud=0` 渲染模式（`body.render-mode`）下强制关闭字幕和顶栏的过渡动画：
  ```css
  body.render-mode #caption-box,
  body.render-mode .cap-word,
  body.render-mode #top-badge {
    transition: none !important;
  }
  ```
  修复后实测 `Buffer.compare(bufA, bufB) === 0`（逐字节完全一致）。

## 附加细节：无头 Chromium 图标 404 与音频请求日志

- 在 `index.html` 中内置极简 SVG Data-URI favicon，消除 `favicon.ico` 404 报错。
- Chromium 加载 WAV Range 请求时常产生 `net::ERR_ABORTED` 的正常探测取消日志；质检脚本只需关注 `console.error`、`pageerror` 与非音频资源的 HTTP `>= 400`。
