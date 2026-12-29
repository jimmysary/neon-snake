# 霓虹贪吃蛇 / NEON SNAKE

> 纯黑底 · 荧光蛇 · 闪闪发光的换色苹果 · 耳边是治愈夜曲

一个用原生 HTML / CSS / JavaScript 写成的单文件贪吃蛇小游戏：没有框架、没有依赖、没有任何外链资源；自带 Web Audio 现场合成的治愈系背景音乐与清脆 Q 弹的吃苹果音效，并针对手机微信内置浏览器做了适配。双击 `index.html` 就能在桌面开始，断网也能完整游玩；在手机微信里则通过 HTTPS 链接打开。

`单文件 HTML` · `Canvas 2D` · `24×24 网格` · `键盘 + 触屏` · `治愈夜曲` · `微信可玩` · `离线可玩`

> **在线试玩（已部署 GitHub Pages）**：<https://jimmysary.github.io/neon-snake/>  
> 直接把链接发到微信聊天里点开即可；GitHub 仓库：<https://github.com/jimmysary/neon-snake>。如需自行重新部署，见 [手机微信打开](#手机微信打开) 与 [微信打开说明.md](微信打开说明.md)。

## 目录

- [成品预览](#成品预览)
- [如何运行](#如何运行)
- [手机微信打开](#手机微信打开)
- [微信打开说明.md](微信打开说明.md)
- [操作说明](#操作说明)
- [功能亮点](#功能亮点)
- [文件说明](#文件说明)
- [如何使用 AI提示词.md](#如何使用-ai提示词md)
- [测试与验收](#测试与验收)
- [技术说明](#技术说明)
- [已知限制](#已知限制)

## 成品预览

| 桌面端（左信息、右棋盘双栏） | 手机端（390px） |
| :---: | :---: |
| ![桌面端预览](screenshots/desktop.png) | ![手机端预览](screenshots/mobile.png) |

截图位于 `screenshots/desktop.png` 与 `screenshots/mobile.png`，来自本仓库 `index.html` 的真实运行画面，拍的是**游戏进行中**的状态（得分 009、下一颗苹果柠檬黄、LEVEL 05），可以同时看到计分板、蛇、苹果与顶栏的暂停 / 重新开始 / ♪ 背景音乐 / 音效按钮。`screenshots/start.png` 是桌面开始画面。如果图片没有显示，请直接双击 `index.html` 查看实时效果。

## 如何运行

### 方式一：双击打开（推荐）

1. 下载或解压本目录（只带走 `index.html` 一个文件也能玩）。
2. 双击 `index.html`，或右键 → 打开方式 → Chrome / Edge / Firefox / Safari。
3. 看到开始画面后，按 `Enter` 或点击「开始游戏」即可。

**完全离线**：运行时不发出任何网络请求，不需要安装 Node、Python 或任何依赖，断网照样能玩。

### 方式二：本地静态服务器（可选）

`file://` 直接打开已经够用。想在电脑上用 `http://` 访问，或在同一 Wi-Fi 下用手机试玩，推荐仓库自带的零依赖预览脚本（需要本机有 Node.js，建议 18+；不用安装任何 npm 包）：

```bash
node serve.mjs            # 默认端口 8787；也可 node serve.mjs 8799 或设 PORT=8799
```

终端会打印本机地址与局域网地址（形如 `http://192.168.x.x:8787/`）；用同一 Wi-Fi 的手机浏览器 / 微信打开局域网地址即可试玩。也可以使用任意静态服务器，例如 `python -m http.server 8000` 或 `npx serve .`，然后打开 <http://localhost:8000/>。这些只是换一种托管方式，游戏本身仍是零外链的纯静态文件。

> 手机微信里请打开 HTTPS 链接，而不是在聊天里直接发 `.html` 文件——见下面的「[手机微信打开](#手机微信打开)」。

### 浏览器要求

- 近两年的 Chrome / Edge / Firefox / Safari（桌面版与手机版），不支持 IE。
- 需要 Canvas 2D、Web Audio API 与 localStorage。背景音乐与音效在首次用户手势之后才会启动；存储被禁用时最高分无法保存，但不影响正常游玩。
- 触屏方向键在触屏 / 粗指针设备，以及 ≤760px 的窄窗口中出现；更宽的桌面窗口不显示方向键（用键盘）。桌面端可用浏览器 DevTools 的设备模拟查看手机布局。
- 手机微信内置浏览器：页面已做 viewport / 安全区 / 触摸 / 音频解锁适配，按 [微信打开说明.md](微信打开说明.md) 通过 HTTPS 链接打开即可。

## 手机微信打开

**在微信里要打开的是 HTTPS 链接，不是聊天窗口里的 `index.html` 文件。** 微信手机端会把 `.html` 当附件，不会直接运行页面脚本；把 `index.html` 部署到任意 HTTPS 静态托管后，把链接发到微信聊天里点开即可。

- **30 秒路径**：按 [微信打开说明.md](微信打开说明.md) 用 GitHub Pages / Cloudflare Pages / Netlify Drop 等部署，得到形如 `https://…` 的公开链接，发到微信 → 点开 → 点「开始游戏」。
- **同一 Wi-Fi 先试玩**：在本目录运行 `node serve.mjs`，终端会打印局域网 `http://…:8787/` 地址。局域网 HTTP 只适合临时测试，正式分享请用 HTTPS。
- **已做的微信 / 手机适配**：`viewport-fit=cover` + `env(safe-area-inset-*)` 安全区、`100dvh`、`overscroll-behavior:none`、Pointer Events 与 Touch Events 双路径、首次手势（含 `WeixinJSBridgeReady`）解锁音频、禁用棋盘长按 / 选中、`≤400px` 音效按钮只留图标并保留 `aria-label`。
- **声音**：点「开始游戏」或点右上角 ♪ 才会开始背景音乐；首次点击同时解锁音乐与音效。

完整的部署步骤、局域网试玩与「微信里没声音怎么办」见 [微信打开说明.md](微信打开说明.md)。

> 当前环境没有真实微信客户端和真机：自动化只在无头 Edge 上做移动端模拟，真机听感 / 手感请发布后按指南自测。

## 操作说明

| 动作 | 键盘 | 鼠标 / 触屏 |
| --- | --- | --- |
| 开始游戏 | `Enter` 或 `Space`；按方向键 / `WASD` 会直接朝该方向出发 | 点「开始游戏」按钮，或点击棋盘 |
| 转向 | `↑` `↓` `←` `→` 或 `W` `A` `S` `D` | 在棋盘上滑动（约 26px 阈值）；或点按屏幕上的四个方向按钮 |
| 暂停 / 继续 | `Space`；`P` 或 `Esc` 也能在暂停与继续之间切换 | 点右上角的暂停 / 继续图标按钮，或点暂停层里的「继续游戏」 |
| 重新开始 | `R` 随时重开；游戏结束后也可按 `Enter` 或 `Space` 重开（暂停时按 `Enter` 是继续，不是重开） | 点右上角的重新开始图标按钮；暂停层「重新开始」；结束层「再来一局」 |
| 背景音乐开关 | —（点击按钮） | 点右上角 ♪ 音符按钮；开启 = 荧光线色，关闭 = 变灰带斜线。默认开启，状态存于 `neon-snake-music-v1` |
| 音效开关 | —（点击按钮） | 点右上角「音效 开 / 音效 关」按钮（≤400px 只显示喇叭图标，`aria-label` 仍是「关闭音效 / 开启音效」） |

- 右上角控件随状态出现：等待开始时是 ♪ 背景音乐与音效开关；游戏中是「暂停」「重新开始」+ ♪ 音乐 + 音效四个按钮；暂停时暂停按钮变成「继续」；结束后暂停隐藏、重新开始保留。音乐与音效开关相互独立。
- **「开始游戏」按钮在第一次点击时会解锁音频**：随后背景音乐淡入，吃苹果和操作音效也会响；在上一次真实手势之前，所有声音保持安静（浏览器自动播放策略）。
- 触屏方向按钮在触屏 / 粗指针设备（`(hover: none)` 或 `(pointer: coarse)`）以及 ≤760px 的窄窗口里显示（十字排列，位于棋盘下方）；更宽的桌面窗口不显示。
- 页面切到后台（`visibilitychange` 隐藏）会自动暂停；回到页面后需点「继续游戏」或按 `Space` 继续，不会自己跑起来。
- 在手机微信里操作相同：点「开始游戏」→ 棋盘上滑动或点方向键 → 右上角暂停 / 重开 / ♪ / 音效；首次触摸会解锁声音。详见 [微信打开说明.md](微信打开说明.md)。

## 功能亮点

### 四个核心视觉点

- **黑色底** — 页面底色 `#020305`，配左上的荧光绿与右下的紫蓝径向氛围光、72px 的极淡网格；棋盘底色 `#05070c`，上面是 24×24 点阵与四角霓虹装饰线。深色底把辉光衬得格外亮，同时不刺眼、不发灰。
- **荧光蛇** — 蛇尾青色（`#28f5d2`）经荧光绿（`#4cff69`、`#aaff36`）渐变到蛇头亮黄绿（`#e1ff77`）；宽幅霓虹光晕（叠加 `shadowBlur 42 / 22` 的多层描边）+ 白色高光，身体圆润、由尾到头渐细并带鳞纹刻度。蛇头是圆润的径向渐变 + 两只眼睛，朝向随移动方向旋转。界面主题色是 `#c1ff3d`。
- **闪闪发光的苹果** — 用 Canvas 手绘：贝塞尔曲线勾出苹果轮廓、果柄和小叶片，叠加同色径向辉光、两枚较淡的错开四角星芒、6 颗环绕闪烁并缓慢移动的星、呼吸光环，以及苹果左上角的小高光与闪点。苹果出生时会轻轻弹入；每个小星都有独立的闪烁节奏，一眼就能看出「在闪」。不是 emoji，也不是位图。
- **每吃一颗换一种颜色** — 7 色色盘按顺序循环：**樱桃红 `#ff4d6d` → 琥珀橙 `#ff9d2e` → 柠檬黄 `#ffe04d` → 极光青 `#3de8ff` → 电光蓝 `#5d8cff` → 紫罗兰 `#c06bff` → 霓虹粉 `#ff66cf` → 回到樱桃红**。每吃一颗就切到下一色，任意相邻两颗永远不同色；新开一局从樱桃红开始。色盘中没有绿色，不会和荧光蛇混淆。计分板的「下一颗 NEXT」用色点 + 中文色名实时显示棋盘上当前这颗苹果（也就是接下来要吃的那一颗）——**「下一颗」就是当前的目标苹果，吃掉后立即切到下一色、换下一个名字**。手机上同样显示这张卡；≤760px 只隐藏左栏的「苹果色盘」说明区，不影响计分板。桌面端左栏的「苹果色盘」还会把当前颜色高亮。

### 声音设计：治愈夜曲 + 清脆 Q 弹的苹果音

- **程序化治愈背景音乐**：全部由 Web Audio 现场合成，不加载任何音频文件。D 大调 8 和弦循环：Dmaj9 → Bm7 → Gmaj7 → A6/9 → Dmaj9 → F#m7 → Gmaj7 → A7sus4；0.96 秒/拍、4 拍换一个和弦（每个和弦 3.84 秒），约 30.72 秒一轮。音色由略微失谐的柔和 pad（正弦 −5 cent + 三角波 +6 cent，经低通滤波）、低音根音、每和弦 4 个音的稀疏八音盒琶音（3 个泛音、左右轻微 pan）和 3.2 秒卷积混响组成。
- **音乐的生命周期**：默认开启，但首次手势前不发声；点「开始游戏」或点 ♪ 后淡入。暂停时音乐**不会停**，只 duck 到约 55%；继续恢复。游戏结束 duck 到 80%，通关 92%。每次吃苹果，音乐在约 0.16 秒内压到 62% 给苹果声让位，再回升。页面隐藏会暂停游戏。
- **♪ 独立开关**：顶栏「暂停」「重新开始」与音效之间是 ♪ 背景音乐按钮，开 = 荧光线色音符，关 = 灰 + 斜线；带 `aria-pressed`、随状态变化的 `aria-label` 与 `title`。状态存 `neon-snake-music-v1`（`'1'` 关 / `'0'` 开，默认开），刷新后保持；点关淡出停止，点开立即淡入。
- **吃苹果音效（重做）**：约 0.24 秒的清脆 Q 弹音，分四层——约 35ms 的 5.2kHz 带通噪声 click；root×2 / root×3 的玻璃感短 ding；两下「上滑再回落」的 sine boop（第一下 0.82→1.3→1×root，约 0.19s；第二下约 82ms 后以 1.26×root 重复，约 0.15s）；再加一层三角波 halo。根音取 D 大调五声音阶 D5 / E5 / F#5 / A5 / B5 / D6 / E6，随苹果颜色顺序换音高。
- **其它 SFX 与独立性**：开始、暂停、继续、死亡、通关、开声提示都现场合成，音量统一配平（`playTone` 量 ×2.1）；音效开关只控制 SFX，不会停音乐；音乐开关也只管音乐，不会静音苹果声。音效状态存 `neon-snake-sound-v1`，默认开；两个开关互不影响。

### 玩法与体验

- **24×24 网格**：撞墙立即结束，蛇头撞到自己结束；蛇尾在同一帧让位不算自撞。填满整块棋盘会判定「满屏通关！」。
- **禁止 180° 掉头 + 输入缓冲**：反向输入无效；最多缓存 3 个合法转向，快速连按不会丢键，也不会在同一帧瞬间掉头。
- **分数与速度**：每颗苹果 +1 分、蛇身 +1 格；初始步进 150ms/步，每吃 1 颗快 6ms，最快 74ms/步（下限）。另有 LEVEL 显示：每吃 2 颗升 1 级，最高 `09`（等级本身不改变规则，难度由步进速度体现）。
- **最高分**：存于 localStorage，键名 `neon-snake-best-v1`（读写都有 try/catch，读到的非法值按 0 处理）；刷新页面后最高分仍在。吃苹果时最高分即时刷新，破纪录时结束层标题变为「新纪录！」。
- **完整状态**：等待开始（棋盘上就能看到蛇与苹果，底部是轻量开始面板）→ 游戏中 → 已暂停（「继续游戏」「重新开始」）→ 本局结束（本局得分、最高纪录、吃掉颗数、蛇长、「再来一局」）；结束文案区分撞墙、咬到自己与满屏通关。游戏进行中右上角会出现暂停 / 继续、重新开始、♪ 音乐与音效四个按钮（触屏可点），暂停层与结束层也各有对应按钮。
- **触屏**：在棋盘上滑动（阈值 26px，按主位移轴判断方向）转向；或点按棋盘下方十字排布的四个方向按钮（约 46×44px，`touch-action: none`，按下有亮绿高亮反馈）。棋盘同样设 `touch-action: none`；`touchmove` 以非被动方式阻止滚动；没有 PointerEvent 的旧 WebView 会自动退回 Touch Events 处理滑动与方向键；棋盘禁用了文字选中与长按菜单。
- **音效开关**：右上角「音效 开 / 音效 关」按钮控制吃苹果与操作 SFX（≤400px 只显示喇叭图标，`aria-label` 仍完整）；默认开启，状态存 `neon-snake-sound-v1`；与 ♪ 音乐开关独立。具体音色见上节「声音设计」。
- **清晰度**：Canvas 逻辑坐标 720×720；像素尺寸按 `devicePixelRatio`（上限 2.5）放大、最低 320px，用 `ctx.setTransform` 缩放绘制。窗口缩放、旋转与容器尺寸变化（`ResizeObserver` + `resize`）都会重算尺寸并重绘。
- **响应式**：≥1060px 为左信息、右棋盘的双栏布局；≤1059px 单列；≤760px 进入紧凑手机布局（隐藏操作说明与页脚等）；1060–1129px 的窄双栏会隐藏统计卡上的英文小标（SCORE / BEST / NEXT）避免换行，≥1130px 恢复。≤400px 时音效按钮只显示喇叭图标（`aria-label` 保留）；游戏进行中的顶栏四个按钮在 320 / 390 / 401 / 760 宽下已做适配。布局实测结果见 [测试与验收](#测试与验收) 与 [微信打开说明.md](微信打开说明.md)。
- **可访问性**：`aria-live="polite"` 状态播报（开始、得分与下一颗颜色、暂停、继续、音效开关、背景音乐开关、结束）、随状态更新的 Canvas `aria-label`、音效与音乐按钮的 `aria-label` / `aria-pressed` / `title`、可见的 `:focus-visible` 焦点环、暂停与结束层 `role="dialog"` 并在打开时把焦点移到主动作按钮。
- **减少动态效果**：开启 `prefers-reduced-motion: reduce` 后，背景光晕、苹果呼吸、面板入场、分数弹跳、换色弹跳、棋盘抖动与状态脉动等 CSS 动画会停掉，粒子数量减少、苹果出生不再弹入、背景星芒停止旋转，但游戏照样能玩；背景音乐与音效不受影响。
- **自动暂停**：`visibilitychange` 检测到页面隐藏且正在游戏时自动暂停，回来需手动继续；暂停时音乐不会停，只会变轻。

## 文件说明

| 文件 / 目录 | 说明 |
| --- | --- |
| `index.html` | 游戏本体。HTML、CSS、JavaScript 全部内联的单个文件，可直接运行。 |
| `AI提示词.md` | 可直接复制给任意 AI 的生成提示词：一键完整提示词、验收清单、二次纠错提示词、分步教学。 |
| `README.md` | 本使用说明。 |
| `serve.mjs` | 零依赖 Node 本地预览 / 局域网试玩服务器：`node serve.mjs [port]`（默认 8787），终端打印本机与局域网地址；还支持 `PORT` 环境变量。 |
| `微信打开说明.md` | 手机微信打开指南：HTTPS 部署（GitHub Pages / Cloudflare Pages / Netlify Drop / 自有服务器）、同 Wi-Fi 试玩、微信内声音与排障、验证范围说明。 |
| `screenshots/desktop.png` | 桌面端双栏布局截图。 |
| `screenshots/mobile.png` | 手机端（390px）布局截图。 |
| `screenshots/start.png` | 桌面端开始画面（补充预览）。 |
| `qa/` | QA 验收脚本、报告与过程证据：自动化脚本 `qa/verify.mjs`、结果 `qa/report.md`、过程截图与日志在 `qa/artifacts/`。 |

## 如何使用 AI提示词.md

`AI提示词.md` 是一份「元文档」：它不包含游戏代码，而是一段可以直接复制给任意对话式 AI 的完整提示词，用来让 ChatGPT、Claude、Gemini、DeepSeek 等从零生成同规格的贪吃蛇，也适合用来学习怎样向 AI 提一个可验收的需求。提示词同样覆盖了手机微信适配、治愈系背景音乐与清脆 Q 弹的吃苹果音效。

### 三步使用

1. 打开 `AI提示词.md`，找到「**一键完整提示词（复制即用）**」下面的代码块，整段复制（从「你是一名资深的前端创意开发工程师」到「现在开始，直接给出完整 HTML。」）。
2. 粘贴给任意对话式 AI 并发送。提示词不绑定模型，也不需要改模型名。
3. 把 AI 返回的 HTML 保存为 `index.html`（UTF-8 编码），双击试玩；想在手机微信里玩，按 [微信打开说明.md](微信打开说明.md) 部署到 HTTPS 后把链接发到微信。

### 如果首版不达标

- 先按 `AI提示词.md` 里的「验收清单」逐项检查。
- 再用「二次纠错提示词」里对应的一条追加要求：吃了不换色、发光太暗、390px 横向溢出、方向键让页面滚动、转向吞键、最高分丢失、触控不灵、音效无效、状态错乱、回复被截断、背景音乐没声 / 太吵 / 暂停就停、吃苹果不够清脆 Q 弹、微信打开或音频解锁异常。
- 最好同时附上截图或控制台报错；每次只修一类问题，改完重新验收。

### 想学习，而不是只要成品

`AI提示词.md` 的「分步教学」把需求拆成 4 轮：骨架 → 规则 → 视觉与声音 → 响应式、触屏、微信与可访问性。在同一个对话里按轮次给 AI 下指令，每轮跑通「过关信号」后再进入下一轮。

### 这份提示词与本仓库成品的关系

- `index.html` 是按同一份规格制作的参考成品，方便你对照验收；它不是唯一正确答案，别的 AI 生成的配色、速度曲线与代码结构可以不同。
- 这份 README 的「技术说明」描述的是**本仓库成品**的实际情况；如果你用提示词重新生成了一份，请以新文件为准重新核对。
- `AI提示词.md` 末尾的「这份提示词与成品的关系」有一张逐项对照表，并列出以实际成品为准的细微差异（例如色盘是固定顺序循环、桌面布局是左信息右棋盘、背景音乐是固定 8 和弦循环、微信只做了移动端模拟）。
- 提示词第 5 节（视觉、音乐与音效）、验收清单的 G / K 与纠错提示词第 11–13 条，分别对应本次新增的治愈夜曲、清脆苹果音与手机微信适配。

## 测试与验收

### 手动验收

完整标准见 [AI提示词.md 的验收清单](AI提示词.md#验收清单)，建议至少准备两个视口：**桌面 1440×900** 与 **手机 390×844**（DevTools 设备模拟或真机；若条件允许，再用 HTTPS 链接在手机微信中实测）。时间不多时，走完下面 10 步最小通过线：

1. 双击打开 → 出现开始层、不自动移动 → 按 `Enter` 开始；首次点击后能听到柔和背景音乐。
2. 吃一颗 → 分数 +1、蛇变长、苹果换色，HUD 的「下一颗」色点与色名同步；苹果声清脆短促。
3. 撞墙 → 出现结束层，显示本局得分与最高分。
4. 刷新页面 → 最高分仍在；♪ 与音效开关的状态也保留。
5. 再开一局 → `Space` 暂停（蛇不动，音乐变轻但不停）→ 再按继续 → `R` 重开。
6. 分别点 ♪ 与喇叭：只关音效时音乐还在，只关音乐时苹果声还在；再分别打开。
7. 切到 390px 宽 → 没有横向滚动，方向按钮与触屏滑动都能用，顶栏四个按钮完整可见。
8. 断网后重新打开 `index.html` → 仍然能玩。
9. Console 没有红色报错，Network 没有音频文件请求。
10. 若条件允许：把 HTTPS 链接发到手机微信里点开，点开始后能听到音乐、滑动可玩；没有真机就按 [微信打开说明.md](微信打开说明.md) 的移动端模拟 + 清单核对，并如实注明。

### 自动化验收（`qa/`）

`qa/` 目录保存了本次交付的自动化验收脚本、真实运行结果与过程截图。脚本通过无头 Edge 打开本地 `index.html?debug=1`，借助页面仅在调试模式暴露的 `window.__snakeDebug` 读取并断言真实游戏状态（不修改 `index.html`）；正常游玩、不带 `debug` 查询参数时不会暴露这个调试对象（源码用 `URLSearchParams.has('debug')`，所以 `?debug=0` 也会启用调试桥，仅作开发辅助）。

| 内容 | 位置 |
| --- | --- |
| 验收脚本 | `qa/verify.mjs` |
| 最近一次真实结果 | `qa/report.md` |
| 过程截图与运行证据 | `qa/artifacts/`（17 张 `*-qa.png` + `results.json`） |
| 桌面 / 手机成品截图 | `screenshots/desktop.png`、`screenshots/mobile.png` |

运行方式（在仓库根目录）：

```bash
node qa/verify.mjs
```

环境要求与断言范围见脚本头部注释（Node ≥22、Microsoft Edge；零 npm 依赖；可用 `EDGE` 环境变量指定 Edge 路径）。本次结果来自 **2026-12-30** 的实跑（被测 `index.html` 121,859 字节，SHA-256 `09b33cf9…`；运行 80.5 秒）：

- **37 / 37 项测试通过，528 / 528 条断言通过，0 失败**；console error / exception / 日志 error 均为 0，页面零外部请求；测试前后 `index.html` 哈希一致。
- 环境：Windows 10.0.19045、Microsoft Edge 159.0.4402.78（headless）、Node v24.22.3；视口 1440×900、390×844（MicroMessenger UA + 触屏模拟）与 320/360/390/401/760 窄屏顶栏检查。
- 覆盖：第一轮的全部玩法与可访问性回归（真实 CDP 键盘 / 鼠标 / 触屏、7 色循环与画布/HUD 同步、撞墙/自咬、暂停重开、最高分持久化、`file://` 直接打开、`prefers-reduced-motion` 等），以及第二轮新增：音乐按钮与 `neon-snake-music-v1` 持久化、背景音乐真实 RMS/peak 与暂停 0.55 / 继续 1 / 结束 0.8 的 duck、吃苹果 SFX 在约 28ms 达到 ~0.11 peak 并在 250ms 内回落（7 个音色均发声）、音效/音乐独立、微信 UA + 触屏开始/转向/音乐、320–760px 顶栏四按钮、`serve.mjs` 与文档链接。
- 音频是用页面内 AnalyserNode 量化的 RMS/peak（并非录音回放）；「治愈 / 清脆 Q 弹」属于主观听感，未人工评分；当前环境没有真实微信客户端/真机，只做了 MicroMessenger UA + 触屏模拟。完整证据与限制见 `qa/report.md`，机器可读明细在 `qa/artifacts/results.json`。

- **布局抽查（Lead 补充实测）**：320、360、390、768、1024、1060、1366、1440、1920 宽度下 `document.documentElement.scrollWidth === window.innerWidth`，无横向滚动；1060–1129px 的窄双栏也不会让统计卡换行。此项是补充抽查，不替代 QA 自动断言。

> 自动化脚本擅长验证状态机、换色、持久化与布局尺寸；发光观感、触屏手感这类项目，仍建议按上面的「手动验收」和 [AI提示词.md 的验收清单](AI提示词.md#验收清单) 在桌面与真机上亲自过一遍。

## 技术说明

### 单文件与运行环境

- 整个游戏就是 `index.html` 一个文件：一段 `<style>`（CSS）加一个 IIFE `<script>`，没有构建步骤、没有第三方库、没有 `fetch` / XHR。favicon 是 data URI 内嵌 SVG，字体走系统字体栈（Bahnschrift、DIN Alternate、Avenir Next、Segoe UI、Microsoft YaHei 等），背景音乐与音效全部即时合成。
- 画布逻辑尺寸固定为 **720×720**（`SIZE = 720`），`GRID = 24`、`CELL = 30`；蛇与食物的坐标以格子为单位，绘制时换算为像素。
- 显示尺寸由 CSS 决定（`.canvas-wrap` 为 `aspect-ratio: 1 / 1`）。`resizeCanvas()` 读取容器的 CSS 尺寸，乘以 `Math.min(devicePixelRatio || 1, 2.5)`（像素宽高下限 320px）后设置 `canvas.width / height`；`render()` 用 `ctx.setTransform(canvasScale, 0, 0, canvasScale, 0, 0)` 把 720 逻辑坐标映射到实际像素。`ResizeObserver` 与 `resize` 事件都会触发布局重算。

### 游戏循环与状态

- 主循环是 `requestAnimationFrame(frame)`：每帧取 `dt = min(now - lastFrame, 90ms)` 累加到 `accumulator`，达到 `getStepInterval()` 就推进一格，一帧最多补 4 步；暂停时 `accumulator` 与 `animTime` 都不再增长，`prevSnake → snake` 的线性插值让移动看起来顺滑。
- `getStepInterval() = max(74, 150 - eatenCount * 6)`：150ms 起步，每吃一颗快 6ms，下限 74ms。`getLevel() = min(9, 1 + floor(eatenCount / 2))` 只用于底部 `LEVEL` 显示。
- `phase` 状态机为 `ready → playing ↔ paused → over →（重开）playing`。`startNew()` 清零并重置蛇、分数、速度与色盘索引；`R` 在任意状态都会调用它。暂停 / 结束时步进停止、不能吃食物。
- 方向：`DIRS` / `OPPOSITE` 定义四向与反向；`queue` 最多缓存 3 个合法转向。入队时与队尾比较，同向或反向都忽略；每步开头 `consumeQueuedDirection()` 取一个与当前方向不冲突的转向。`ready` 时按方向键 / 滑动会直接以该方向开始（向左时把初始蛇镜像摆放）。
- 进食与碰撞：`advanceGame()` 先算下一格再判断撞墙；自撞检测只在非进食时忽略旧尾格（`willEat ? snake.length : snake.length - 1`）。吃到后 `score += 1`、`eatenCount += 1`、`foodIndex = (foodIndex + 1) % 7`，再 `placeNewFood()` 生成下一颗；如果棋盘已经填满，`placeNewFood()` 返回 false，进入「满屏通关」。
- 食物：`placeNewFood()` 每轮遍历 24×24 收集全部空格到数组，再均匀随机取一个；蛇身占用的格子永远被排除，同时避开蛇头正前方的下一格（不把新苹果直接放到嘴前）。`init()` 的初始苹果会优先落在棋盘上半区，避免被底部开始面板遮住。吃到时先用旧颜色生成光环、粒子、`+1` 飘字和音高，再 `syncFoodUI()` 更新「下一颗」的色点与色名、色盘高亮。
- 最高分：键 `neon-snake-best-v1`。吃苹果若超过 `best` 就立刻 `writeStore`；`bestAtStart` 用来判断结束时是否显示「新纪录！」。读到的值经 `parseInt`、`|| 0`、clamp 到 0~999999；读写失败会静默回退。
- 声音：背景音乐与所有 SFX 全部由 Web Audio 现场合成，不加载音频文件；具体结构见下方「声音系统」。

### 渲染与霓虹效果

- 静态棋盘背景先画在 1440×1440 的离屏 `bgCanvas` 上（`#05070c` 底、径向微光、24×24 点阵、四角装饰线），每帧用 `drawImage` 复用；蛇、食物和粒子逐帧绘制。
- 蛇：先用 `globalCompositeOperation = 'lighter'` 画多条圆端宽描边叠出光晕（`shadowBlur` 42 / 22），再按 `SNAKE_STOPS` 的 4 个色标（青尾 → 荧光绿 → 亮黄绿蛇头）逐段渐变描边，叠白色高光与每隔一格的鳞纹短线；蛇头用径向渐变 + `shadowBlur` + 两只眼睛绘制，并随方向旋转。
- 苹果：`traceApple()` 用贝塞尔曲线画果身，叠径向辉光、两枚较淡的四角星芒（`drawSparkle` 八顶点交替）、呼吸光环、渐变果身、左上高光与一颗左上 glint 小星、果柄与叶片，以及 6 颗按 `ORBITS` 参数环绕并闪烁的星。苹果颜色取自 `PALETTE` 的 rgb，辉光与星芒都跟着它变。
- 粒子：`particles / rings / floaters` 三个数组；吃苹果爆出 30 颗粒子、2 个扩散环与 `+1` 飘字；死亡时 30 + 10 颗粒子、扩散环、`撞墙` / `咬到` 飘字与棋盘抖动；都在 `updateEffects()` 中更新、在 `drawEffects()` 中叠加绘制，暂停时冻结。

### 输入、可访问性与响应式

- 键盘用 `event.code`（`Arrow*`、`KeyW/A/S/D`、`Space`、`Enter`、`KeyR`、`KeyP`、`Escape`）；方向键与空格会 `preventDefault()`，不会滚动页面。焦点在 `<button>` 上时，空格 / 回车交给按钮的原生点击，避免和全局快捷键双重触发。
- 触摸：优先 Pointer Events（棋盘 `pointerdown`→`window pointerup`，阈值 26px 按主位移轴转向）；方向按钮在 `pointerdown` 立即响应并加 `.is-pressed`，在 `pointerup` / `pointercancel` / `pointerleave` / 全局 `pointerup` / `pointercancel` 恢复。若 `window.PointerEvent` 不存在，则退回 Touch Events（`touchstart` → `touchend` / `touchcancel`）处理棋盘滑动与方向按钮。棋盘与方向按钮 `touch-action: none`，并监听非被动 `touchmove` 阻止页面滚动；`.canvas-wrap` 禁用了文字选择与长按菜单，按钮设 `touch-action: manipulation`。方向按钮在 `(hover: none)` / `(pointer: coarse)`，或 `max-width: 760px` 时显示。
- 顶部图标按钮：`#pauseToggle` / `#restartToggle` 由 `syncStageUI()` 随 `phase` 切换 `hidden`（等待开始隐藏；游戏中显示暂停与重开；暂停时暂停变播放；结束后只保留重开）；`#musicToggle` 常驻、位于 `#restartToggle` 与 `#soundToggle` 之间，`#soundToggle` 常驻。`syncMusicUI()` / `syncSoundUI()` 同步 `aria-pressed`、`aria-label`、`title` 与状态 class。≤400px 时 `.sound-btn span` 隐藏，只留喇叭图标（`aria-label` 不变）；`#musicToggle` 开启 = 荧光线色，关闭 = 灰 + 斜线。
- 可访问性：`#srStatus`（`aria-live="polite"`，含背景音乐开关播报）播报状态；`#game` 的 `aria-label` 随状态更新（包含得分、蛇长、下一颗苹果名、最高纪录）；暂停与结束层是 `role="dialog"`，打开时把焦点移到主按钮；`:focus-visible` 为荧光线焦点环；音效与音乐按钮都有 `aria-pressed` / `aria-label` / `title`。
- 布局：CSS Grid 双栏，`--stage-size: clamp(300px, min(70vh, 620px), 620px)`；≤1059px 切单列（1060–1129px 的窄双栏会隐藏统计卡英文小标），≤760px 进入紧凑手机样式，≤400px 时音效文字隐藏；`prefers-reduced-motion` 同时用 CSS 和 JS 的 `reducedMotion` 做降级。
- 调试：只有 URL 带 `debug` 查询参数（如 `?debug=1`）时才由 `exposeDebug()` 挂上 `window.__snakeDebug`（`getState / start / pause / resume / restart / press / setFood / placeSnake / step / snap / freeze / setAccumulator / previewEat / getAudioLevels`），供 `qa/` 脚本读写状态；`getState()` 新增 `musicMuted / musicActive / musicDucked / audioState`，`getAudioLevels()` 用 `AnalyserNode` 返回 rms / peak 等；不带参数时不会挂载，正常游玩不暴露。`URLSearchParams.has('debug')` 也意味着 `?debug=0` 会启用它（仅开发辅助，QA 报告已记录）。

### 声音系统：程序化治愈夜曲 + 清脆 Q 弹苹果音

- 音频上下文：`ensureAudioContext()` 创建 `AudioContext`，输出接到 `audioOut` 与 `AnalyserNode`（供 QA / 调试读取电平）。`window` 在 `pointerdown / touchstart / keydown / click` 的**捕获阶段**注册 `unlockAudio`，并监听 `document` 的 `WeixinJSBridgeReady`；`AudioContext` 处于 `suspended` 或 `interrupted` 时调用 `resume()`。首次手势之前不会创建或播放；`muted && musicMuted` 时直接跳过；没有 Web Audio 或被拒绝时全部 `try / catch` 静默降级。
- 背景音乐：`BGM_CHORDS` 是 D 大调的 8 个和弦（Dmaj9 → Bm7 → Gmaj7 → A6/9 → Dmaj9 → F#m7 → Gmaj7 → A7sus4），`BGM_BEAT = 0.96s`、4 拍一个和弦；`BGM_PHRASES` 为每个和弦 4 个音的八音盒乐句（共 8 句，沿用同样的和声顺序）。`scheduleBgmChord()` 为每个音画 2 个略微 detune 的振荡器（正弦 −5 cent、三角波 +6 cent），经 600→980→700Hz 的低通；另有根音低 12 度的低音、`scheduleBgmBell()` 的 3 个泛音铃音（3600Hz lowpass、`StereoPanner` ±0.22）与 3.2 秒 `ConvolverNode` 卷积混响（湿声 0.36、pad send 0.55、bell send 0.72）。`musicSchedulerTick()` 每 240ms 检查一次、提前 1.8s 排程；`setInterval` 只用于音频排程，画面仍由 rAF 驱动。
- 音乐状态与 duck：`bgm = { active, graph, timer, nextChordAt, chordCursor, duck }`。开始游戏或点 ♪ 时 `startBackgroundMusic()` 用 `setTargetAtTime(BGM_MASTER_LEVEL, …)` 淡入；暂停 `setMusicDuck(0.55)`（音乐继续）、继续 1、结束 0.8、通关 0.92；吃苹果 `pulseMusicDuck()` 在约 0.16s 内压到 62% 再回升。重开新局重置为 1。`musicMuted` 为真时不启动；关闭时 `stopBackgroundMusic()` 淡出并断开连接（约 1.1s 后清理）。
- 音乐开关：`#musicToggle` 位于 `#restartToggle` 与 `#soundToggle` 之间；`syncMusicUI()` 同步 `.is-muted`、`aria-pressed`、`aria-label`（关闭背景音乐 / 开启背景音乐）与 `title`。点击切换 `musicMuted` 并写入 `neon-snake-music-v1`（`'1'` 关、`'0'` 开，默认开）；停 / 启音乐不影响 `muted`，`neon-snake-sound-v1` 照旧只管音效。
- 吃苹果 SFX：`playEat(colorIndex)` 的根音取 D 大调五声 `roots`（D5 587.33、E5 659.25、F#5 739.99、A5 880、B5 987.77、D6 1174.66、E6 1318.51 Hz，按色序循环）。先发声一个约 40ms 的噪声缓冲 `getEatClickBuffer()`，经 5200Hz、Q 0.8 的带通与约 35ms 的短包络；`playTone(root*2, …)` / `playTone(root*3, …)` 做玻璃感短 ding；`playBounce()` 用 0.82×→1.3×→1× 的 sine 上滑回落（约 0.19s），约 82ms 后再用 1.26× 根音来一次（约 0.15s），并叠一层 2× 根音的 triangle halo。
- 其它 SFX：`playStart()` / `playPause()` / `playResume()` / `playDeath()` / `playWin()` / `playToggleOn()` 等经 `playTone` 输出，电平均乘以 2.1 做配平；`muted` 为真时 `playTone()` 与 `playEat()` 直接返回，不影响音乐。

### 手机 / 微信适配

- meta：`viewport` 带 `viewport-fit=cover`；另有 `format-detection`（telephone / email / address=no）、`apple-mobile-web-app-capable`、`mobile-web-app-capable`、`og:title` / `og:description`、`theme-color` 与 `description`。
- 安全区与高度：`.app` 的 padding 以 `env(safe-area-inset-*)` 叠加，`min-height: 100dvh`（带 `100vh` / `100svh` 回退）；`html, body` 设 `text-size-adjust: 100%` 与 `overscroll-behavior: none`。
- 触摸：`body` 与按钮 `touch-action: manipulation`，棋盘与方向按钮 `none`；棋盘与方向按钮上的非被动 `touchmove` 会 `preventDefault()`；无 PointerEvent 时退回 Touch Events；棋盘禁用文字选择与长按菜单。
- 音频：见上节「声音系统」——捕获阶段解锁、`WeixinJSBridgeReady`、`suspended` / `interrupted` 恢复。
- 小屏顶栏：≤400px 音效按钮只留喇叭图标并保留 `aria-label`；320 / 390 / 401 / 760 宽 playing 状态四个按钮已适配。
- 本地预览与部署：`serve.mjs` 是零依赖 Node 静态服务器（`node serve.mjs [port]`，默认 8787，监听 0.0.0.0，打印本机与局域网地址；防目录穿越、屏蔽 dotfile / node_modules、`Cache-Control: no-store` 等响应头）。`微信打开说明.md` 讲清 GitHub Pages / Cloudflare Pages / Netlify Drop / 自有服务器的 HTTPS 部署，以及「微信不能直接打开 .html 附件」「局域网 HTTP 只适合试玩」。

## 已知限制

- 最高分、音效开关与音乐开关只存在当前浏览器的 localStorage 里（键名 `neon-snake-best-v1` / `neon-snake-sound-v1` / `neon-snake-music-v1`），换浏览器、清除站点数据或以其他路径 / 域名打开时会重新计数；没有联网排行榜或云同步。
- 背景音乐与全部音效由 Web Audio 现场合成，受浏览器自动播放策略约束，首次真实手势之前不会发声；浏览器不支持 Web Audio 时静默无声，不影响游玩。切到后台再回来，系统可能挂起 AudioContext，需要再点一次页面或按钮来恢复（见 [微信打开说明.md](微信打开说明.md)）。
- 背景音乐是固定的 8 和弦 / 8 句八音盒循环（约 30.7 秒一轮），不是随机或无限生成的长曲，反复听会出现同样的和声与旋律；也没有独立的音量滑杆——只有音乐 / 音效两个开关，实际音量跟随设备媒体音量。
- 当前环境没有真实微信客户端与真机：微信适配只经过无头 Edge 的移动端模拟与代码检查，iOS WKWebView / Android XWeb 的实际音频解锁、音质 / 音量与滑动手感仍需真机验证。
- 微信里不能直接打开聊天中的 `.html` 文件，必须部署到 HTTPS 静态托管后发链接；`node serve.mjs` 提供的是局域网 HTTP，仅适合试玩。若微信缓存了旧版，可在链接后加 `?v=2` 再打开。
- 苹果颜色按固定 7 色色盘顺序循环，而不是随机抽取：相邻两颗必定不同，但可预期；每次重开都从樱桃红开始。
- LEVEL 只是随进食进度显示的等级（每 2 颗 +1，上限 09），不改变规则或触发额外事件；实际难度来自步进速度。
- 自动暂停只在页面隐藏（`visibilitychange`）时触发；把窗口并排摆着、只是失去焦点时不会自动暂停。
- 触屏方向键在触屏 / 粗指针设备以及 ≤760px 的窄窗口里显示（窄桌面窗口同样会出现 dpad）；更宽的桌面窗口不显示，改用键盘。
- `prefers-reduced-motion: reduce` 是「减弱」而非「全部静止」：粒子爆发数量减半、苹果环绕星仍会缓慢移动，背景的静态点阵与氛围光仍在。
- 这是一个纯单机小游戏，不含联网排行榜、关卡、皮肤商店、存档导入导出或手柄支持。

