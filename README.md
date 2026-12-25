# cutaway-3d-explainer-skills

将 **「选题筛选 → 60 秒五阶段纯旁白 → 5 张 9:16 3D 剖面参考图 → 原始音频时间戳 + Vite + Three.js + Playwright + FFmpeg 确定性 60fps 剖面科普视频」** 完整工作流封装为 **6 个跨 Agent 通用 Skill**。

遵循通用 Agent Skills 规范，可直接用于 **Antigravity、Claude Code、Codex、Cursor** 等支持 Markdown 技能的 AI 编程助手。

---

## 一键安装与下载

### 方式一：终端一键安装（推荐）

自动拉取最新仓库至 `~/.local/share/cutaway-3d-explainer-skills`，并将全部 6 个 Skill 软链至 `~/.agents/skills/`、`~/.gemini/config/skills/`（如检测到 `~/.claude` 或 `~/.codex` 也会自动建立软链）：

```bash
curl -fsSL https://raw.githubusercontent.com/didi4007/cutaway-3d-explainer-skills/main/install.sh | bash
```

### 方式二：一键下载源码 ZIP 包

- **最新主分支 ZIP 直链**：https://github.com/didi4007/cutaway-3d-explainer-skills/archive/refs/heads/main.zip
- **Releases 版本页**：https://github.com/didi4007/cutaway-3d-explainer-skills/releases

### 方式三：手动克隆

```bash
git clone https://github.com/didi4007/cutaway-3d-explainer-skills.git ~/.local/share/cutaway-3d-explainer-skills
bash ~/.local/share/cutaway-3d-explainer-skills/install.sh
```

---

## 套件包含的 6 个 Skill

| Skill 名称 | 阶段 | 核心能力与产出 |
| :--- | :--- | :--- |
| [`cutaway-3d-pipeline`](./skills/cutaway-3d-pipeline/SKILL.md) | 总控编排 | 串联全流程 4 个原子技能，内置 **3 道人机确认门禁**（选题拍板、必须拿到用户真实旁白、预览确认后才导出 MP4） |
| [`cutaway-topic-scout`](./skills/cutaway-topic-scout/SKILL.md) | 阶段 1 · 选题 | 覆盖人体、机械、航空、自然、科技 5 大领域，筛选 25 个强动态视觉反差选题表 + Top 5 优先制作推荐 |
| [`cutaway-voiceover-script`](./skills/cutaway-voiceover-script/SKILL.md) | 阶段 2 · 旁白 | 严格 60–65 秒五阶段结构（0–8s / 8–20s / 20–35s / 35–52s / 52–65s），输出无括号/时间标记的纯配音稿 + 触发词表 |
| [`cutaway-visual-anchors`](./skills/cutaway-visual-anchors/SKILL.md) | 阶段 3 · 参考图 | 锚点先行 + 4 路并行产出 5 张统一暗调摄影棚风 9:16 竖屏 3D 参考图，双色语义光效统一，落盘并校验尺寸与文字污染 |
| [`cutaway-threejs-studio`](./skills/cutaway-threejs-studio/SKILL.md) | 阶段 4 · 3D 视频 | 校验原始音频、`faster-whisper` 逐词时间戳、Vite + Three.js 确定性 `window.seekTo(seconds)` 动画、动态字幕、3D 投影标注、无头 Chromium 自检与 1080×1920 60fps MP4 导出 |

---
| [`nano-code2video`](./skills/nano-code2video/SKILL.md) | 阶段 4 · 场景生成与试模 | 按需读取当前引擎的官方指引。可通过工作室使用或手动调用。 |

## 第 4 阶段的 Nano Code2Video

安装后沿用原来的总控或工作室入口。使用 [NVlabs/nanolize 单机技能](https://github.com/NVlabs/nanolize/tree/b922c40d157a5a8aa7e4f6f7a6244cc983e04ba3/nano-code2video/skill)，无需 Slurm、后台服务或额外模型账号。上游文件适用 [Apache 2.0](skills/nano-code2video/LICENSE)，保留原始 references 和 assets，仅在技能说明添加手动调用元数据与来源。更新时重新核对捕获驱动第 4 行规格、接口及预览测试。无需对已有工程运行整库重写。

- 新场景按[工作室约定](skills/cutaway-threejs-studio/SKILL.md)准备五镜 shots.json 和 scene.js 或 scene.py。在项目根目录执行 `python3 ~/.local/share/cutaway-3d-explainer-skills/skills/cutaway-threejs-studio/scripts/nano_preview.py 3` 取第三镜六帧，去掉 3 则取全片六帧。预览不会替换成片。
- 旧版 Vite 继续使用原来的预览页面。新版正式审片前，旧工程需按实际录音和分镜补齐 shots.json、timeline.scenes 与 setReviewClean。更新工作室后，已经复制进旧工程的脚本不会被安装器覆盖。合并工程定制后再使用新的 render.js。它要求已构建的 dist 包含资源，旁白和时间轴时长一致。先检查音频，导出到同目录临时文件，核验后原子替换。
- 回归测试使用 Node 22、Three.js、Vite、playwright-core、Chromium、FFmpeg、ffprobe、Python 3。设 `TEST_MODULES` 为已有工程 node_modules 的绝对路径，运行 `python3 -m unittest discover -s tests -v`。测试在临时目录执行，不读取项目旁白。

## 内置可复用脚本与避坑手册

位于 `skills/cutaway-threejs-studio/` 下：

- `scripts/extract_timestamps.py`：支持 `--audio`、`--out`、`--prompt`、`--model` 参数；内置 `ffmpeg` 16kHz PCM 解码，彻底绕过 PyAV `metadata_errors` 崩溃。
- `scripts/qa_verify.mjs`：无头 Chromium 多时间点自动截图质检，验证零控制台报错、音频加载、HUD `H` 键显隐与 `window.seekTo` 字节级确定性。
- `scripts/render.js`：自动定位本机 Playwright Chromium，按 `?hud=0`、`1080×1920 @ 60fps` 逐帧驱动 `window.seekTo(frame / 60)` 并通过管道交由 FFmpeg（`libx264 -crf 16 -pix_fmt yuv420p -c:a aac -b:a 192k`）合成 MP4。
- `references/pitfalls-and-lighting.md`：整理自实战踩坑，覆盖 ExFAT 盘安装、PyAV 报错、Three.js `transmission` 玻璃遮挡内部网格、`UnrealBloomPass` 过曝、`camera.updateMatrixWorld(true)` 缺失导致标注滞后及 CSS 过渡破坏确定性等 6 大关键问题。

---

## 典型对话触发方式

- 全流程启动：「用 `cutaway-3d-pipeline` 帮我策划一条关于咖啡机的 60 秒 3D 剖面科普视频。」
- 单步调用：
  - 「用 `cutaway-topic-scout` 筛选 25 个适合 3D 剖面的咖啡科普选题。」
  - 「用 `cutaway-voiceover-script` 给《意式咖啡机内部怎么冲出油脂？》写 65 秒旁白。」
  - 「用 `cutaway-visual-anchors` 给这个主题生成 5 张 9:16 3D 剖面参考图。」
  - 「用 `cutaway-threejs-studio` 基于我上传的 5 张图和旁白 WAV 做出 Three.js 预览。」

## 环境依赖

- **阶段 1–3**：仅需支持 Skill 与生图能力的 Agent（推荐本机具备 `sips` 或 ImageMagick 核查图片比例）。
- **阶段 4**：`node >= 18`、`ffmpeg`、`ffprobe`、`python3`（推荐搭配 `uv` 运行 `faster-whisper`，免污染系统环境），以及本机已安装的 Playwright Chromium 缓存。

## License

MIT
