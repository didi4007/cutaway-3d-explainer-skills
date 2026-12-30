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

本技能是 `cutaway-3d-explainer-skills` 套件的总控编排器，按顺序调度以下 4 个原子技能，并严格执行 3 道人机确认门禁：

1. **阶段 1 · 选题筛选** → 读取 `../cutaway-topic-scout/SKILL.md`
   - 覆盖人体、机械、航空、自然、科技 5 大领域，产出 25 个强动态视觉反差选题表 + Top 5 推荐。
   - **门禁 1（选题拍板）**：等待用户选定 1 个具体主题后再进入阶段 2。

2. **阶段 2 · 旁白编剧** → 读取 `../cutaway-voiceover-script/SKILL.md`
   - 产出严格 60–65 秒五阶段纯口播旁白（无时间标记/括号注释）+ 画面触发关键词表。

3. **阶段 3 · 视觉锚点参考图** → 读取 `../cutaway-visual-anchors/SKILL.md`
   - 锚点先行生成第 1 张「起始画面（钩子）」，校验通过后再并行生成第 2–5 张统一风格 9:16 竖屏 3D 参考图，零杂乱文字。

4. **阶段 4 · nano-code2video 场景生成、试渲染与原工程交付** → 读取 `../cutaway-threejs-studio/SKILL.md`
   - 由工作室先加载套件内的 NVlabs 单机技能和当前引擎指引。新镜头先做单镜试模，现有工程只修失败镜头。最终流程保留时间轴、字幕与审片。
   - **门禁 2（真实音频强校验）**：必须确认 5 张参考图与用户最终旁白音频均可读取；缺失即停，严禁私自用 TTS 替代。
   - 提取 `faster-whisper` 逐词时间戳、构建 Vite + Three.js 确定性 `window.seekTo(seconds)` 3D 动画与动态字幕/标注、执行无头 Chromium 多帧截图自检，**先交付本地预览**。
   - **门禁 3（渲染确认）**：用户明确确认预览效果后，才运行 `render.js` 导出 `1080×1920 @ 60fps` MP4 成片。

动笔前按`~/.agents/skills/mengdi-zaoqidian/references/attention-first.md`的十二条检查本次可改的部分。先找能入镜的现象、观众会追问的一个原因和可核对的结构依据，串起选题、口播首句、封面焦点和下一镜的证据。直接进入任一阶段也适用。仅做封面时只取已定素材设计所需画幅，不启动其余阶段。内部判断随阶段传递，不追加确认，不挪动既有门禁。独立安装若缺此文件，先按本段检查，再按本阶段原有约定交付。

## 灵活入口

- 若用户仅需其中某一环（如只要 25 个选题、只要 65 秒旁白、只要 5 张参考图，或已备好素材直接做 Three.js 工程），直接切入对应子技能执行，无需重复前面步骤。
