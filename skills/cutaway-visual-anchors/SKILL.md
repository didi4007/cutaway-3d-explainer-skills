---
name: cutaway-visual-anchors
description: >-
  Generates 5 cohesive 9:16 vertical 3D cutaway reference frames (hook, cutaway,
  macro mechanism, climax transformation, hero pull-back resolution) using an anchor-first
  workflow to lock dark studio lighting, materials, dual-color semantics, and zero text clutter.
  Use when the user asks to create 5 matching 3D cutaway reference images for a vertical
  explainer video (e.g. "生成5张9:16 3D剖面参考图", "3D讲解参考帧", "暗色摄影棚剖视图").
---

# 5 张 9:16 3D 剖面参考图生成（cutaway-visual-anchors）

为核心 60–65 秒竖屏 3D 剖面讲解视频产出 **5 张风格高度统一、科学克制、无杂乱文字的 9:16 竖屏 3D 参考画面**，作为后续 Three.js 建模或图生视频的视觉标准。

动笔前按`~/.agents/skills/mengdi-zaoqidian/references/attention-first.md`的十二条检查本次可改的部分。封面或首帧先选一个能看清的动作和关键部件，静音看仍能辨出变化。首镜接住口播的现象，下一个动作给因果证据。结构、方向、时序按依据来。无字原画保持无字，封面另按目标画幅检查主体和裁切。只接画面时保留定稿。单独换封面仅交所需画幅，指定无字时不加字，不重做五镜或原声。独立安装若缺此文件，先按本段检查，再按本阶段原有约定交付。

## 一、统一视觉规范（5 张图严格共用）

- **画幅比例**：严格 `9:16` 竖屏（vertical portrait orientation）。
- **暗色摄影棚基调**：纯黑 / 深海军蓝背景（`#04060a`），柔和暗角，锐利冷白与冰青边缘光（rim lighting）。
- **材质语言**：干净的光学水晶玻璃、微磨砂烟灰玻璃、哑光玉瓷白解剖/工业结构、拉丝金属与精密光学件；**涉及人体/生物结构时严格禁止血腥、粘腻或写实肉感**（museum-grade non-gory scientific visualization）。
- **双色语义光效**：开工前明确锁定 2 种固定语义色并在 5 张图贯穿一致（例如：暖香槟金 `#ffbe4f` = 气味分子/流体能量，电光冰青 `#38d9ff` = 电信号/机械触发脉冲）。
- **零文字污染**：每张图提示词末尾必须明确包含：`NO text, NO Chinese or English characters, NO letters, NO numbers, NO callout lines, NO arrows, NO labels, NO HUD overlays, NO watermarks, NO logos.`

## 二、锚点先行生成流程（严禁 5 张无锚点盲跑）

### 第 1 步：先生成第 1 张「起始画面（钩子）」作为风格锚点
- 展示外部主体悬浮于暗色摄影棚灯光中，处于即将剖开或启动的前一刻（可加入一道极细冰青激光剖切预告线制造悬念）。
- 收到生成路径后，**立即执行目视检查 + `sips` 尺寸检查**：确认确为 9:16 竖屏、无文字乱码、材质与构图达到高水准，方可作为后续 4 张图的锚点。

### 第 2 步：以第 1 张图绝对路径为参照，并行生成第 2–5 张
在每条 brief 开头显式引用第 1 张锚点图路径，锁定相同主体造型、配色语义、材质质感与 `#04060a` 背景：
1. **`02_前段中间_剖开.png`**：平滑精准剖开，切面干净带锐利冰青边缘光，展示最外层结构及过程起点（如流体分流）。
2. **`03_中段核心_主要运作.png`**：极近微距 3D 剖面，展示核心结构运转与配合（如锁孔与分子钥匙、齿轮啮合、膜过滤）。
3. **`04_接近结尾_高潮.png`**：纵向构图放大最关键的内部转化瞬间（自下而上能量爆发、跨屏障传递、核心网络点亮）。
4. **`05_最终结尾_收束.png`**：呼应第 1 张构图的拉远英雄镜头（hero pull-back），主体呈半透明 X 光玻璃态，一眼看清全系统协同发光运行。

### 第 3 步：统一落盘与格式/分辨率强校验
1. 将 5 张图整理保存到工作区目录 `<topic>_3D剖面参考图/`，命名为：
   - `01_起始画面_钩子.png`
   - `02_前段中间_剖开.png`
   - `03_中段核心_主要运作.png`
   - `04_接近结尾_高潮.png`
   - `05_最终结尾_收束.png`
2. 如生图原文件为 JPEG，使用 `sips -s format png` 无损转为真正 PNG 后再校验：
   ```bash
   sips -g format -g pixelWidth -g pixelHeight *.png
   ```
3. **逐张读图目视自检**：重点检查 9:16 比例、背景 `#04060a` 一致性、双色语义连续性、无文字/标注线/血腥感；任何一张不达标，仅重绘该张并再次复检。

## 三、常见陷阱

- 生图模型看到「3D 科普讲解」字样极易自动印上英文标注线与乱码标签，务必反复强调纯摄影棚画面。
- 若使用外置盘存放，确认可写权限；汇报时附上 5 张图的文件链接、实测分辨率与自检结论。
