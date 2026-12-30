---
name: cutaway-3d-pipeline
description: >-
  End-to-end orchestrator for producing 60-65s 9:16 3D cutaway explainer videos:
  topic scouting, five-stage voiceover script, 5 consistent 3D visual reference frames,
  and deterministic Vite + Three.js + Playwright + FFmpeg video production.
  Use when the user asks to plan and build a 3D cutaway explainer video from scratch
  (e.g. "做一条60秒3D剖面科普视频", "从选题开始做3D剖面讲解", "3D cutaway video pipeline").
---

# 3D 剖面科普视频全流程总控（cutaway-3d-pipeline）

本技能是整套 `cutaway-3d-explainer-skills` 的总控入口，负责按顺序调度 4 个原子技能，并在关键节点执行**人机确认门禁**。

动笔前按`~/.agents/skills/mengdi-zaoqidian/references/attention-first.md`的十二条检查本次可改的部分。先找能入镜的现象、观众会追问的一个原因和可核对的结构依据，串起选题、口播首句、封面焦点和下一镜的证据。直接进入任一阶段也适用。仅做封面时只取已定素材设计所需画幅，不启动其余阶段。内部判断随阶段传递，不追加确认，不挪动既有门禁。独立安装若缺此文件，先按本段检查，再按本阶段原有约定交付。

## 四阶段工作流与 3 道硬性门禁

1. **阶段 1 · 选题筛选** → 读取并遵循 [cutaway-topic-scout](./skills/cutaway-topic-scout/SKILL.md)
   - 输出 5 大领域（人体 / 机械 / 航空 / 自然 / 科技）共 25 个强动态视觉反差选题表 + Top 5 优先推荐。
   - **门禁 1（选题拍板）**：必须等用户明确选定 1 个具体主题后，才进入阶段 2。

2. **阶段 2 · 旁白编剧** → 读取并遵循 [cutaway-voiceover-script](./skills/cutaway-voiceover-script/SKILL.md)
   - 按 60–65 秒严格五阶段结构（开头钩子 / 外部结构 / 核心机制 / 关键过程 / 结尾收束）产出纯口播文本 + 画面触发关键词表。
   - 允许在用户确认文案后进入阶段 3 生成视觉参考图。

3. **阶段 3 · 视觉锚点参考图** → 读取并遵循 [cutaway-visual-anchors](./skills/cutaway-visual-anchors/SKILL.md)
   - 先生成第 1 张「起始画面（钩子）」作为风格、材质、光影、背景锚点并目视/尺寸检验；再并行生成第 2–5 张 9:16 竖屏参考图，落盘校验无文字污染与统一配色语义。

4. **阶段 4 · nano-code2video 场景生成、试渲染与原工程交付** → 读取并遵循 [cutaway-threejs-studio](./skills/cutaway-threejs-studio/SKILL.md)
   - 由工作室先加载套件内的 NVlabs 单机技能和当前引擎指引。新镜头先做单镜试模，现有工程只修失败镜头。最终流程保留时间轴、字幕与审片。
   - **门禁 2（原始素材强校验）**：必须同时拿到 5 张可读参考图 + **用户提供的最终旁白音频文件**（WAV/MP3/M4A）；缺失任何附件必须立即暂停并告知用户，严禁私自用 TTS 替代配音或假设文件存在。
   - 完成 `faster-whisper` 时间戳对齐、Vite + Three.js 确定性 `window.seekTo(seconds)` 3D 场景、动态逐词字幕、3D 投影标注、无头 Chromium 多时间点自检后，**先启动本地预览交付用户审看**。
   - **门禁 3（渲染确认）**：只有用户明确确认预览效果后，才运行 `render.js` 导出 `1080×1920 @ 60fps` 的 `final_3d_explainer.mp4`。

## 注意事项

- 若用户直接从某一步切入（例如已提供旁白音频与 5 张图），跳过已完成阶段，直接激活对应子技能。
- 避免将 5 张参考图简单做成幻灯片拼接；参考图是 3D 建模、材质、构图与双色光效语义的视觉标准，最终必须由 Three.js 连续 3D 场景呈现。
