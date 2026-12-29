# 霓虹贪吃蛇 · 独立 QA 验收报告

- **日期**：2026-12-30（本次实际运行：2026-12-29T16:14:00.843Z → 2026-12-29T16:15:20.592Z，耗时 79.7 s）
- **角色**：独立 QA（qa-engineer）；不修改实现，只写 `qa/verify.mjs`、`qa/report.md`、`qa/artifacts/`
- **被测文件**：`index.html` — 121,859 bytes；mtime 2026-12-30 00:05:28；sha256 `09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d`（Lead 确认冻结的第二轮最终版，2026-12-30 00:05:28；新增：背景治愈音乐、清脆 Q 弹吃苹果音效、#musicToggle 与 neon-snake-music-v1、微信 / 手机适配（viewport-fit / 100dvh / 安全区 / WeixinJSBridgeReady / Touch 兜底）、serve.mjs、微信打开说明.md；第一轮 99,253 B / 8859f0c4… 全部功能回归仍通过）
- **结论**：**PASS** — 37/37 项测试通过，0 项失败；528/528 条断言通过，0 条失败。
- **环境**：win32 10.0.19045；Microsoft Edge **159.0.4402.78**（headless=new + CDP）；Node **v24.22.3**；零 npm 依赖；无头渲染、`--mute-audio`（实测 analyser 在 --mute-audio 下仍有 RMS/peak 数据）
- **视口**：桌面 1440×900 DPR 1（mobile:false）；移动端 390×844 DPR 1（mobile:true + touch 模拟，maxTouchPoints=5）；窄桌面 320/360/390/401/760 × 844 DPR 1（mobile:false，无触屏，验证窄屏顶栏与 d-pad）；移动端会话以 `Emulation.setUserAgentOverride` 设为 MicroMessenger（iPhone）UA + touch 模拟；WeixinJSBridgeReady 通过 document 事件派发验证
- **运行命令**：`node qa/verify.mjs`（本机 PATH 没有 node，本次实际用 `"C:\Users\<用户名>\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe" qa/verify.mjs`；任何 Node ≥22 且可执行 `node` 的环境都可直接 `node qa/verify.mjs`）
- **测试方式**：Node 内置 `http` 启动随机端口本地静态服务器 + 随机远程调试端口启动无头 Edge；用 CDP `Input.dispatchKeyEvent` / `dispatchMouseEvent` / `dispatchTouchEvent` 发真实输入；`window.__snakeDebug`（仅 `?debug=1`）读取/摆位仅供参考，不替代真实输入；每次测试单独统计 console error / exception / log error；音频用页面内 `getAudioLevels()`（AnalyserNode）在 1.4–1.5s 窗口采 RMS/peak，并检查 ~250ms 回落；`--mute-audio` 不影响 analyser 数据（实测）。
- **User-Agent**：`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36 Edg/159.0.0.0`

## 一、需求逐项结果（第一轮 16 项 + 第二轮新①–新⑤）

| 需求 | 验收内容 | 对应测试 | 结果 |
| --- | --- | --- | --- |
| 1 | 加载零 console error / exception / log error、零外链 | 01 | PASS |
| 2 | 初始 ready：Canvas 已绘 / overlay 可见 / score 000 / 下一颗樱桃红 / 蛇长 4 | 02 | PASS |
| 3 | 开始后 overlay 隐藏、phase playing、顶栏暂停/重开按钮出现 | 03 | PASS |
| 4 | 真实 Arrow 键开始与转向；WASD 转向 | 04a、04b、04c | PASS |
| 5 | 吃苹果 +1 分 +1 长；连续 7~8 颗必换色、7 色循环；HUD 名称/变量/色盘/画布同步 | 05、X1 | PASS |
| 6 | 反向键不导致立即死亡/反向 | 06 | PASS |
| 7 | 转向缓冲：连续两次合法转向依次生效 | 07 | PASS |
| 8 | 撞墙结束、咬到自己结束；over overlay、finalScore/Best/颗数/长度、文案 | 08 | PASS |
| 9 | 暂停/继续：Space 与按钮；暂停期间定时器不推进 | 09 | PASS |
| 10 | R / 再来一局 / 顶栏重开：清零分数与长度、隐藏 overlay、恢复 playing | 10、08 | PASS |
| 11 | best 写入 localStorage（neon-snake-best-v1）并在刷新后保留；新纪录/非纪录文案 | 11 | PASS |
| 12 | 音效按钮 aria-pressed 切换、localStorage（neon-snake-sound-v1） | 12 | PASS |
| 13 | 移动端 390×844：无横向溢出、d-pad 与暂停/重开可见、触屏转向/滑动/开始/重开 | 13a、13b、13c、13d、13e | PASS |
| 14 | 桌面 1440×900：布局无溢出、双栏、截图 | 14 | PASS |
| 15 | prefers-reduced-motion: reduce：不报错、可玩 | 15 | PASS |
| 16 | 快速重复 R / 快速方向键不崩溃 | 16 | PASS |
| 新① | 手机微信适配：MicroMessenger UA 下加载 / 触屏开始 / 转向 / 音乐；meta + CSS + JS 适配（真机微信未测） | 20、24 | PASS |
| 新② | 治愈背景音乐：音乐按钮与 neon-snake-music-v1；无手势不建 AudioContext → 首次手势解锁；analyser 有真实 RMS/peak；暂停 duck 0.55 / 继续 1 / 结束 0.8；点开/关闭可听 | 17、18 | PASS |
| 新③ | 吃苹果音效更清脆 Q 弹：previewEat 峰值上升并在 ~250ms 回落；7 个音色索引均发声；sound / music 独立（听感主观未测） | 19 | PASS |
| 新④ | 窄屏顶栏：320/360/390/401/760 playing 时 4 按钮可命中不溢出；≤400 音效仅图标，文本保留 | 21 | PASS |
| 新⑤ | serve.mjs 与文档：200/HEAD/405/路径穿越与点文件拒绝；README 链接 / 微信打开说明抽查 | 22、23 | PASS |

附加验证（需求之外、按当前实现/README 声明补测）：X1 实时计时器吃苹果、X2 蛇尾让位不算自撞、X3 无 debug 参数不暴露调试桥仍可玩、X4/X5 `file:///` 直接打开（无参数可运行；debug 下状态/best 持久化）、X6 开始按钮/点击棋盘/暂停层按钮/P/Esc、X7 最终审计、13e ≤760px 窄桌面显示 d-pad。第二轮新增：17 音乐按钮与持久化、18 治愈背景音乐 + analyser + duck、19 吃苹果音效峰值/回落 + 独立开关、20 微信 UA 触屏实测、21 窄屏顶栏 5 宽度、22 serve.mjs、23 文档与 README 抽查、24 微信 meta/CSS/WeixinJSBridgeReady 静态适配。

## 二、全部测试项（按执行顺序）

| ID | 区域 | 验收项 | 结果 | 断言 | 关键判断数据（本次实测） |
| --- | --- | --- | --- | --- | --- |
| 01 | A · 加载与初始画面 | 加载：零 console error / exception / log error，零外链/零外部请求 | **PASS** | 11/11 | readyState=complete; requests=1; externalRequests=0; consoleErrors=0; resources=0; debugApi=14 |
| 02 | A · 加载与初始画面 | 初始 ready：Canvas 已绘 / overlay 可见 / score 000 / 下一颗樱桃红 / 蛇长 4 | **PASS** | 22/22 | score=0; next=樱桃红; snake=[{"x":12,"y":12},{"x":11,"y":12},{"x":10,"y":12},{"x":9,"y":12}]; foodPos=[20,6]; canvas={"width":600,"height":600,"bright":4068,"greenish":2023,"dataUrlLength":227422}; overlay=ready; audioState=none; musicActive=false; musicButton={"aria":"关闭背景音乐","pressed":"true"}; screenshot=desktop-ready-qa.png (1440×900) |
| 14 | A · 加载与初始画面 | 桌面 1440×900：双栏布局、无横向溢出、无元素越界，截图已存 | **PASS** | 9/9 | scroll=[1440,900]; overflow=0; gridCols=["396px","620px"]; intro={"left":176,"top":148.6,"right":572,"bottom":461.2,"width":396,"height":312.6}; stage={"left":644,"top":148.6,"right":1264,"bottom":792.6,"width":620,"height":644}; board={"left":654,"top":158.6,"right":1254,"bottom":758.6,"width":600,"height":600}; touchDisplay=none |
| 03 | A · 加载与初始画面 | Enter 开始：overlay 隐藏 / phase=playing / 顶栏暂停·重开按钮出现 / 自动步进 | **PASS** | 10/10 | start={"phase":"playing","score":0,"head":{"x":12,"y":12}}; after380ms={"head":{"x":13,"y":12},"score":0,"length":4,"food":"樱桃红"}; overlayHidden=true; pauseVisible=true; restartVisible=true; screenshot=desktop-qa.png (1440×900) |
| 04a | B · 真实键盘输入 | ArrowUp 从 ready 开始游戏：入队 up，首步向上 | **PASS** | 7/7 | startedBy=ArrowUp (CDP Input.dispatchKeyEvent); queueAtStart=["up"]; afterStep={"direction":"up","head":{"x":12,"y":11}} |
| 04b | B · 真实键盘输入 | 方向键连续转向：← ↓ → ↑ 依次生效（每次一步） | **PASS** | 10/10 | final={"direction":"up","head":{"x":12,"y":11}}; keys=["ArrowLeft","ArrowDown","ArrowRight","ArrowUp"] |
| 04c | B · 真实键盘输入 | WASD 转向：W↑ → D→ → S↓ → A← 依次生效 | **PASS** | 11/11 | final={"direction":"left","head":{"x":12,"y":12}}; keys=["KeyW","KeyD","KeyS","KeyA"] |
| 06 | B · 真实键盘输入 | 反向键被拒绝：朝左按 → / 朝右按 ← 均不掉头、不死亡（含真实定时器） | **PASS** | 8/8 | direction=right; head={"x":14,"y":12}; note=按 ← 后再运行真实 rAF 定时器 380ms 仍存活 |
| 07 | B · 真实键盘输入 | 转向缓冲：快速按 ↑← 依次生效，队列上限 3（第 4 个被拒绝） | **PASS** | 7/7 | bufferedTurns=["up","left"]; applied={"direction":"left","head":{"x":11,"y":11}}; maxQueue=3; threeStepDirs=["up","left","down"] |
| 05 | C · 吃苹果与换色 | 连续吃 8 颗：分数+1、蛇长+1、下一颗必换色、7 色循环，HUD 色名/--food/色盘/画布像素同步 | **PASS** | 96/96 | sequence=["1:樱桃红→琥珀橙","2:琥珀橙→柠檬黄","3:柠檬黄→极光青","4:极光青→电光蓝","5:电光蓝→紫罗兰","6:紫罗兰→霓虹粉","7:霓虹粉→樱桃红","8:樱桃红→琥珀橙"]; bestBefore=0; bestAfter=8; sampledAt=15,8（确定性）; colorProbe=[{"next":"琥珀橙","exactPixels":3,"minDelta":0,"haloAbove35":640},{"next":"柠檬黄","exactPixels":0,"minDe…; screenshot=desktop-color-cycle-qa.png (1440×900) |
| X1 | C · 吃苹果与换色 | 实时 rAF 计时器吃苹果（不调用 debug.step）：约 150ms 后自动吃到，+1 分 +1 长度并换色 | **PASS** | 6/6 | elapsedMs=123; stepInterval=144; setupHead={"x":12,"y":12}; headAtDetect={"x":13,"y":12}; score=1; length=5; next=琥珀橙 |
| 08 | D · 结束与覆盖层 | 撞墙结束 + 咬到自己结束：over overlay、finalScore/Best/颗数/长度与文案；「再来一局」可重开 | **PASS** | 13/13 | wall={"cause":"wall","title":"本局结束","reason":"撞到边界了，一颗苹果还没吃到。再来一次吧。","finalScore":"0","finalBest":"8","f…; self={"cause":"self","title":"本局结束","reason":"咬到自己了，一颗苹果还没吃到。再来一次吧。","finalScore":"0","finalBest":"8","f… |
| X2 | D · 结束与覆盖层 | 蛇尾同一帧让位不算自撞（README/规则）：头下一步进入原蛇尾格仍存活 | **PASS** | 4/4 | before=[{"x":5,"y":5},{"x":5,"y":6},{"x":6,"y":6},{"x":6,"y":5}]; after=[{"x":6,"y":5},{"x":5,"y":5},{"x":5,"y":6},{"x":6,"y":6}]; phase=playing |
| 09 | E · 暂停、重开与最高分 | 暂停/继续：Space 与顶栏按钮均可，暂停期间蛇/累积器/动画时间冻结，继续后恢复移动 | **PASS** | 16/16 | spacePause={"frozenHead":{"x":7,"y":12},"accum":43.3999999998141,"animTime":470.09999999962747}; resumedHead={"x":10,"y":12}; buttonPause={"frozenHead":{"x":5,"y":12},"accum":49.09999999981301}; resumedHead2={"x":8,"y":12}; screenshot=desktop-paused-qa.png |
| 10 | E · 暂停、重开与最高分 | R / 顶栏重开按钮：清零分数与长度、隐藏 overlay、恢复 playing，best 保留 | **PASS** | 10/10 | beforeR={"score":2,"length":6,"best":8}; afterR={"score":0,"length":4,"head":{"x":12,"y":12},"next":"樱桃红"}; beforeButton={"score":1,"length":5}; afterButton={"score":0,"length":4,"head":{"x":12,"y":12},"next":"樱桃红"} |
| 11 | E · 暂停、重开与最高分 | best 写入 localStorage 并在刷新后保留；新纪录 / 零分 / 平分文案合理，over 字段与 state 一致 | **PASS** | 15/15 | key=neon-snake-best-v1; newRecord={"title":"新纪录！","score":2,"bestBefore":0,"bestAfter":2,"finalScore":"2","finalBest":"2","finalEaten…; afterReload={"best":2,"bestText":"002"}; zeroScore={"title":"本局结束","reason":"撞到边界了，一颗苹果还没吃到。再来一次吧。","finalBest":"2"}; equalBest={"title":"本局结束","finalScore":"2","finalBest":"2"} |
| 12 | F · 音效、快速输入、减弱动效 | 音效按钮：aria-pressed 切换、音效文案、localStorage neon-snake-sound-v1 持久化 | **PASS** | 10/10 | key=neon-snake-sound-v1; sequence=["initial:null, pressed=true","click:1, pressed=false","reload:1, pressed=false","click:0, pressed=…; note=真实鼠标点击 + 刷新验证；音效实际发声另见 19 的 analyser 峰值测试 |
| 17 | K · 音乐按钮与持久化 | 音乐按钮：aria-pressed / aria-label / title / 图标切换 / neon-snake-music-v1 持久化 / 与音效独立 | **PASS** | 14/14 | key=neon-snake-music-v1; sequence=["initial:null, pressed=true","click:1, pressed=false","reload:1, pressed=false","click:0, pressed=…; note=真实鼠标点击 + 刷新；aria/title/图标/localStorage 全验 |
| 18 | K · 背景音乐 | 背景音乐：无手势不建 AudioContext → 首次手势解锁 → analyser 有真实 RMS/peak → 暂停 duck 0.55 / 继续 1 / 结束 0.8 → 再来一局回 1 | **PASS** | 14/14 | music={"maxRms":0.0725,"maxPeak":0.1893,"avgRms":0.0416,"samples":34}; duckSequence={"playing":1,"paused":0.55,"resumed":1,"over":0.8,"restart":1}; pausedMaxRms=0.046 |
| 19 | L · 吃苹果音效与独立开关 | 吃苹果音效：music 静音下 previewEat 令 analyser 峰值上升并在 ~250ms 回落；7 个音色都发声；sound/music 开关独立 | **PASS** | 19/19 | eatPeak=0.1117; peakAtMs=36; at250={"peak":0.0005,"rms":0.0002}; tail={"peak":0}; sevenPeaks=[0.1117,0.1047,0.1097,0.1125,0.101,0.1087,0.1031]; silentWhenMutedPeak=0; musicBesideSoundMuteMaxRms=0.0522; quietAfterMusicOffMaxRms=0; eatAfterMusicOffPeak=0.1117; note=analyser 量化 RMS/peak；声音是否“治愈/清脆 Q 弹”属主观听感，未人工评分 |
| 24 | M · 微信 / 手机兼容静态适配 | 微信适配：meta / CSS 特性 / WeixinJSBridgeReady 解锁；无手势仍不建 AudioContext | **PASS** | 10/10 | meta={"viewport":"width=device-width, initial-scale=1, viewport-fit=cover","format":"telephone=no, email…; cssChecks={"dvh":true,"safe":true,"textSize":true,"overscroll":true,"callout":true,"touchNone":true,"touchMan…; computed={"htmlOverscroll":"none","bodyTouch":"manipulation","canvasTouch":"none"}; bridgeAudioState=running; srcChecks={"weixin":true,"gestures":true,"touchmove":true,"pointerFallback":true,"touchFal… |
| 16 | F · 音效、快速输入、减弱动效 | 快速连按 24 次 R / 40 次方向键不崩溃；暂停中连按 R 可恢复 playing | **PASS** | 13/13 | rapidR=24; rapidDirections=40; stepped=8; queueAfterRapid=[]; phaseAfter=playing; note=所有按键均为真实 CDP Input.dispatchKeyEvent |
| 15 | F · 音效、快速输入、减弱动效 | prefers-reduced-motion: reduce：CSS 动画降级、不报错、可开始/吃苹果/结束 | **PASS** | 9/9 | mediaMatches=true; animations={"ambient":"none","orb":"none"}; eatScore=1; over={"title":"本局结束","finalScore":"1","finalBest":"2"}; screenshot=desktop-reduced-motion-qa.png |
| 13e | I · 移动端 390×844 | ≤760px 窄桌面（mobile:false，无触屏模拟）也显示 d-pad 且无横向溢出 | **PASS** | 7/7 | viewport=390×844（mobile:false）; coarse=false; hoverNone=false; touchDisplay=flex; pads=["up:46×44","left:46×44","down:46×44","right:46×44"]; scrollWidth=390; restoredTouchDisplay=none |
| 21 | N · 窄屏顶栏（320/360/390/401/760） | playing 时 4 个顶栏按钮在 320/360/390/401/760 均可命中不溢出；≤400 音效仅图标但 #soundLabel 文本保留 | **PASS** | 37/37 | widths=[320,360,390,401,760]; rows=[{"w":320,"scrollWidth":320,"overflow":0,"pause":{"left":159,"top":16,"right":191,"bottom":48,"widt… |
| X3 | G · 调试桥与 file:// | 不带 debug 参数打开：window.__snakeDebug 不暴露，但 Enter 开始 / Space 暂停继续 仍正常 | **PASS** | 9/9 | url=http://127.0.0.1:53690/index.html; debugType=undefined; phaseSequence=["ready","playing","paused","playing"]; note=无 debug 时用真实键盘 + DOM 状态验收 |
| X4 | G · 调试桥与 file:// | file:/// 直接打开（无参数，模拟双击）：ready → Enter 开始 → 真实计时器自动跑到撞墙，证明可运行 | **PASS** | 8/8 | protocol=file:; url=file:///C:/Users/<用户名>/Downloads/%E8%B4%AA%E5%90%83%E8%9B%87/index.html; elapsedToWallMs=758; title=本局结束; reason=撞到边界了，一颗苹果还没吃到。再来一次吧。; finalScore=0; finalBest=0; finalLength=4; screenshot=file-protocol-qa.png (1440×900) |
| X5 | G · 调试桥与 file:// | file://?debug=1：状态可读、吃苹果换色、best 写入 file:// localStorage 并在刷新后保留 | **PASS** | 6/6 | protocol=file:; bestItem=1; beforeReload={"score":1,"length":5,"next":"琥珀橙"}; afterReload={"best":1,"bestText":"001"}; screenshot=file-debug-qa.png |
| X6 | H · 补充交互 | 开始按钮 / 点击棋盘 / 暂停层继续·重开 / P、Esc / ready 下 Space 开始 | **PASS** | 9/9 | clickStart=true; clickBoard=true; overlayResume=true; overlayRestart=true; P=true; Escape=true; spaceFromReady=true |
| 22 | O · 本地服务器 serve.mjs | serve.mjs：随机端口启动；GET / 与 /index.html 200；/qa/report.md 200；HEAD；405；路径穿越/点文件拒绝 | **PASS** | 14/14 | port=53733; stdout=["  霓虹贪吃蛇 · 本地预览已启动","  本机：  http://localhost:53733/","  局域网（同一 Wi-Fi 的手机 / 微信可试）：","          http…; securityHeaders=true; traversal=[{"path":"/..%2f..%2fWindows/win.ini","status":403,"leaked":false},{"path":"/..%5c..%5cWindows%5cwi…; node=v24.22.3 |
| 23 | P · 文档与 README 抽查 | 文档：README 相对链接全部可达；微信打开说明含关键步骤/键名/限制；无占位符 | **PASS** | 7/7 | readmeBytes=38095; relativeLinks=14; missing=[]; guideBytes=9325; guideChecks={"https":true,"serve":true,"keys":true,"bridge":true,"viewport":true,"audio":true,"realDevice":true}; readmeMentionsRound2={"tests":true,"checks":true,"bytes":true,"hash":true,"shots":true}; staleReadmeQaMentions=[]; note=Lead 已在 QA 完成后把 README 的「自动化验收」回填为第二轮结果：37/37、528/528、121,859 B、09b33cf9…、17 张 *-qa.png；readmeMenti… |
| 13a | I · 移动端 390×844 | 移动端 ready：390×844 无横向溢出、d-pad/开始按钮可见、Canvas 已绘 | **PASS** | 15/15 | viewport=390×844@1x; scrollWidth=390; scrollHeight=844; overflow=0; dpad={"left":79.8,"top":629.6,"right":225.8,"bottom":721.6,"width":146,"height":92}; pads=["up:46×44","left:46×44","down:46×44","right:46×44"]; canvas=[342,342]; touchDisplay=flex; screenshot=mobile-ready-qa.png (390×844) |
| 13b | I · 移动端 390×844 | 触屏点「开始游戏」→ playing；顶栏暂停/重开与 d-pad 可见；四个方向按钮触控转向生效（含 .is-pressed） | **PASS** | 18/18 | startedBy=touch tap on [data-action=start]; headAtTapReturn={"x":12,"y":12}; headAfterAuto320ms={"x":14,"y":12}; note=CDP touchEnd/tap 的延迟不定：本次 tap 返回并 freeze 时蛇头在 (12,12)~更前；随后页面内放行 320ms 验证真实自动移动；属测试时序处理，不是游戏缺陷; dpadTurns=["up (manual touchStart: .is-pressed=true)","right","down","left"]; final={"direction":"left","head":{"x":12,"y":12}}; screenshot=mobile-qa.png (390×844) |
| 13c | I · 移动端 390×844 | 棋盘滑动转向：向下 / 向左生效，反向滑动被拒绝；滑动不滚动页面 | **PASS** | 8/8 | swipes=["down 90px → direction down (12,13)","left 90px → direction left (11,13)","right 90px → rejected, …; scroll=[0,0]; final={"direction":"left","head":{"x":10,"y":13}} |
| 13d | I · 移动端 390×844 | 滑动开始 / 触屏顶栏暂停继续 / 触屏结束层与「再来一局」 | **PASS** | 14/14 | swipeStart={"direction":"left","head":{"x":9,"y":12}}; touchRestart=true; touchPauseResume=true; touchAgain=true; over={"finalScore":"0","finalLength":"4","finalBest":0,"screenshot":"mobile-over-qa.png"}; pausedScreenshot=mobile-paused-qa.png |
| 20 | P · 手机微信（MicroMessenger UA + 触屏） | 微信 UA 下：加载 ready、触屏开始解锁音频并启动音乐（analyser 有数据）、d-pad/滑动转向、♪ 触摸开关 | **PASS** | 17/17 | ua=Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mob…; meta={"viewport":"width=device-width, initial-scale=1, viewport-fit=cover","format":"telephone=no, email…; audioAtTouchStart={"audioState":"running","musicActive":true,"maxRms":0.0494,"maxPeak":0.135}; turns=["d-pad up → (12,11)","swipe down → (12,13)"]; musicTouchOff={"maxRms":0}; musicTouchOn={"maxRms":0.0486};… |
| X7 | J · 最终审计 | 全程最终审计：零 console error / exception / log error / 崩溃 / 外部请求；README 抽查；测试期间 index 稳定 | **PASS** | 15/15 | desktopErrors=0; mobileErrors=0; consoleEntries=0; logEntries=1; requests=34; externalRequests=0; screenshots=17; readmePlaceholders=false; indexSha256=09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d; indexUnchanged=true |

## 三、失败项与证据

**无** — 本次运行 0 项失败、0 条断言失败、0 个 console error / exception / log error。

## 四、断言明细（全部，按测试分组）

<details><summary><b>01 · 加载：零 console error / exception / log error，零外链/零外部请求</b> — PASS (11/11)</summary>

- ✅ document.readyState = complete — complete
- ✅ 页面标题包含「霓虹贪吃蛇」 — 霓虹贪吃蛇 · NEON SNAKE
- ✅ URL 为本地 HTTP + ?debug=1 — http://127.0.0.1:53690/index.html?debug=1
- ✅ 仅 ?debug=1 时暴露 window.__snakeDebug，且 14 个 API 齐全（含 previewEat / getAudioLevels） — ["freeze","getAudioLevels","getState","pause","placeSnake","press","previewEat","restart","resume","setAccumulator","setFood","snap","start","step"]
- ✅ 单文件：1 个内联脚本、0 个外链脚本 — {"inlineScripts":1,"externalScripts":0}
- ✅ 无外链资源（img/link/iframe/audio/video，除 data: favicon） — []
- ✅ Performance 资源条目为 0（只加载了文档本身） — []
- ✅ CDP Network：全部请求均为同源文档，无外部请求 — {"requests":["http://127.0.0.1:53690/index.html?debug=1"],"external":[]}
- ✅ console.error / exception / log error 为 0 — []
- ✅ 无页面崩溃 / CDP 错误 — {"crashes":[],"cdpErrors":[]}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>02 · 初始 ready：Canvas 已绘 / overlay 可见 / score 000 / 下一颗樱桃红 / 蛇长 4</b> — PASS (22/22)</summary>

- ✅ phase = ready — ready
- ✅ 蛇长 4 且初始蛇身位置正确（(12,12)→(9,12)，朝右） — {"length":4,"snake":[{"x":12,"y":12},{"x":11,"y":12},{"x":10,"y":12},{"x":9,"y":12}],"direction":"right"}
- ✅ score=0 / eatenCount=0 / best=0 — {"score":0,"eaten":0,"best":0}
- ✅ 初始苹果为樱桃红（#ff4d6d，色盘 index 0） — {"x":20,"y":6,"colorIndex":0,"name":"樱桃红","hex":"#ff4d6d","rgb":[255,77,109]}
- ✅ 初始苹果在上半区（避免被 ready 面板遮挡）且不在蛇身 — {"food":[20,6]}
- ✅ overlay 可见且为 ready 屏（paused/over 屏隐藏） — {"mode":"ready","overlayVisible":true,"readyScreenVisible":true}
- ✅ 「开始游戏」按钮可见且可命中 — {"visible":true,"hit":true,"text":"开始游戏 →"}
- ✅ HUD：score 000 / best 000 / 下一颗 樱桃红 — {"scoreText":"000","bestText":"000","nextName":"樱桃红"}
- ✅ --food / --food-rgb 与当前苹果颜色一致 — {"foodVar":"#ff4d6d","foodRgbVar":"255, 77, 109"}
- ✅ 下一颗色名文字颜色与色点渐变使用当前色 — {"nextNameColor":"rgb(255, 77, 109)","orbBg":"radial-gradient(circle at 34% 28%, rgb(255, 255, 255) 0%, rgba(255, 255, 255, 0.78) 9%, rgb(255, 77, 109) 40%, rgba(255, 77, 109, 0.7) 78%, rgb(24, 11, 20) 100%)"}
- ✅ 色盘 7 点，当前高亮 index 0（樱桃红），色值与 PALETTE 一致 — {"count":7,"current":0,"bg":"rgb(255, 77, 109)"}
- ✅ 顶栏暂停/重开按钮在 ready 隐藏 — {"pauseHidden":true,"restartHidden":true}
- ✅ 音乐按钮默认开启：可见可命中、aria-pressed=true、aria-label=关闭背景音乐、title 背景音乐：开、on 图标显示 off 隐藏、无 is-muted — {"visible":true,"hit":true,"pressed":"true","aria":"关闭背景音乐","title":"背景音乐：开（点击关闭）","iconOn":"block","iconOff":"none","item":null}
- ✅ 顶栏共 4 个按钮（暂停/重开/音乐/音效）；ready 下音乐与音效可见可命中 — {"count":4,"music":true,"sound":true}
- ✅ 无手势不创建 AudioContext：audioState=none、musicActive=false、musicMuted=false、analyser rms=0/peak=0 — {"audioState":"none","musicActive":false,"musicMuted":false,"lv":{"rms":0,"peak":0,"state":"none","musicActive":false,"musicMuted":false,"muted":false}}
- ✅ 阶段属性/状态文案：ready / 等待开始 / canvas aria — {"phase":"ready","status":"等待开始"}
- ✅ Canvas 有像素尺寸且为正方形（CSS 与像素） — {"width":600,"height":600,"css":[600,600]}
- ✅ Canvas 已实际绘制：亮像素 / 荧光绿像素比例达标，dataURL 非空 — {"bright":4068,"greenish":2023,"total":360000,"dataUrlLength":227422}
- ✅ viewport = 1440×900 — [1440,900]
- ✅ ready 不自动移动：600ms 后蛇/分数/阶段/overlay 不变 — {"phase":"ready","head":{"x":12,"y":12},"score":0}
- ✅ 600ms 无手势仍不创建 AudioContext：audioState=none、musicActive=false — {"audioState":"none","musicActive":false}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>14 · 桌面 1440×900：双栏布局、无横向溢出、无元素越界，截图已存</b> — PASS (9/9)</summary>

- ✅ viewport 1440×900、DPR=1 — {"vw":1440,"vh":900,"dpr":1}
- ✅ 文档无横向溢出：scrollWidth ≤ 1440 且 clientWidth = 1440 — {"scrollWidth":1440,"bodyScrollWidth":1440,"clientWidth":1440}
- ✅ 可见元素无左右越界（≥ -1px 容差） — []
- ✅ 1440×900 下无纵向页面溢出（scrollHeight ≤ 900） — {"scrollHeight":900,"innerHeight":900}
- ✅ 桌面为双栏：grid-template-columns 两列，stage 在 intro 右侧且不重叠 — {"gridCols":["396px","620px"],"intro":{"left":176,"top":148.6,"right":572,"bottom":461.2,"width":396,"height":312.6},"stage":{"left":644,"top":148.6,"right":1264,"bottom":792.6,"width":620,"height":644}}
- ✅ 棋盘 Canvas 为正方形、约 600px、位于视口内 — {"left":654,"top":158.6,"right":1254,"bottom":758.6,"width":600,"height":600}
- ✅ 桌面 1440 下 touch-controls 隐藏（细指针、>760px）、操作说明与页脚可见 — {"touch":"none","guide":"flex","footer":"flex"}
- ✅ 最高分 000 与 ready overlay 仍正确（布局检查未改变状态） — {"scoreText":"000","overlay":"ready"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>03 · Enter 开始：overlay 隐藏 / phase=playing / 顶栏暂停·重开按钮出现 / 自动步进</b> — PASS (10/10)</summary>

- ✅ Enter 后 phase = playing — playing
- ✅ overlay 立即隐藏；stage data-phase=playing；status=游戏中 — {"overlayHidden":true,"stagePhase":"playing","status":"游戏中"}
- ✅ 顶栏「暂停」按钮出现且可命中，aria-label=暂停游戏 — {"hidden":false,"visible":true,"hit":true,"aria":"暂停游戏"}
- ✅ 顶栏「重开」按钮出现且可命中，aria-label=重新开始 — {"hidden":false,"visible":true,"hit":true}
- ✅ 开始瞬间 score=0 / 蛇长 4 / 方向 right / 焦点在棋盘容器 — {"score":0,"length":4,"direction":"right","active":"canvasWrap"}
- ✅ 380ms 后蛇头已自动向右移动（x>12） — {"phase":"playing","head":{"x":13,"y":12}}
- ✅ 自动步进后数据自洽：length = 4 + score，score = eatenCount，overlay 仍隐藏 — {"head":{"x":13,"y":12},"score":0,"length":4,"overlayHidden":true}
- ✅ 按钮出现后桌面仍无横向溢出、无元素越界 — {"scrollWidth":1440,"overflow":[]}
- ✅ 顶栏两按钮都在视口内 — {"pause":{"left":1035.2,"top":24,"right":1071.2,"bottom":60,"width":36,"height":36},"restart":{"left":1079.2,"top":24,"right":1115.2,"bottom":60,"width":36,"height":36}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>04a · ArrowUp 从 ready 开始游戏：入队 up，首步向上</b> — PASS (7/7)</summary>

- ✅ 重载后回到 ready、蛇在初始位置 — {"phase":"ready","snake":[{"x":12,"y":12},{"x":11,"y":12},{"x":10,"y":12},{"x":9,"y":12}]}
- ✅ ArrowUp 从 ready 开始游戏（phase=playing） — {"phase":"playing","queue":["up"]}
- ✅ ArrowUp 作为首个方向入队：queue=[up]、direction 仍 right、蛇未动 — {"queue":["up"],"direction":"right","head":{"x":12,"y":12}}
- ✅ 开始后 overlay 隐藏、顶栏按钮出现 — {"overlayHidden":true,"pause":true,"restart":true}
- ✅ step 后 direction=up、蛇头 (12,12)→(12,11)、queue 清空 — {"direction":"up","head":{"x":12,"y":11},"queue":[]}
- ✅ 仍为 playing，未吃苹果（score=0，length=4） — {"phase":"playing","score":0,"length":4}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>04b · 方向键连续转向：← ↓ → ↑ 依次生效（每次一步）</b> — PASS (10/10)</summary>

- ✅ 真键盘 ArrowLeft 入队：queue=[left]，direction 仍为 up — {"direction":"up","queue":["left"]}
- ✅ 真键盘 ArrowLeft 生效：direction=left，蛇头→{"x":11,"y":11} — {"direction":"left","head":{"x":11,"y":11},"phase":"playing"}
- ✅ 真键盘 ArrowDown 入队：queue=[down]，direction 仍为 left — {"direction":"left","queue":["down"]}
- ✅ 真键盘 ArrowDown 生效：direction=down，蛇头→{"x":11,"y":12} — {"direction":"down","head":{"x":11,"y":12},"phase":"playing"}
- ✅ 真键盘 ArrowRight 入队：queue=[right]，direction 仍为 down — {"direction":"down","queue":["right"]}
- ✅ 真键盘 ArrowRight 生效：direction=right，蛇头→{"x":12,"y":12} — {"direction":"right","head":{"x":12,"y":12},"phase":"playing"}
- ✅ 真键盘 ArrowUp 入队：queue=[up]，direction 仍为 right — {"direction":"right","queue":["up"]}
- ✅ 真键盘 ArrowUp 生效：direction=up，蛇头→{"x":12,"y":11} — {"direction":"up","head":{"x":12,"y":11},"phase":"playing"}
- ✅ 四向转完后仍 playing、蛇长 4、score 0 — {"phase":"playing","length":4,"score":0,"direction":"up","head":{"x":12,"y":11}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>04c · WASD 转向：W↑ → D→ → S↓ → A← 依次生效</b> — PASS (11/11)</summary>

- ✅ R 重置并冻结后：playing / score 0 / center / right — {"phase":"playing","score":0,"head":{"x":12,"y":12}}
- ✅ 真键盘 KeyW 入队：queue=[up]，direction 仍为 right — {"direction":"right","queue":["up"]}
- ✅ 真键盘 KeyW 生效：direction=up，蛇头→{"x":12,"y":11} — {"direction":"up","head":{"x":12,"y":11},"phase":"playing"}
- ✅ 真键盘 KeyD 入队：queue=[right]，direction 仍为 up — {"direction":"up","queue":["right"]}
- ✅ 真键盘 KeyD 生效：direction=right，蛇头→{"x":13,"y":11} — {"direction":"right","head":{"x":13,"y":11},"phase":"playing"}
- ✅ 真键盘 KeyS 入队：queue=[down]，direction 仍为 right — {"direction":"right","queue":["down"]}
- ✅ 真键盘 KeyS 生效：direction=down，蛇头→{"x":13,"y":12} — {"direction":"down","head":{"x":13,"y":12},"phase":"playing"}
- ✅ 真键盘 KeyA 入队：queue=[left]，direction 仍为 down — {"direction":"down","queue":["left"]}
- ✅ 真键盘 KeyA 生效：direction=left，蛇头→{"x":12,"y":12} — {"direction":"left","head":{"x":12,"y":12},"phase":"playing"}
- ✅ WASD 转完后仍 playing、score 0、queue 空 — {"phase":"playing","score":0,"direction":"left","queue":[]}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>06 · 反向键被拒绝：朝左按 → / 朝右按 ← 均不掉头、不死亡（含真实定时器）</b> — PASS (8/8)</summary>

- ✅ 朝左时按 → 被拒绝：direction 仍 left，queue 为空 — {"direction":"left","queue":[]}
- ✅ 拒绝后继续朝左：(12,12)→(11,12)，仍 playing、未死亡 — {"phase":"playing","direction":"left","head":{"x":11,"y":12}}
- ✅ 朝右时按 ← 被拒绝：direction 仍 right，queue 为空 — {"direction":"right","queue":[]}
- ✅ 拒绝后继续朝右：(12,12)→(13,12)，仍 playing、未死亡 — {"phase":"playing","direction":"right","head":{"x":13,"y":12}}
- ✅ 队列已有 up 时按 ↓ 被拒绝：queue 仍为 [up] — ["up"]
- ✅ 随后仍按 up 移动：(12,12)→(12,11)，未掉头 — {"direction":"up","head":{"x":12,"y":11}}
- ✅ 真实定时循环运行 380ms：按 ← 后仍 playing 且向右移动（未死亡、未反向） — {"phase":"playing","direction":"right","head":{"x":14,"y":12}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>07 · 转向缓冲：快速按 ↑← 依次生效，队列上限 3（第 4 个被拒绝）</b> — PASS (7/7)</summary>

- ✅ 快速连按 ↑ 再 ←：queue = [up, left]，direction 仍 right（不瞬间掉头） — {"direction":"right","queue":["up","left"]}
- ✅ 第 1 步：direction=up，蛇头 (12,11)，queue 剩 [left] — {"direction":"up","head":{"x":12,"y":11},"queue":["left"]}
- ✅ 第 2 步：direction=left，蛇头 (11,11)，queue 清空 — {"direction":"left","head":{"x":11,"y":11},"queue":[]}
- ✅ 两次转向依次生效，仍 playing、未丢键 — {"phase":"playing","score":0}
- ✅ 连按 4 个合法方向：队列上限 3，queue=[up,left,down]，第 4 个 right 被丢弃 — ["up","left","down"]
- ✅ 3 个缓存方向按序生效：up → left → down，queue 清空，蛇头 (11,12) — {"dirs":["up","left","down"],"head":{"x":11,"y":12},"queue":[]}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>05 · 连续吃 8 颗：分数+1、蛇长+1、下一颗必换色、7 色循环，HUD 色名/--food/色盘/画布像素同步</b> — PASS (96/96)</summary>

- ✅ 起始：playing / score 0 / 蛇长 4 / 下一颗樱桃红 — {"phase":"playing","score":0,"length":4,"food":{"x":6,"y":12,"colorIndex":0,"name":"樱桃红","hex":"#ff4d6d","rgb":[255,77,109]}}
- ✅ 第 1 次：苹果在蛇头正前方 (6,12)，下一颗色 index=0 — {"food":[6,12],"idx":0,"head":{"x":5,"y":12}}
- ✅ 第 1 次吃后：score=1 / 蛇长=5 / eatenCount=1 — {"score":1,"length":5,"eaten":1}
- ✅ 第 1 次：下一颗颜色 index=1（琥珀橙），与刚吃掉的 樱桃红 不同 — {"eaten":"樱桃红","next":"琥珀橙","idx":1,"hex":"#ff9d2e"}
- ✅ 第 1 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[1,11],"head":{"x":6,"y":12}}
- ✅ 第 1 次：setFood 固定采样点成功 — true
- ✅ 第 1 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"001","nextName":"琥珀橙","foodVar":"#ff9d2e","foodRgbVar":"255, 157, 46"}
- ✅ 第 1 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(255, 157, 46)","swatchCurrent":1,"swatchCurrentBg":"rgb(255, 157, 46)"}
- ✅ 第 1 次：best 与 localStorage 同步（1） — {"best":1,"bestText":"001","bestItem":"1"}
- ✅ 第 1 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":3,"minDelta":0,"nearestRGB":[255,157,46],"foodRGB":[255,157,46]}
- ✅ 第 1 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":247,"bodyAbove35":247,"haloAbove35":640}
- ✅ 第 1 次：为下一步设置正前方苹果 — true
- ✅ 第 2 次：苹果在蛇头正前方 (7,12)，下一颗色 index=1 — {"food":[7,12],"idx":1,"head":{"x":6,"y":12}}
- ✅ 第 2 次吃后：score=2 / 蛇长=6 / eatenCount=2 — {"score":2,"length":6,"eaten":2}
- ✅ 第 2 次：下一颗颜色 index=2（柠檬黄），与刚吃掉的 琥珀橙 不同 — {"eaten":"琥珀橙","next":"柠檬黄","idx":2,"hex":"#ffe04d"}
- ✅ 第 2 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[20,17],"head":{"x":7,"y":12}}
- ✅ 第 2 次：setFood 固定采样点成功 — true
- ✅ 第 2 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"002","nextName":"柠檬黄","foodVar":"#ffe04d","foodRgbVar":"255, 224, 77"}
- ✅ 第 2 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(255, 224, 77)","swatchCurrent":2,"swatchCurrentBg":"rgb(255, 224, 77)"}
- ✅ 第 2 次：best 与 localStorage 同步（2） — {"best":2,"bestText":"002","bestItem":"2"}
- ✅ 第 2 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":0,"minDelta":1,"nearestRGB":[254,224,78],"foodRGB":[255,224,77]}
- ✅ 第 2 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":171,"bodyAbove35":171,"haloAbove35":504}
- ✅ 第 2 次：为下一步设置正前方苹果 — true
- ✅ 第 3 次：苹果在蛇头正前方 (8,12)，下一颗色 index=2 — {"food":[8,12],"idx":2,"head":{"x":7,"y":12}}
- ✅ 第 3 次吃后：score=3 / 蛇长=7 / eatenCount=3 — {"score":3,"length":7,"eaten":3}
- ✅ 第 3 次：下一颗颜色 index=3（极光青），与刚吃掉的 柠檬黄 不同 — {"eaten":"柠檬黄","next":"极光青","idx":3,"hex":"#3de8ff"}
- ✅ 第 3 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[23,9],"head":{"x":8,"y":12}}
- ✅ 第 3 次：setFood 固定采样点成功 — true
- ✅ 第 3 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"003","nextName":"极光青","foodVar":"#3de8ff","foodRgbVar":"61, 232, 255"}
- ✅ 第 3 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(61, 232, 255)","swatchCurrent":3,"swatchCurrentBg":"rgb(61, 232, 255)"}
- ✅ 第 3 次：best 与 localStorage 同步（3） — {"best":3,"bestText":"003","bestItem":"3"}
- ✅ 第 3 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":2,"minDelta":0,"nearestRGB":[61,232,255],"foodRGB":[61,232,255]}
- ✅ 第 3 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":252,"bodyAbove35":252,"haloAbove35":745}
- ✅ 第 3 次：为下一步设置正前方苹果 — true
- ✅ 第 4 次：苹果在蛇头正前方 (9,12)，下一颗色 index=3 — {"food":[9,12],"idx":3,"head":{"x":8,"y":12}}
- ✅ 第 4 次吃后：score=4 / 蛇长=8 / eatenCount=4 — {"score":4,"length":8,"eaten":4}
- ✅ 第 4 次：下一颗颜色 index=4（电光蓝），与刚吃掉的 极光青 不同 — {"eaten":"极光青","next":"电光蓝","idx":4,"hex":"#5d8cff"}
- ✅ 第 4 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[9,18],"head":{"x":9,"y":12}}
- ✅ 第 4 次：setFood 固定采样点成功 — true
- ✅ 第 4 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"004","nextName":"电光蓝","foodVar":"#5d8cff","foodRgbVar":"93, 140, 255"}
- ✅ 第 4 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(93, 140, 255)","swatchCurrent":4,"swatchCurrentBg":"rgb(93, 140, 255)"}
- ✅ 第 4 次：best 与 localStorage 同步（4） — {"best":4,"bestText":"004","bestItem":"4"}
- ✅ 第 4 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":2,"minDelta":0,"nearestRGB":[93,140,255],"foodRGB":[93,140,255]}
- ✅ 第 4 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":261,"bodyAbove35":261,"haloAbove35":783}
- ✅ 第 4 次：为下一步设置正前方苹果 — true
- ✅ 第 5 次：苹果在蛇头正前方 (10,12)，下一颗色 index=4 — {"food":[10,12],"idx":4,"head":{"x":9,"y":12}}
- ✅ 第 5 次吃后：score=5 / 蛇长=9 / eatenCount=5 — {"score":5,"length":9,"eaten":5}
- ✅ 第 5 次：下一颗颜色 index=5（紫罗兰），与刚吃掉的 电光蓝 不同 — {"eaten":"电光蓝","next":"紫罗兰","idx":5,"hex":"#c06bff"}
- ✅ 第 5 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[7,18],"head":{"x":10,"y":12}}
- ✅ 第 5 次：setFood 固定采样点成功 — true
- ✅ 第 5 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"005","nextName":"紫罗兰","foodVar":"#c06bff","foodRgbVar":"192, 107, 255"}
- ✅ 第 5 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(192, 107, 255)","swatchCurrent":5,"swatchCurrentBg":"rgb(192, 107, 255)"}
- ✅ 第 5 次：best 与 localStorage 同步（5） — {"best":5,"bestText":"005","bestItem":"5"}
- ✅ 第 5 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":5,"minDelta":0,"nearestRGB":[192,107,255],"foodRGB":[192,107,255]}
- ✅ 第 5 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":250,"bodyAbove35":250,"haloAbove35":739}
- ✅ 第 5 次：为下一步设置正前方苹果 — true
- ✅ 第 6 次：苹果在蛇头正前方 (11,12)，下一颗色 index=5 — {"food":[11,12],"idx":5,"head":{"x":10,"y":12}}
- ✅ 第 6 次吃后：score=6 / 蛇长=10 / eatenCount=6 — {"score":6,"length":10,"eaten":6}
- ✅ 第 6 次：下一颗颜色 index=6（霓虹粉），与刚吃掉的 紫罗兰 不同 — {"eaten":"紫罗兰","next":"霓虹粉","idx":6,"hex":"#ff66cf"}
- ✅ 第 6 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[3,8],"head":{"x":11,"y":12}}
- ✅ 第 6 次：setFood 固定采样点成功 — true
- ✅ 第 6 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"006","nextName":"霓虹粉","foodVar":"#ff66cf","foodRgbVar":"255, 102, 207"}
- ✅ 第 6 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(255, 102, 207)","swatchCurrent":6,"swatchCurrentBg":"rgb(255, 102, 207)"}
- ✅ 第 6 次：best 与 localStorage 同步（6） — {"best":6,"bestText":"006","bestItem":"6"}
- ✅ 第 6 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":5,"minDelta":0,"nearestRGB":[255,102,207],"foodRGB":[255,102,207]}
- ✅ 第 6 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":248,"bodyAbove35":248,"haloAbove35":676}
- ✅ 第 6 次：为下一步设置正前方苹果 — true
- ✅ 第 7 次：苹果在蛇头正前方 (12,12)，下一颗色 index=6 — {"food":[12,12],"idx":6,"head":{"x":11,"y":12}}
- ✅ 第 7 次吃后：score=7 / 蛇长=11 / eatenCount=7 — {"score":7,"length":11,"eaten":7}
- ✅ 第 7 次：下一颗颜色 index=0（樱桃红），与刚吃掉的 霓虹粉 不同 — {"eaten":"霓虹粉","next":"樱桃红","idx":0,"hex":"#ff4d6d"}
- ✅ 第 7 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[15,20],"head":{"x":12,"y":12}}
- ✅ 第 7 次：setFood 固定采样点成功 — true
- ✅ 第 7 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"007","nextName":"樱桃红","foodVar":"#ff4d6d","foodRgbVar":"255, 77, 109"}
- ✅ 第 7 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(255, 77, 109)","swatchCurrent":0,"swatchCurrentBg":"rgb(255, 77, 109)"}
- ✅ 第 7 次：best 与 localStorage 同步（7） — {"best":7,"bestText":"007","bestItem":"7"}
- ✅ 第 7 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":5,"minDelta":0,"nearestRGB":[255,77,109],"foodRGB":[255,77,109]}
- ✅ 第 7 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":246,"bodyAbove35":246,"haloAbove35":622}
- ✅ 第 7 次：为下一步设置正前方苹果 — true
- ✅ 第 8 次：苹果在蛇头正前方 (13,12)，下一颗色 index=0 — {"food":[13,12],"idx":0,"head":{"x":12,"y":12}}
- ✅ 第 8 次吃后：score=8 / 蛇长=12 / eatenCount=8 — {"score":8,"length":12,"eaten":8}
- ✅ 第 8 次：下一颗颜色 index=1（琥珀橙），与刚吃掉的 樱桃红 不同 — {"eaten":"樱桃红","next":"琥珀橙","idx":1,"hex":"#ff9d2e"}
- ✅ 第 8 次：新随机苹果不在蛇头正前方（避开 danger 格） — {"food":[22,15],"head":{"x":13,"y":12}}
- ✅ 第 8 次：setFood 固定采样点成功 — true
- ✅ 第 8 次 HUD 同步：score / nextName / --food / --food-rgb — {"scoreText":"008","nextName":"琥珀橙","foodVar":"#ff9d2e","foodRgbVar":"255, 157, 46"}
- ✅ 第 8 次 HUD 色名/色点颜色与色盘高亮同步 — {"nextNameColor":"rgb(255, 157, 46)","swatchCurrent":1,"swatchCurrentBg":"rgb(255, 157, 46)"}
- ✅ 第 8 次：best 与 localStorage 同步（8） — {"best":8,"bestText":"008","bestItem":"8"}
- ✅ 第 8 次画布：苹果区域存在与下一颗颜色一致的像素（最大通道差 ≤ 8/255） — {"exact":1,"minDelta":0,"nearestRGB":[255,157,46],"foodRGB":[255,157,46]}
- ✅ 第 8 次画布：苹果体亮像素充足且周围有光晕/星芒（halo35 亮于本体） — {"bodyBright":245,"bodyAbove35":245,"haloAbove35":615}
- ✅ 前 7 次吃到的颜色互不相同（7 色用完） — ["樱桃红","琥珀橙","柠檬黄","极光青","电光蓝","紫罗兰","霓虹粉"]
- ✅ 前 7 次的「下一颗」也覆盖全部 7 色 — [1,2,3,4,5,6,0]
- ✅ 第 7 次吃后循环回樱桃红（index 0） — {"i":7,"eaten":"霓虹粉","next":"樱桃红","nextIndex":0,"hex":"#ff4d6d","exact":5,"minDelta":0,"bodyBright":246,"haloAbove35":622}
- ✅ 第 8 次吃后为琥珀橙（index 1），回到第 1 次吃后的下一颗颜色 — {"first":{"i":1,"eaten":"樱桃红","next":"琥珀橙","nextIndex":1,"hex":"#ff9d2e","exact":3,"minDelta":0,"bodyBright":247,"haloAbove35":640},"eighth":{"i":8,"eaten":"樱桃红","next":"琥珀橙","nextIndex":1,"hex":"#ff9d2e","exact":1,"minDelta":0,"bodyBright":245,"haloAbove35":615}}
- ✅ 第 8 次吃到的颜色 = 樱桃红（与第 1 次相同，循环闭合） — {"first":"樱桃红","eighth":"樱桃红"}
- ✅ 8 次后最终状态：score 8 / 蛇长 12 / eatenCount 8 / 色 index 1 — {"score":8,"length":12,"eaten":8,"foodIndex":1}
- ✅ 8 次后仍 playing、best = max(preBest,8)、bestAtStart 记录开局值 — {"phase":"playing","best":8,"bestAtStart":0}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X1 · 实时 rAF 计时器吃苹果（不调用 debug.step）：约 150ms 后自动吃到，+1 分 +1 长度并换色</b> — PASS (6/6)</summary>

- ✅ R 重开后蛇头在 (12,12)，苹果成功放到正前方，由真实 rAF 循环自动吃到 — {"ok":true,"setupHead":{"x":12,"y":12},"score":1,"length":5,"eaten":1,"foodIndex":1,"foodName":"琥珀橙","head":{"x":13,"y":12},"phase":"playing","elapsed":123,"stepInterval":144}
- ✅ 约一个 stepInterval 内由真实循环自动吃到苹果（123ms，stepInterval=144） — {"elapsed":123,"score":1,"interval":144}
- ✅ 吃后：score=1 / length=5 / eatenCount=1 / 下一颗=琥珀橙 index1 — {"score":1,"length":5,"eaten":1,"next":"琥珀橙"}
- ✅ DOM 同步：score 001 / nextName 琥珀橙 / --food #ff9d2e / 色盘 index 1 — {"scoreText":"001","nextName":"琥珀橙","foodVar":"#ff9d2e","swatchCurrent":1}
- ✅ 吃后仍 playing、蛇头已自动前进（x > 初始 12，可能因帧调度多走 1~3 格，不要求恰好一格） — {"phase":"playing","setupHead":{"x":12,"y":12},"headAtDetect":{"x":13,"y":12}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>08 · 撞墙结束 + 咬到自己结束：over overlay、finalScore/Best/颗数/长度与文案；「再来一局」可重开</b> — PASS (13/13)</summary>

- ✅ 撞墙后 phase=over、gameOverCause=wall — {"phase":"over","cause":"wall"}
- ✅ over overlay 可见、仅 over 屏显示，stage phase=over / 状态「本局结束」 — {"overlay":"over","screens":[false,false,true],"stage":"over"}
- ✅ over 数据正确：finalScore 0 / finalBest 8 / 颗数 0 / 长度 4 — {"finalScore":"0","finalBest":"8","finalEaten":"0","finalLength":"4"}
- ✅ 零分撞墙文案合理：标题「本局结束」+ 撞到边界/没吃到苹果，非新纪录 — {"title":"本局结束","reason":"撞到边界了，一颗苹果还没吃到。再来一次吧。","recordClass":false}
- ✅ over 时顶栏：暂停隐藏、重开可见；「再来一局」可见可命中且获得焦点 — {"pauseHidden":true,"restartVisible":true,"againBtnHit":true,"active":"再来一局 ↻"}
- ✅ best 未被 0 分覆盖 — {"best":8,"bestBefore":8}
- ✅ 点击「再来一局」：phase=playing、score 0、蛇长 4、overlay 隐藏、下一颗樱桃红 — {"phase":"playing","score":0,"length":4,"head":{"x":12,"y":12},"overlayHidden":true}
- ✅ 重开后 best 保留 8 — {"best":8,"bestText":"008"}
- ✅ 自咬后 phase=over、gameOverCause=self — {"phase":"over","cause":"self"}
- ✅ 自咬 over overlay 可见、仅 over 屏显示；数据：score 0 / best 8 / 颗数 0 / 长度 5 — {"overlay":"over","score":"0","best":"8","eaten":"0","len":"5"}
- ✅ 自咬文案合理：标题「本局结束」+ 咬到自己/没吃到苹果，非新纪录 — {"title":"本局结束","reason":"咬到自己了，一颗苹果还没吃到。再来一次吧。"}
- ✅ 自咬时 finalLength 与 state.length 一致（5）且蛇身未越界 — {"len":5,"snake":[{"x":5,"y":5},{"x":5,"y":6},{"x":6,"y":6},{"x":6,"y":5},{"x":6,"y":4}]}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X2 · 蛇尾同一帧让位不算自撞（README/规则）：头下一步进入原蛇尾格仍存活</b> — PASS (4/4)</summary>

- ✅ 摆位成功：头 (5,5) 朝右，下一格 (6,5) 是当前蛇尾 — [{"x":5,"y":5},{"x":5,"y":6},{"x":6,"y":6},{"x":6,"y":5}]
- ✅ 进入原蛇尾格后仍 playing（未误判自撞） — {"phase":"playing","cause":""}
- ✅ 蛇头到 (6,5)、蛇长仍 4、蛇身无重复且合法 — [{"x":6,"y":5},{"x":5,"y":5},{"x":5,"y":6},{"x":6,"y":6}]
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>09 · 暂停/继续：Space 与顶栏按钮均可，暂停期间蛇/累积器/动画时间冻结，继续后恢复移动</b> — PASS (16/16)</summary>

- ✅ 起始：摆位 (5,12)→(2,12) 朝右、frozen、score 0 — {"phase":"playing","head":{"x":5,"y":12}}
- ✅ 开始后真实运行 380ms：playing 且蛇头已移动（x>5） — {"phase":"playing","head":{"x":7,"y":12}}
- ✅ Space 暂停：phase=paused — {"phase":"paused","head":{"x":7,"y":12}}
- ✅ 暂停 overlay 可见（仅 paused 屏）；状态「已暂停」 — {"overlay":"paused","status":"已暂停"}
- ✅ 暂停时：继续按钮可见可命中、焦点在其上 — {"visible":true,"hit":true,"active":"继续游戏 ▶"}
- ✅ 暂停时顶栏：暂停按钮变为「继续游戏」并带 is-paused 类，重开按钮仍可见 — {"aria":"继续游戏","pausedClass":true,"restartVisible":true}
- ✅ 暂停 650ms 内：蛇身/分数/accumulator/animTime 完全不变（定时器不推进） — {"headBefore":{"x":7,"y":12},"headAfter":{"x":7,"y":12},"accumBefore":43.3999999998141,"accumAfter":43.3999999998141,"animBefore":470.09999999962747,"animAfter":470.09999999962747}
- ✅ 暂停期间 overlay 持续可见
- ✅ 再按 Space 继续：phase=playing、overlay 隐藏、焦点回棋盘 — {"phase":"playing","overlayHidden":true,"active":"canvasWrap"}
- ✅ 继续后恢复自动移动（360ms 后蛇头位置与暂停时不同） — {"before":{"x":7,"y":12},"after":{"x":10,"y":12}}
- ✅ 点击顶栏暂停按钮：phase=paused — {"phase":"paused","head":{"x":5,"y":12}}
- ✅ 按钮暂停后 overlay=paused、aria=继续游戏、is-paused 类、焦点到继续按钮 — {"overlay":"paused","aria":"继续游戏","active":"继续游戏 ▶"}
- ✅ 按钮暂停 520ms 内蛇身/accumulator 不变 — {"before":{"x":5,"y":12},"after":{"x":5,"y":12}}
- ✅ 再点顶栏按钮继续：phase=playing、overlay 隐藏、aria 回「暂停游戏」 — {"phase":"playing","overlayHidden":true,"aria":"暂停游戏"}
- ✅ 按钮继续后恢复自动移动 — {"before":{"x":5,"y":12},"after":{"x":8,"y":12}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>10 · R / 顶栏重开按钮：清零分数与长度、隐藏 overlay、恢复 playing，best 保留</b> — PASS (10/10)</summary>

- ✅ 准备：先通过 step 吃到 2 颗（score 2，蛇长 6） — {"score":2,"length":6}
- ✅ R 后仍在 playing — playing
- ✅ R 清零：score 0、蛇长 4、初始蛇身、direction right、queue 空、foodIndex 0（樱桃红） — {"score":0,"length":4,"snake":[{"x":12,"y":12},{"x":11,"y":12},{"x":10,"y":12},{"x":9,"y":12}],"food":"樱桃红"}
- ✅ R 后 overlay 隐藏、stage=playing、HUD score 000 / nextName 樱桃红 — {"overlayHidden":true,"scoreText":"000","nextName":"樱桃红"}
- ✅ R 后 best 保留（8），未被清零 — {"best":8,"bestBefore":8,"bestText":"008"}
- ✅ R 后 debugFrozen 仍为 true 时 220ms 内未漂移（新局从初始蛇启动） — {"head":{"x":12,"y":12},"phase":"playing"}
- ✅ 点击顶栏重开前已有得分且阶段 playing — {"phase":"playing","score":1}
- ✅ 顶栏重开：score 0、蛇长 4、蛇头回到 (12,12)、foodIndex 0、overlay 隐藏、playing — {"phase":"playing","score":0,"length":4,"head":{"x":12,"y":12},"overlayHidden":true}
- ✅ 顶栏重开后 HUD 同步：score 000 / 下一颗樱桃红 / best 仍为 8 — {"scoreText":"000","nextName":"樱桃红","best":8}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>11 · best 写入 localStorage 并在刷新后保留；新纪录 / 零分 / 平分文案合理，over 字段与 state 一致</b> — PASS (15/15)</summary>

- ✅ 清空 best 后刷新：ready、best=0、HUD 000、localStorage 为 null — {"phase":"ready","best":0,"bestText":"000","bestItem":null}
- ✅ 吃 2 颗后：score 2 / length 6 / eaten 2 / best 2 / bestAtStart 0 — {"score":2,"length":6,"eaten":2,"best":2,"bestAtStart":0}
- ✅ 吃苹果时 best 立即更新到 HUD 与 localStorage（002 / "2"） — {"bestText":"002","bestItem":"2","scoreText":"002"}
- ✅ 撞墙结束：phase=over、cause=wall — {"phase":"over","cause":"wall"}
- ✅ 新纪录标题/文案：overTitle=「新纪录！」+ is-record 类，文案含撞到边界与纪录提示 — {"title":"新纪录！","reason":"撞到边界了，不过这一局亮到发烫。","class":true}
- ✅ 新纪录 over 字段：finalScore 2 / finalBest 2 / 颗数 2 / 长度 6，与 state 一致 — {"finalScore":"2","finalBest":"2","finalEaten":"2","finalLength":"6"}
- ✅ 新纪录写入 localStorage："2"，best=2，overlay mode=over — {"bestItem":"2","overlay":"over"}
- ✅ 刷新后：ready、best 仍为 2、HUD 002、localStorage "2"、score 000 — {"phase":"ready","best":2,"bestText":"002","bestItem":"2","scoreText":"000"}
- ✅ 刷新后仍为 ready overlay、下一颗樱桃红 — {"overlay":"ready","nextName":"樱桃红"}
- ✅ 零分撞墙：标题「本局结束」非新纪录；finalScore 0 / finalBest 2 / 颗数 0 / 长度 4 — {"title":"本局结束","finalScore":"0","finalBest":"2","finalEaten":"0","finalLength":"4"}
- ✅ 零分撞墙文案含「一颗苹果还没吃到」；best 仍 2 — {"reason":"撞到边界了，一颗苹果还没吃到。再来一次吧。","best":2}
- ✅ 平分（score 2 = best 2）不算新纪录：标题「本局结束」、finalScore 2 / finalBest 2 — {"title":"本局结束","finalScore":"2","finalBest":"2","class":false}
- ✅ 平分文案不含「亮到发烫」的新纪录提示 — 撞到边界了，下一次记得早点转弯。
- ✅ 最后一次刷新：ready 且 best 仍为 2、HUD 002 — {"phase":"ready","best":2,"bestText":"002"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>12 · 音效按钮：aria-pressed 切换、音效文案、localStorage neon-snake-sound-v1 持久化</b> — PASS (10/10)</summary>

- ✅ 初始音效开启：state.muted=false、aria-pressed=true、音效 开、localStorage 无键 — {"muted":false,"pressed":"true","label":"音效 开","item":null}
- ✅ 点击后静音：state.muted=true、aria-pressed=false — {"muted":true,"pressed":"false"}
- ✅ 静音后：文案「音效 关」、aria-label=开启音效、is-muted 类、localStorage="1" — {"label":"音效 关","aria":"开启音效","item":"1"}
- ✅ 刷新后静音持久化：muted=true、aria-pressed=false、音效 关、localStorage="1"、best 仍 2 — {"muted":true,"pressed":"false","label":"音效 关","item":"1","best":"002"}
- ✅ 再次点击取消静音：muted=false、aria-pressed=true、音效 开、localStorage="0" — {"muted":false,"pressed":"true","label":"音效 开","item":"0"}
- ✅ 第三次点击又静音：aria-pressed=false、localStorage="1"、文案 音效 关 — {"muted":true,"pressed":"false","item":"1"}
- ✅ 再次刷新：静音保持、aria-pressed=false — {"muted":true,"pressed":"false","item":"1"}
- ✅ 最后恢复音效开启（localStorage="0"，便于后续/用户），aria-pressed=true — {"muted":false,"pressed":"true","item":"0"}
- ✅ 音效开关操作不影响音乐：musicMuted=false、musicPressed=true、musicItem 仍为 null — {"musicMuted":false,"musicPressed":"true","musicItem":null}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>17 · 音乐按钮：aria-pressed / aria-label / title / 图标切换 / neon-snake-music-v1 持久化 / 与音效独立</b> — PASS (14/14)</summary>

- ✅ 刷新后音乐默认开启：musicMuted=false、aria-pressed=true、localStorage 无键 — {"musicMuted":false,"pressed":"true","aria":"关闭背景音乐","title":"背景音乐：开（点击关闭）","item":null}
- ✅ 音乐按钮可见可命中；on 图标显示 / off 图标隐藏；音效键仍为 "0" 且 sound 开启 — {"visible":true,"hit":true,"iconOn":"block","iconOff":"none","soundItem":"0"}
- ✅ 点击音乐按钮关闭：musicMuted=true、aria-pressed=false — {"musicMuted":true,"pressed":"false"}
- ✅ 静音态：aria-label=开启背景音乐、title 背景音乐：关、is-muted 类、斜线图标显示 / on 图标隐藏、localStorage="1" — {"aria":"开启背景音乐","title":"背景音乐：关（点击开启）","classMuted":true,"iconOn":"none","iconOff":"block","item":"1"}
- ✅ 关音乐不影响音效状态：muted=false、soundPressed=true、soundItem="0"、soundLabel=音效 开 — {"muted":false,"soundPressed":"true","soundItem":"0"}
- ✅ ready 点音乐按钮属于首次手势：AudioContext 已创建（audioState≠none），但音乐保持关闭（musicActive=false） — {"musicActive":false,"audioState":"running"}
- ✅ 刷新后静音持久化：musicMuted=true、aria-pressed=false、musicItem="1"、斜线图标、musicActive=false、audioState=none — {"musicMuted":true,"pressed":"false","item":"1","audioState":"none"}
- ✅ 再次点击开启：musicMuted=false、localStorage="0"、aria-pressed=true、on 图标恢复、音效不受影响 — {"musicMuted":false,"pressed":"true","item":"0","muted":false}
- ✅ ready 下点开音乐即启动：musicActive=true、audioState=running — {"musicActive":true,"audioState":"running"}
- ✅ 点开音乐后 duck 状态为 1、musicDucked=false — {"musicDucked":false,"duck":1}
- ✅ 再次关闭：musicActive=false、musicMuted=true、storage="1"、斜线图标 — {"musicActive":false,"musicMuted":true,"item":"1"}
- ✅ 刷新后仍静音（再次持久化） — {"musicMuted":true,"pressed":"false"}
- ✅ 最后点开为后续测试恢复音乐：musicMuted=false、storage="0"、aria-pressed=true — {"musicMuted":false,"item":"0"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>18 · 背景音乐：无手势不建 AudioContext → 首次手势解锁 → analyser 有真实 RMS/peak → 暂停 duck 0.55 / 继续 1 / 结束 0.8 → 再来一局回 1</b> — PASS (14/14)</summary>

- ✅ 重载后 ready、无手势：audioState=none、musicActive=false、analyser 无数值 — {"phase":"ready","audioState":"none","musicActive":false,"lv":{"rms":0,"peak":0,"state":"none","musicActive":false,"musicMuted":false,"muted":false}}
- ✅ 静置 600ms 仍不自动创建 AudioContext（遵守自动播放策略） — {"audioState":"none","musicActive":false}
- ✅ Enter 后 playing 且 frozen（避免蛇跑动干扰音频观察） — {"phase":"playing","frozen":true}
- ✅ 首次真实键盘手势解锁音频并启动音乐：audioState=running、musicActive=true — {"audioState":"running","musicActive":true}
- ✅ 刚启动时：musicDucked=false、duck=1、muted=false、musicMuted=false — {"musicDucked":false,"duck":1,"muted":false}
- ✅ 音乐 analyser 有真实数据（约 1.5s 采样）：maxRms≥0.01、maxPeak≥0.03、avgRms≥0.005（--mute-audio 下 analyser 仍有效） — {"maxRms":0.0725,"maxPeak":0.1893,"avgRms":0.0416,"samples":34,"state":"running"}
- ✅ Space 暂停：paused、musicDucked=true、duck≈0.55 — {"phase":"paused","musicDucked":true,"duck":0.55}
- ✅ 暂停时音乐没有停止：musicActive=true、audioState=running、musicMuted=false — {"musicActive":true,"audioState":"running"}
- ✅ 暂停 300ms 后：duck 仍 ≈0.55、musicActive=true — {"duck":0.55,"musicActive":true}
- ✅ 暂停期间音乐仍可听见（duck 后 analyser maxRms > 0.005） — {"maxRms":0.046,"avgRms":0.039}
- ✅ Space 继续：playing、musicDucked=false、duck=1 — {"phase":"playing","musicDucked":false,"duck":1}
- ✅ 撞墙结束：over、musicDucked=true、duck≈0.8，音乐仍在播（musicActive=true） — {"phase":"over","musicDucked":true,"duck":0.8,"musicActive":true}
- ✅ 「再来一局」后 duck 恢复 1：playing、musicDucked=false、duck=1、musicActive=true — {"phase":"playing","musicDucked":false,"duck":1,"musicActive":true}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>19 · 吃苹果音效：music 静音下 previewEat 令 analyser 峰值上升并在 ~250ms 回落；7 个音色都发声；sound/music 开关独立</b> — PASS (19/19)</summary>

- ✅ 重载后：ready、muted=false、musicMuted=false、audioState=none — {"phase":"ready","muted":false,"musicMuted":false,"audioState":"none"}
- ✅ 点击音乐按钮关闭音乐：musicMuted=true、musicActive=false、音效仍开启 — {"musicMuted":true,"musicActive":false,"muted":false}
- ✅ 音乐已关、未触发音效：analyser 基线接近 0（peak<0.005、rms<0.001，state≠none） — {"rms":0,"peak":0,"state":"running"}
- ✅ previewEat(0) 触发 analyser 峰值上升：peak ≥ 0.03 且 rmsMax ≥ 0.005 — {"peak":0.1117,"rmsMax":0.0376,"basePeak":0}
- ✅ 峰值出现在 ~200ms 内（实测 36ms），明显高于基线 — {"peakAt":36,"peak":0.1117,"basePeak":0}
- ✅ ~250ms 后回落：at250.peak < 0.03、at250.rms < 0.01 — {"t":250,"rms":0.0001636462698263682,"peak":0.0005446652066893876}
- ✅ ~440ms 尾部：peak < 0.01（短促 Q 弹，不拖尾） — {"t":447,"rms":0,"peak":0}
- ✅ 7 个苹果色索引调用 previewEat 均产生输出：每个 peak ≥ 0.03 — [{"i":0,"basePeak":0,"peak":0.1117,"afterPeak":0},{"i":1,"basePeak":0,"peak":0.1047,"afterPeak":0},{"i":2,"basePeak":0,"peak":0.1097,"afterPeak":0},{"i":3,"basePeak":0,"peak":0.1125,"afterPeak":0},{"i":4,"basePeak":0,"peak":0.101,"afterPeak":0},{"i":5,"basePeak":0,"peak":0.1087,"afterPeak":0},{"i":6,"basePeak":0,"peak…
- ✅ 7 个音色每响后 ~320ms 尾部均回落（afterPeak < 0.02） — [{"i":0,"basePeak":0,"peak":0.1117,"afterPeak":0},{"i":1,"basePeak":0,"peak":0.1047,"afterPeak":0},{"i":2,"basePeak":0,"peak":0.1097,"afterPeak":0},{"i":3,"basePeak":0,"peak":0.1125,"afterPeak":0},{"i":4,"basePeak":0,"peak":0.101,"afterPeak":0},{"i":5,"basePeak":0,"peak":0.1087,"afterPeak":0},{"i":6,"basePeak":0,"peak…
- ✅ 点击音效按钮静音：muted=true、soundItem="1"，音乐仍静音 — {"muted":true,"musicMuted":true,"item":"1"}
- ✅ sound 静音且 music 静音：previewEat 无输出（peak < 0.005） — {"basePeak":0,"peak":0}
- ✅ sound 静音时打开音乐：musicActive=true、musicMuted=false、muted 仍 true — {"musicActive":true,"musicMuted":false,"muted":true}
- ✅ 音效静音 + 音乐开启：analyser 仍测到音乐（maxRms ≥ 0.01）→ 音效开关不影响音乐 — {"maxRms":0.0522,"musicActive":true,"muted":true}
- ✅ 恢复音效开启：muted=false、soundItem="0"、musicMuted=false、musicActive=true — {"muted":false,"musicMuted":false,"musicActive":true}
- ✅ sound 开启时关闭音乐：musicMuted=true、musicActive=false、muted=false — {"musicMuted":true,"musicActive":false,"muted":false}
- ✅ 音乐关闭 1.5s 后淡出：analyser maxRms < 0.003（musicActive=false、sound 仍开） — {"maxRms":0,"musicActive":false,"muted":false}
- ✅ 音乐关闭但音效开启：previewEat 仍产生峰值（peak ≥ 0.03）→ 音乐开关不影响音效 — {"peak":0.1117}
- ✅ 最后恢复音乐开启（供后续测试）：musicMuted=false、musicActive=true、musicItem="0" — {"musicMuted":false,"musicActive":true}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>24 · 微信适配：meta / CSS 特性 / WeixinJSBridgeReady 解锁；无手势仍不建 AudioContext</b> — PASS (10/10)</summary>

- ✅ meta viewport-fit=cover + format-detection telephone=no — {"viewport":"width=device-width, initial-scale=1, viewport-fit=cover","format":"telephone=no, email=no, address=no","apple":"yes","mobile":"yes","ogTitle":"霓虹贪吃蛇 · NEON SNAKE","ogDesc":"耳边是治愈夜曲，一条荧光蛇在黑夜里追逐会发光的变色苹果。"}
- ✅ apple-mobile-web-app-capable=yes / mobile-web-app-capable=yes — {"apple":"yes","mobile":"yes"}
- ✅ og:title / og:description 存在且非空 — {"ogTitle":"霓虹贪吃蛇 · NEON SNAKE","ogDesc":"耳边是治愈夜曲，一条荧光蛇在黑夜里追逐会发光的变色苹果。"}
- ✅ CSS 含 100dvh / env(safe-area-inset-*) / text-size-adjust / overscroll-behavior / -webkit-touch-callout / touch-action none+manipulation — {"dvh":true,"safe":true,"textSize":true,"overscroll":true,"callout":true,"touchNone":true,"touchManip":true}
- ✅ 计算样式：html overscroll-behavior-y=none、body touch-action=manipulation、棋盘 touch-action=none — {"htmlOverscroll":"none","bodyTouch":"manipulation","canvasTouch":"none"}
- ✅ 重载后静置：audioState=none（无手势不建 AudioContext） — {"audioState":"none"}
- ✅ WeixinJSBridgeReady 被监听：派发事件后 AudioContext 被创建（audioState ≠ none） — running
- ✅ WeixinJSBridgeReady 解锁不自动启动音乐：musicActive 仍 false、musicMuted 仍 false — {"musicActive":false,"musicMuted":false}
- ✅ JS 源码含 WeixinJSBridgeReady / 捕获手势解锁 / touchmove 防滚动 / PointerEvent 缺失时 Touch 兜底分支 — {"weixin":true,"gestures":true,"touchmove":true,"pointerFallback":true,"touchFallback":true}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>16 · 快速连按 24 次 R / 40 次方向键不崩溃；暂停中连按 R 可恢复 playing</b> — PASS (13/13)</summary>

- ✅ 连按 24 次 R 后：仍在 playing、score 0、蛇长 4、overlay 隐藏 — {"phase":"playing","score":0,"length":4,"overlayHidden":true}
- ✅ 连按 R 后队列与方向干净：queue 空、direction right、蛇在初始位 — {"direction":"right","queue":[],"head":{"x":12,"y":12}}
- ✅ 连按 R 后 debug API 仍可用（getState 正常返回） — {"animTime":77.40000000000009}
- ✅ 40 次快速方向键后仍 playing、queue 长度 ≤ 3 且全为合法方向 — {"phase":"playing","queue":["up","left","down"],"direction":"right"}
- ✅ 队列相邻项不构成同向/反向（方向状态合法） — {"direction":"right","queue":["up","left","down"]}
- ✅ 快速方向键后逐步推进不抛异常：每个蛇身格都在 0..23 且不重复 — {"phase":"playing","head":{"x":11,"y":17},"len":4}
- ✅ 步进后阶段合法（playing 或 over），若 over 则 cause 合法 — {"phase":"playing","cause":""}
- ✅ 取消冻结再运行 360ms：仍可正常进入 playing/over，无卡死 — {"phase":"playing","cause":""}
- ✅ 页面仍可响应脚本求值（主线程未卡死）
- ✅ 暂停中连按 R 的前置：phase=paused — paused
- ✅ 暂停中连按 12 次 R：回到 playing、score 0、蛇长 4、overlay 隐藏 — {"phase":"playing","score":0,"length":4,"overlayHidden":true}
- ✅ 连按后无异常、debug 可用，页面响应正常 — []
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>15 · prefers-reduced-motion: reduce：CSS 动画降级、不报错、可开始/吃苹果/结束</b> — PASS (9/9)</summary>

- ✅ matchMedia(reduce)=true 且 state.reducedMotion=true — {"mq":true,"reducedMotion":true}
- ✅ CSS 动画降级：ambient-glow 与 apple-orb 的 animation-name 为 none — {"ambient":"none","orb":"none"}
- ✅ reduce 下初始 ready 正常显示 — {"phase":"ready"}
- ✅ reduce 下可开始并吃苹果：score 1 / length 5 / 下一颗琥珀橙 / HUD 同步 — {"score":1,"length":5,"next":"琥珀橙"}
- ✅ reduce 下 Canvas 仍正常绘制（荧光绿像素达标） — {"greenish":1934,"bright":4070,"total":360000}
- ✅ reduce 下撞墙结束不报错：phase=over、over overlay 可见、cause=wall — {"phase":"over","cause":"wall","overlay":"over"}
- ✅ reduce 下结束文案正常：标题/原因非空，finalScore 1 / finalEaten 1 / finalLength 5 / finalBest=state.best(2) — {"title":"本局结束","reason":"撞到边界了，下一次记得早点转弯。","finalScore":"1","finalBest":"2","finalEaten":"1","finalLength":"5"}
- ✅ 恢复 no-preference 并重载后 reducedMotion=false — {"reducedMotion":false,"phase":"ready"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>13e · ≤760px 窄桌面（mobile:false，无触屏模拟）也显示 d-pad 且无横向溢出</b> — PASS (7/7)</summary>

- ✅ viewport=390×844（mobile:false、无 touch 模拟）且 760px 媒体查询生效 — {"inner":[390,844],"media":{"coarse":false,"hoverNone":false,"wide":true}}
- ✅ 细指针环境（coarse=false、hover:none=false），命中 ≤760px 的分支 — {"coarse":false,"hoverNone":false,"wide":true}
- ✅ ≤760px 下 touchControls 仍 display:flex，四键 46×44 可见可命中 — {"touchDisplay":"flex","pads":["up:46×44:true","left:46×44:true","down:46×44:true","right:46×44:true"]}
- ✅ 窄桌面无横向溢出、无越界元素、scrollWidth ≤ 390 — {"scrollWidth":390,"overflow":0}
- ✅ 窄桌面 ready overlay、开始按钮仍可见可命中 — {"overlay":"ready","startBtn":true}
- ✅ 恢复 1440×900 后 viewport 正常、touch-controls 重新隐藏 — {"inner":[1440,900],"touch":"none"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>21 · playing 时 4 个顶栏按钮在 320/360/390/401/760 均可命中不溢出；≤400 音效仅图标但 #soundLabel 文本保留</b> — PASS (37/37)</summary>

- ✅ 320px：Enter 后 playing（frozen） — playing
- ✅ 320px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint） — {"pause":[true,true],"restart":[true,true],"music":[true,true],"sound":[true,true]}
- ✅ 320px：无横向溢出（scrollWidth ≤ 320）且无可见元素越界 — {"scrollWidth":320,"overflow":[]}
- ✅ 320px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ 320） — {"pause":{"left":159,"top":16,"right":191,"bottom":48,"width":32,"height":32},"restart":{"left":197,"top":16,"right":229,"bottom":48,"width":32,"height":32},"music":{"left":235,"top":16,"right":267,"bottom":48,"width":32,"height":32},"sound":{"left":273,"top":16,"right":308,"bottom":48,"width":35,"height":32}}
- ✅ 320px：音效 label 隐藏（≤400），但 #soundLabel 文本仍在 DOM（音效 开） — {"display":"none","text":"音效 开"}
- ✅ 320px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4 — {"pressed":"true","musicAria":"关闭背景音乐","soundAria":"关闭音效","count":4}
- ✅ 320px：d-pad 仍显示（display:flex）且四键尺寸 > 0 — {"touchDisplay":"flex","pads":["up:46×44","left:46×44","down:46×44","right:46×44"]}
- ✅ 360px：Enter 后 playing（frozen） — playing
- ✅ 360px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint） — {"pause":[true,true],"restart":[true,true],"music":[true,true],"sound":[true,true]}
- ✅ 360px：无横向溢出（scrollWidth ≤ 360）且无可见元素越界 — {"scrollWidth":360,"overflow":[]}
- ✅ 360px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ 360） — {"pause":{"left":199,"top":16,"right":231,"bottom":48,"width":32,"height":32},"restart":{"left":237,"top":16,"right":269,"bottom":48,"width":32,"height":32},"music":{"left":275,"top":16,"right":307,"bottom":48,"width":32,"height":32},"sound":{"left":313,"top":16,"right":348,"bottom":48,"width":35,"height":32}}
- ✅ 360px：音效 label 隐藏（≤400），但 #soundLabel 文本仍在 DOM（音效 开） — {"display":"none","text":"音效 开"}
- ✅ 360px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4 — {"pressed":"true","musicAria":"关闭背景音乐","soundAria":"关闭音效","count":4}
- ✅ 360px：d-pad 仍显示（display:flex）且四键尺寸 > 0 — {"touchDisplay":"flex","pads":["up:46×44","left:46×44","down:46×44","right:46×44"]}
- ✅ 390px：Enter 后 playing（frozen） — playing
- ✅ 390px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint） — {"pause":[true,true],"restart":[true,true],"music":[true,true],"sound":[true,true]}
- ✅ 390px：无横向溢出（scrollWidth ≤ 390）且无可见元素越界 — {"scrollWidth":390,"overflow":[]}
- ✅ 390px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ 390） — {"pause":{"left":225,"top":16,"right":257,"bottom":48,"width":32,"height":32},"restart":{"left":263,"top":16,"right":295,"bottom":48,"width":32,"height":32},"music":{"left":301,"top":16,"right":333,"bottom":48,"width":32,"height":32},"sound":{"left":339,"top":16,"right":374,"bottom":48,"width":35,"height":32}}
- ✅ 390px：音效 label 隐藏（≤400），但 #soundLabel 文本仍在 DOM（音效 开） — {"display":"none","text":"音效 开"}
- ✅ 390px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4 — {"pressed":"true","musicAria":"关闭背景音乐","soundAria":"关闭音效","count":4}
- ✅ 390px：d-pad 仍显示（display:flex）且四键尺寸 > 0 — {"touchDisplay":"flex","pads":["up:46×44","left:46×44","down:46×44","right:46×44"]}
- ✅ 401px：Enter 后 playing（frozen） — playing
- ✅ 401px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint） — {"pause":[true,true],"restart":[true,true],"music":[true,true],"sound":[true,true]}
- ✅ 401px：无横向溢出（scrollWidth ≤ 401）且无可见元素越界 — {"scrollWidth":401,"overflow":[]}
- ✅ 401px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ 401） — {"pause":{"left":188.1,"top":16,"right":220.1,"bottom":48,"width":32,"height":32},"restart":{"left":226.1,"top":16,"right":258.1,"bottom":48,"width":32,"height":32},"music":{"left":264.1,"top":16,"right":296.1,"bottom":48,"width":32,"height":32},"sound":{"left":302.1,"top":16,"right":385,"bottom":48,"width":82.9,"heig…
- ✅ 401px：音效 label 显示（>400），但 #soundLabel 文本仍在 DOM（音效 开） — {"display":"block","text":"音效 开"}
- ✅ 401px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4 — {"pressed":"true","musicAria":"关闭背景音乐","soundAria":"关闭音效","count":4}
- ✅ 401px：d-pad 仍显示（display:flex）且四键尺寸 > 0 — {"touchDisplay":"flex","pads":["up:46×44","left:46×44","down:46×44","right:46×44"]}
- ✅ 760px：Enter 后 playing（frozen） — playing
- ✅ 760px：4 个顶栏按钮（暂停/重开/音乐/音效）均可见且可命中（elementFromPoint） — {"pause":[true,true],"restart":[true,true],"music":[true,true],"sound":[true,true]}
- ✅ 760px：无横向溢出（scrollWidth ≤ 760）且无可见元素越界 — {"scrollWidth":760,"overflow":[]}
- ✅ 760px：4 个按钮矩形都在视口内（left ≥ 0、right ≤ 760） — {"pause":{"left":463.1,"top":16,"right":495.1,"bottom":48,"width":32,"height":32},"restart":{"left":501.1,"top":16,"right":533.1,"bottom":48,"width":32,"height":32},"music":{"left":539.1,"top":16,"right":571.1,"bottom":48,"width":32,"height":32},"sound":{"left":577.1,"top":16,"right":660,"bottom":48,"width":82.9,"heig…
- ✅ 760px：音效 label 显示（>400），但 #soundLabel 文本仍在 DOM（音效 开） — {"display":"block","text":"音效 开"}
- ✅ 760px：音乐按钮 aria-pressed=true / aria-label=关闭背景音乐 / title；音效 aria-label=关闭音效；按钮数 4 — {"pressed":"true","musicAria":"关闭背景音乐","soundAria":"关闭音效","count":4}
- ✅ 760px：d-pad 仍显示（display:flex）且四键尺寸 > 0 — {"touchDisplay":"flex","pads":["up:46×44","left:46×44","down:46×44","right:46×44"]}
- ✅ 恢复 1440×900：viewport 正常、touch-controls 隐藏、4 按钮仍可命中 — {"inner":[1440,900],"touch":"none"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X3 · 不带 debug 参数打开：window.__snakeDebug 不暴露，但 Enter 开始 / Space 暂停继续 仍正常</b> — PASS (9/9)</summary>

- ✅ 无 debug 参数：window.__snakeDebug === undefined — undefined
- ✅ 页面正常到达 ready：overlay ready、score 000、下一颗樱桃红 — {"url":"http://127.0.0.1:53690/index.html","debugType":"undefined","phase":"ready","overlayMode":"ready","score":"000","next":"樱桃红","resources":0}
- ✅ 无 debug 下 Enter 开始：stage playing、overlay 隐藏、status 游戏中 — {"phase":"playing","overlayHidden":true,"status":"游戏中"}
- ✅ 无 debug 下开始 380ms 后 Canvas 有荧光绿像素（蛇已绘） — {"greenish":2008,"total":360000}
- ✅ 无 debug 下 Space 暂停：stage paused、paused overlay 可见 — {"phase":"paused","overlay":"paused"}
- ✅ 无 debug 下 Space 继续：stage playing、overlay 隐藏 — {"phase":"playing","overlayHidden":true}
- ✅ 继续 300ms 后仍 playing，且始终没有 __snakeDebug — {"phase":"playing","debugType":"undefined"}
- ✅ 无 debug 页面资源条目 0、无外部请求 — {"resources":0}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X4 · file:/// 直接打开（无参数，模拟双击）：ready → Enter 开始 → 真实计时器自动跑到撞墙，证明可运行</b> — PASS (8/8)</summary>

- ✅ file:// 协议、ready 状态、无 debug 桥 — {"protocol":"file:","href":"file:///C:/Users/<用户名>/Downloads/%E8%B4%AA%E5%90%83%E8%9B%87/index.html","debugType":"undefined","ready":"complete","overlayMode":"ready","score":"000","next":"樱桃红","resources":0}
- ✅ file:// ready 画面：score 000、下一颗樱桃红、资源请求 0 — {"protocol":"file:","href":"file:///C:/Users/<用户名>/Downloads/%E8%B4%AA%E5%90%83%E8%9B%87/index.html","debugType":"undefined","ready":"complete","overlayMode":"ready","score":"000","next":"樱桃红","resources":0}
- ✅ file:// 下 Enter 开始：stage playing、overlay 隐藏、status 游戏中 — {"phase":"playing","overlayHidden":true,"status":"游戏中"}
- ✅ file:// 下 Canvas 已绘制（荧光绿像素达标） — {"greenish":1996,"total":360000}
- ✅ 不操作继续跑，几秒内真实撞墙结束：stage over、over overlay 可见、原因含「撞到边界」 — {"elapsedMs":758,"title":"本局结束","reason":"撞到边界了，一颗苹果还没吃到。再来一次吧。"}
- ✅ file:// 下 over 数值自洽：Number(finalScore) 为整数、finalLength = 4 + 分数、finalBest 为数字 — {"finalScore":"0","finalLength":"4","finalBest":"0"}
- ✅ file:// 页面始终无 debug 桥
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X5 · file://?debug=1：状态可读、吃苹果换色、best 写入 file:// localStorage 并在刷新后保留</b> — PASS (6/6)</summary>

- ✅ file://?debug=1：debug 桥可用、ready；清空后 best 基线 0 — {"phase":"ready","best":0,"bestText":"000","bestItem":null}
- ✅ file:// 下吃苹果：score 1 / length 5 / 下一颗琥珀橙 / HUD 同步 — {"score":1,"length":5,"next":"琥珀橙"}
- ✅ file:// localStorage 写入 neon-snake-best-v1="1"、HUD 001 — {"bestItem":"1","best":1,"bestText":"001"}
- ✅ file:// 刷新后 best 仍为 1、HUD 001、localStorage="1"、score 000 — {"phase":"ready","best":1,"bestText":"001","bestItem":"1","scoreText":"000"}
- ✅ file:// 刷新后 reducedMotion=false、ready overlay 正常 — {"reducedMotion":false,"overlay":"ready"}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X6 · 开始按钮 / 点击棋盘 / 暂停层继续·重开 / P、Esc / ready 下 Space 开始</b> — PASS (9/9)</summary>

- ✅ 鼠标点击「开始游戏」按钮：playing、overlay 隐藏、焦点棋盘 — {"phase":"playing","overlayHidden":true,"active":"canvasWrap"}
- ✅ ready 时鼠标点击棋盘（非面板区域）开始：playing、overlay 隐藏 — {"phase":"playing","overlayHidden":true}
- ✅ P 键暂停：paused + paused overlay 可见 — {"phase":"paused","overlay":"paused"}
- ✅ 点击暂停层「继续游戏」按钮：playing、overlay 隐藏 — {"phase":"playing","overlayHidden":true}
- ✅ P 暂停 → Esc 继续：playing — playing
- ✅ 暂停中按 R：重开 playing、score 0、overlay 隐藏 — {"phase":"playing","score":0,"overlayHidden":true}
- ✅ 暂停层「重新开始」链接：playing、score 0、overlay 隐藏 — {"phase":"playing","score":0,"overlayHidden":true}
- ✅ ready 下按 Space 也可直接开始：playing — playing
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>22 · serve.mjs：随机端口启动；GET / 与 /index.html 200；/qa/report.md 200；HEAD；405；路径穿越/点文件拒绝</b> — PASS (14/14)</summary>

- ✅ serve.mjs 启动并在端口 53733 响应 — {"out":"\n  霓虹贪吃蛇 · 本地预览已启动\n  本机：  http://localhost:53733/\n  局域网（同一 Wi-Fi 的手机 / 微信可试）：\n          http://192.168.246.130:53733/\n  注：微信正式打开请使用 HTTPS 静态托管，见 微信打开说明.md。\n  按 Ctrl+C 停止。\n\n","err":""}
- ✅ stdout 打印「本地预览已启动」与 http://localhost:<port>/ — ["  霓虹贪吃蛇 · 本地预览已启动","  本机：  http://localhost:53733/","  局域网（同一 Wi-Fi 的手机 / 微信可试）：","          http://192.168.246.130:53733/","  注：微信正式打开请使用 HTTPS 静态托管，见 微信打开说明.md。","  按 Ctrl+C 停止。"]
- ✅ GET / → 200 text/html; charset=utf-8，返回完整 index.html（UTF-8 字节数与 Content-Length 均 = index 大小） — {"status":200,"type":"text/html; charset=utf-8","utf8Bytes":121859,"contentLength":"121859","indexBytes":121859}
- ✅ GET /index.html → 200，含 nosniff / no-referrer 安全头、Cache-Control no-store — {"status":200,"xcto":"nosniff","referrer":"no-referrer","cache":"no-store"}
- ✅ GET /qa/report.md → 200 text/markdown，含报告标题 — {"status":200,"type":"text/markdown; charset=utf-8","bytes":82749}
- ✅ GET /微信打开说明.md（URL 编码）→ 200 text/markdown，中文路径可访问 — {"status":200,"type":"text/markdown; charset=utf-8","bytes":4633}
- ✅ GET /screenshots/desktop.png → 200 image/png，PNG 魔数正确 — {"status":200,"type":"image/png","bytes":342021}
- ✅ HEAD /index.html → 200、空 body、Content-Length = index 字节数 — {"status":200,"bodyBytes":0,"contentLength":"121859"}
- ✅ POST /index.html → 405 Method Not Allowed + Allow: GET, HEAD — {"status":405,"allow":"GET, HEAD"}
- ✅ 未知路径 → 404 — 404
- ✅ 目录 /qa/ 不列目录 → 404 — 404
- ✅ 点文件（.qa-secret-probe.txt）被拒绝：404 且不含内容 — {"status":404,"leaked":false}
- ✅ 路径穿越攻击均被拒绝（403/404，无越界内容泄露） — [{"path":"/..%2f..%2fWindows/win.ini","status":403,"leaked":false},{"path":"/..%5c..%5cWindows%5cwin.ini","status":403,"leaked":false},{"path":"/..%2f..%2f..%2fWindows/win.ini","status":403,"leaked":false},{"path":"/%2e%2e/%2e%2e/Windows/win.ini","status":404,"leaked":false},{"path":"/..%2f..%2fpackage.json","status":…
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>23 · 文档：README 相对链接全部可达；微信打开说明含关键步骤/键名/限制；无占位符</b> — PASS (7/7)</summary>

- ✅ README 相对链接/图片引用全部存在（共 14 个） — []
- ✅ README 无 {{...}} 占位符，包含 node qa/verify.mjs 与 node serve.mjs — {"placeholders":[]}
- ✅ README 提及背景音乐 neon-snake-music-v1 / 微信 / 微信打开说明.md
- ✅ 微信打开说明.md 覆盖 HTTPS、serve.mjs、两个 localStorage 键、WeixinJSBridgeReady、viewport-fit、音频解锁、真机说明 — {"https":true,"serve":true,"keys":true,"bridge":true,"viewport":true,"audio":true,"realDevice":true}
- ✅ 微信打开说明.md 无未替换占位符 — []
- ✅ 微信打开说明.md 相对链接可达 — []
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>13a · 移动端 ready：390×844 无横向溢出、d-pad/开始按钮可见、Canvas 已绘</b> — PASS (15/15)</summary>

- ✅ 移动端会话 User-Agent 为 MicroMessenger（微信内置浏览器模拟） — Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322c) NetType/WIFI Language/zh_CN
- ✅ 移动端 ready 无手势：audioState=none、musicActive=false（不自动播放） — {"audioState":"none","musicActive":false}
- ✅ viewport 390×844、DPR=1、单列布局 — {"inner":[390,844],"dpr":1,"gridCols":["358px"]}
- ✅ 无横向溢出：scrollWidth ≤ 390、bodyScrollWidth ≤ 390、无可见元素越界 — {"scrollWidth":390,"bodyScrollWidth":390,"overflow":[]}
- ✅ 390×844 下页面完整落在视口内（scrollHeight ≤ 844） — {"scrollHeight":844,"vh":844}
- ✅ 触屏模拟生效：pointer:coarse / hover:none / maxTouchPoints=5 — {"pad":"none","canvas":"none","coarse":true,"hoverNone":true,"touchPoints":5}
- ✅ ready overlay 可见、开始按钮可见可命中且在视口内 — {"overlay":"ready","startBtn":{"left":71,"top":502.8,"right":319,"bottom":546.8,"width":247.9,"height":44}}
- ✅ ready 下顶栏暂停/重开按钮隐藏 — {"pauseHidden":true,"restartHidden":true}
- ✅ d-pad 显示（display:flex），在视口内；四键 46×44 且均可命中 — {"touchDisplay":"flex","dpad":{"left":79.8,"top":629.6,"right":225.8,"bottom":721.6,"width":146,"height":92},"pads":[{"dir":"up","left":129.8,"top":629.6,"right":175.8,"bottom":673.6,"w":46,"h":44,"hit":true},{"dir":"left","left":79.8,"top":677.6,"right":125.8,"bottom":721.6,"w":46,"h":44,"hit":true},{"dir":"down","le…
- ✅ 触控元素 touch-action: none（d-pad 与棋盘） — {"pad":"none","canvas":"none","coarse":true,"hoverNone":true,"touchPoints":5}
- ✅ 操作说明/页脚在手机上隐藏（≤760 紧凑布局） — {"guide":"none","footer":"none"}
- ✅ 移动端 ready：score 000 / 下一颗樱桃红 / 蛇长 4 / 苹果在上半区 — {"score":"000","next":"樱桃红","len":4,"food":[18,9]}
- ✅ Canvas 已绘：方形、CSS 342px 左右、荧光绿像素达标 — {"pixel":[342,342],"css":[342,342],"greenish":631,"total":116964}
- ✅ 移动端 ready 不自动移动（450ms 后蛇/分数不变） — {"head":{"x":12,"y":12},"score":0}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>13b · 触屏点「开始游戏」→ playing；顶栏暂停/重开与 d-pad 可见；四个方向按钮触控转向生效（含 .is-pressed）</b> — PASS (18/18)</summary>

- ✅ 触摸「开始游戏」：phase=playing（tap 返回后立即冻结，未撞墙） — {"phase":"playing","head":{"x":12,"y":12}}
- ✅ 触屏开始后状态合法：playing、未撞墙、蛇头仍在棋盘内（tap 与 freeze 之间是否已走步取决于 CDP 延迟） — {"preHead":{"x":12,"y":12},"headAtTapReturn":{"x":12,"y":12}}
- ✅ overlay 隐藏；顶栏暂停/重开出现且可命中；暂停 aria=暂停游戏 — {"overlayHidden":true,"pause":[true,true],"restart":[true,true]}
- ✅ playing 下音乐/音效按钮也可见可命中（顶栏 4 按钮） — {"music":[true,true],"sound":[true,true],"count":4}
- ✅ playing 下仍无横向溢出；顶栏 4 按钮在视口内（left ≥ 0、right ≤ 390） — {"scrollWidth":390,"overflow":0,"pause":{"left":225,"top":16,"right":257,"bottom":48,"width":32,"height":32},"restart":{"left":263,"top":16,"right":295,"bottom":48,"width":32,"height":32},"music":{"left":301,"top":16,"right":333,"bottom":48,"width":32,"height":32},"sound":{"left":339,"top":16,"right":374,"bottom":48,"…
- ✅ playing 下 d-pad 仍显示且四键可命中 — {"touchDisplay":"flex","hits":[true,true,true,true]}
- ✅ 触屏开始后放行真实循环 320ms：蛇头自动前进（x>12）且仍 playing — {"headBefore":{"x":12,"y":12},"headAfter":{"x":14,"y":12},"phase":"playing"}
- ✅ touchStart 按下 pad-up：按钮出现 .is-pressed 视觉反馈 — true
- ✅ 松开后 d-pad ↑ 入队：queue=[up]，direction 仍 right — {"queue":["up"],"direction":"right"}
- ✅ pad-up 生效：direction=up，蛇头 (12,12)→(12,11) — {"direction":"up","head":{"x":12,"y":11}}
- ✅ 触摸 .pad-right：queue=[right]，direction 仍 up — {"direction":"up","queue":["right"]}
- ✅ 触摸 .pad-right 生效：direction=right，蛇头→{"x":13,"y":11} — {"direction":"right","head":{"x":13,"y":11},"phase":"playing"}
- ✅ 触摸 .pad-down：queue=[down]，direction 仍 right — {"direction":"right","queue":["down"]}
- ✅ 触摸 .pad-down 生效：direction=down，蛇头→{"x":13,"y":12} — {"direction":"down","head":{"x":13,"y":12},"phase":"playing"}
- ✅ 触摸 .pad-left：queue=[left]，direction 仍 down — {"direction":"down","queue":["left"]}
- ✅ 触摸 .pad-left 生效：direction=left，蛇头→{"x":12,"y":12} — {"direction":"left","head":{"x":12,"y":12},"phase":"playing"}
- ✅ 触控转向后仍无横向溢出、四键均在视口内 — {"scrollWidth":390,"overflow":0}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>13c · 棋盘滑动转向：向下 / 向左生效，反向滑动被拒绝；滑动不滚动页面</b> — PASS (8/8)</summary>

- ✅ 在棋盘上向下滑动 90px：queue=[down]，direction 仍 right — {"queue":["down"],"direction":"right"}
- ✅ 滑动转向生效：direction=down，蛇头 (12,12)→(12,13) — {"direction":"down","head":{"x":12,"y":13}}
- ✅ 再向左滑动 90px：queue=[left]，direction 仍 down — {"queue":["left"],"direction":"down"}
- ✅ 生效：direction=left，蛇头 (12,13)→(11,13) — {"direction":"left","head":{"x":11,"y":13}}
- ✅ 朝左时向右滑动（反向）被拒绝：queue 空、direction 仍 left — {"queue":[],"direction":"left"}
- ✅ 拒绝后继续朝左：(11,13)→(10,13)，未死亡 — {"phase":"playing","direction":"left","head":{"x":10,"y":13}}
- ✅ 滑动过程中页面不滚动（scrollX/scrollY 不变） — {"before":{"x":0,"y":0},"after":{"x":0,"y":0}}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>13d · 滑动开始 / 触屏顶栏暂停继续 / 触屏结束层与「再来一局」</b> — PASS (14/14)</summary>

- ✅ 刷新后 ready、d-pad 仍可见 — {"phase":"ready"}
- ✅ ready 下在棋盘向左滑动：开始游戏 — {"phase":"playing"}
- ✅ 滑动开始：direction=left、蛇头 (9,12)、蛇长 4、overlay 隐藏 — {"direction":"left","head":{"x":9,"y":12},"overlayHidden":true}
- ✅ 滑动开始后的首步向左：(9,12)→(8,12) — {"direction":"left","head":{"x":8,"y":12}}
- ✅ 触屏点顶栏重开：playing、score 0、蛇长 4、回到初始位 — {"phase":"playing","score":0,"head":{"x":12,"y":12}}
- ✅ 触屏点顶栏暂停：phase=paused — paused
- ✅ 暂停 overlay 可见、继续按钮可见可命中、aria=继续游戏 — {"overlay":"paused","resume":[true,true],"aria":"继续游戏"}
- ✅ 触屏暂停 400ms 后蛇身/accumulator 不变（冻结） — {"before":{"x":12,"y":12},"after":{"x":12,"y":12}}
- ✅ 触屏再点顶栏继续：playing、overlay 隐藏 — {"phase":"playing","overlayHidden":true}
- ✅ 移动端撞墙 over：overlay 可见、仅 over 屏；finalScore 0 / 颗数 0 / 长度 4 / finalBest=state.best — {"phase":"over","overlay":"over","finalScore":"0","finalBest":"0","finalLength":"4"}
- ✅ 移动端 over 层无横向溢出，「再来一局」在 390×844 视口内可命中 — {"scrollWidth":390,"overflow":0,"overBtn":{"top":476.02020263671875,"bottom":519.9427490234375,"left":55.92873001098633,"right":331.4431037902832}}
- ✅ 触屏点「再来一局」：playing、score 0、蛇长 4、overlay 隐藏 — {"phase":"playing","score":0,"length":4,"overlayHidden":true}
- ✅ 结束→重开后仍无横向溢出、无越界元素 — {"scrollWidth":390,"overflow":0}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>20 · 微信 UA 下：加载 ready、触屏开始解锁音频并启动音乐（analyser 有数据）、d-pad/滑动转向、♪ 触摸开关</b> — PASS (17/17)</summary>

- ✅ User-Agent 含 MicroMessenger（微信内置浏览器模拟） — Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322c) NetType/WIFI Language/zh_CN
- ✅ 刷新后 ready、audioState=none、musicActive=false（无手势不建 AudioContext） — {"phase":"ready","audioState":"none","musicActive":false}
- ✅ 微信 UA 下 viewport-fit=cover / format-detection / og:title 生效 — {"viewport":"width=device-width, initial-scale=1, viewport-fit=cover","format":"telephone=no, email=no, address=no","og":"霓虹贪吃蛇 · NEON SNAKE"}
- ✅ 微信 UA 下 ready：d-pad 可见、开始按钮可命中、无横向溢出 — {"touch":"flex","startHit":true,"scrollWidth":390}
- ✅ 微信 UA 下触摸「开始游戏」：phase=playing — {"phase":"playing","head":{"x":12,"y":12}}
- ✅ 微信 UA 触摸手势解锁音频：audioState=running、musicActive=true、musicMuted=false、muted=false — {"audioState":"running","musicActive":true,"musicMuted":false,"muted":false}
- ✅ 微信 UA 下背景音乐 analyser 有数据：1.4s 采样 maxRms≥0.01、maxPeak≥0.03、state=running — {"maxRms":0.0494,"maxPeak":0.135,"state":"running"}
- ✅ 微信 UA 下 playing：overlay 隐藏、顶栏 4 按钮可见可命中、d-pad 可见 — {"overlayHidden":true,"topCount":4,"musicHit":true,"soundHit":true}
- ✅ 微信 UA 下触屏 d-pad ↑ 入队：queue=[up] — {"queue":["up"],"direction":"right"}
- ✅ 微信 UA 下 d-pad ↑ 生效：direction=up，蛇头 (12,12)→(12,11) — {"direction":"up","head":{"x":12,"y":11}}
- ✅ 微信 UA 下棋盘向下滑动：queue=[down] — {"queue":["down"],"direction":"right"}
- ✅ 微信 UA 下滑动转向生效：direction=down，蛇头 (12,12)→(12,13) — {"direction":"down","head":{"x":12,"y":13}}
- ✅ 微信 UA 下触摸 ♪ 关闭音乐：musicMuted=true、musicActive=false、aria-pressed=false、storage="1" — {"musicMuted":true,"musicActive":false,"pressed":"false","item":"1"}
- ✅ 微信 UA 下关音乐 1.7s 后 analyser 归零：maxRms < 0.003、musicActive=false — {"maxRms":0,"musicActive":false}
- ✅ 微信 UA 下再触摸 ♪ 开音乐：musicMuted=false、musicActive=true、aria-pressed=true、storage="0" — {"musicMuted":false,"musicActive":true,"pressed":"true","item":"0"}
- ✅ 微信 UA 下重新开音乐后 analyser 有数据：maxRms ≥ 0.01 — {"maxRms":0.0486}
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>

<details><summary><b>X7 · 全程最终审计：零 console error / exception / log error / 崩溃 / 外部请求；README 抽查；测试期间 index 稳定</b> — PASS (15/15)</summary>

- ✅ desktop 全程 console error / exception / log error = 0 — []
- ✅ mobile 全程 console error / exception / log error = 0 — []
- ✅ 无页面崩溃（Inspector.targetCrashed） — {"desktop":[],"mobile":[]}
- ✅ 无 CDP 错误 — {"desktop":[],"mobile":[]}
- ✅ 全程 CDP 请求只指向本地 HTTP / file:// / data:，无任何外部域名 — {"total":34,"external":[]}
- ✅ server 侧收到的请求只有 /index.html（或 /） — ["GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html","GET /index.html"]
- ✅ 全程 console entries 中无 error / assert 级 — {"desktopConsole":0,"mobileConsole":0}
- ✅ desktop 关闭前最后一次 debug.getState 正常（页面未失联，phase=playing） — playing
- ✅ mobile 关闭前最后一次 debug.getState 正常（页面未失联，phase=playing） — playing
- ✅ README 无未替换的 {{...}} 占位符 — []
- ✅ README 引用的 screenshots/desktop.png（1440×900）与 mobile.png（390×844）存在且尺寸正确 — {"desktop":{"w":1440,"h":900,"bytes":342021},"mobile":{"w":390,"h":844,"bytes":146675}}
- ✅ README 引用的 qa/verify.mjs 存在且非空，且提到 node qa/verify.mjs — {"verifyExists":true,"mentions":true}
- ✅ 测试期间 index.html 未被改动（开始快照 sha256 = 结束时文件 sha256） — {"start":"09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d","end":"09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d"}
- ✅ 本次共生成 ≥10 张截图，包含 desktop-qa.png / mobile-qa.png — ["desktop-ready-qa.png","desktop-qa.png","desktop-color-cycle-qa.png","desktop-over-wall-qa.png","desktop-over-self-qa.png","desktop-paused-qa.png","desktop-over-record-qa.png","desktop-reduced-motion-qa.png","narrow-320-qa.png","narrow-760-qa.png","file-protocol-qa.png","file-debug-qa.png","mobile-ready-qa.png","mobi…
- ✅ 本项执行期间没有新增 console.error / exception / log error

</details>


## 五、运行环境、错误与网络汇总

- 测试总数 / 断言总数：37 / 528；通过 37 项 / 528 条；失败 0 项 / 0 条。
- console.error / exception / log error：desktop = 0，mobile = 0；console entries：desktop 0 条、mobile 0 条；Log entries：1 条。
- 唯一的 Log entry 是 warning（source=rendering：`Canvas2D: Multiple readback operations using getImageData are faster with willReadFrequently…`），由 QA 自己的 `getImageData` 像素采样触发，**不是游戏错误、不是 console.error**；error 级为 0。
- 页面崩溃 / CDP 错误：desktop crashes 0 / cdpErrors 0；mobile crashes 0 / cdpErrors 0。
- CDP Network 请求总数：34；外部请求：0。全部为本地 `http://127.0.0.1:53690/index.html…` 文档、`file://` 文档或 data: favicon（无脚本/样式/字体/图片外链）。
- HTTP 静态服务器收到的请求：30 条，`GET /index.html、GET /index.html、GET /index.html、GET /index.html …`。
- index.html 测试前后哈希：开始 `09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d`；结束 `09b33cf9d906b773b94360683328487f3ad057f752d4c54f37c4eaf11bb8a41d` → 一致（测试期间未被改动）。
- 当前目录文件：`index.html`、`README.md`、`AI提示词.md`、`serve.mjs`、`微信打开说明.md`、`screenshots/`、`qa/`。QA 未修改任何非 QA 文件（只写 `qa/verify.mjs`、`qa/report.md`、`qa/artifacts/`）。

## 六、截图证据（`qa/artifacts/`）

| 文件 | 尺寸 | 字节 | 说明 |
| --- | --- | --- | --- |
| `qa/artifacts/desktop-ready-qa.png` | 1440×900 | 366,879 | 桌面 1440×900 初始 ready 画面（测试 02） |
| `qa/artifacts/desktop-qa.png` | 1440×900 | 336,204 | 桌面 1440×900 游戏中：overlay 隐藏、顶栏暂停/重开按钮出现（测试 03） |
| `qa/artifacts/desktop-color-cycle-qa.png` | 1440×900 | 354,633 | 连续吃 8 颗后：score 008、蛇长 12、下一颗琥珀橙，色盘/色点联动（测试 05） |
| `qa/artifacts/desktop-over-wall-qa.png` | 1440×900 | 325,843 | 零分撞墙结束层：本局结束 / finalScore / finalBest / 颗数 / 长度（测试 08） |
| `qa/artifacts/desktop-over-self-qa.png` | 1440×900 | 325,618 | 咬到自己结束层（测试 08） |
| `qa/artifacts/desktop-paused-qa.png` | 1440×900 | 317,349 | Space 暂停覆盖层：继续游戏 / 重新开始（测试 09） |
| `qa/artifacts/desktop-over-record-qa.png` | 1440×900 | 329,980 | 新纪录结束层：新纪录！/ 本局得分 2 / 最高纪录 2 / 颗数 2 / 长度 6（测试 11） |
| `qa/artifacts/desktop-reduced-motion-qa.png` | 1440×900 | 370,608 | prefers-reduced-motion: reduce 下 ready 画面（测试 15） |
| `qa/artifacts/narrow-320-qa.png` | 320×844 | 118,239 | 320×844 窄屏 playing：顶栏 4 按钮可命中、音效按钮仅喇叭图标（测试 21） |
| `qa/artifacts/narrow-760-qa.png` | 760×844 | 220,012 | 760×844 窄屏 playing：顶栏 4 按钮与 d-pad（测试 21） |
| `qa/artifacts/file-protocol-qa.png` | 1440×900 | 336,215 | file:/// 直接打开（无参数）Enter 开始后的游戏中画面（测试 X4） |
| `qa/artifacts/file-debug-qa.png` | 1440×900 | 340,651 | file://?debug=1 吃苹果后 score 001、下一颗琥珀橙（测试 X5） |
| `qa/artifacts/mobile-ready-qa.png` | 390×844 | 160,037 | 移动端 390×844 ready：d-pad、开始按钮、无横向溢出（测试 13a） |
| `qa/artifacts/mobile-qa.png` | 390×844 | 141,710 | 移动端 390×844 游戏中：顶栏暂停/重开、d-pad 可见（测试 13b） |
| `qa/artifacts/mobile-paused-qa.png` | 390×844 | 144,699 | 移动端触屏暂停覆盖层（测试 13d） |
| `qa/artifacts/mobile-over-qa.png` | 390×844 | 146,102 | 移动端撞墙结束层与「再来一局」（测试 13d） |
| `qa/artifacts/mobile-wechat-qa.png` | 390×844 | 142,906 | 微信 UA（MicroMessenger）+ 390×844 触屏：触摸开始后 musicActive、4 顶栏按钮、d-pad（测试 20） |

另有 `qa/artifacts/results.json`：本次全部测试/断言/证据的机器可读原文（含绝对失败详情、console 错误数组为空、请求统计）。

## 七、README 抽查（与本次实现/产物对照）

- README 无未替换的 `{{…}}` 占位符：是
- README 的 `微信打开说明.md` 链接存在；`微信打开说明.md` 含 HTTPS 部署、`node serve.mjs`、neon-snake-music-v1 / neon-snake-sound-v1、WeixinJSBridgeReady、viewport-fit=cover、音频解锁、真机说明（详见测试 23）。

- README 引用的 `screenshots/desktop.png` / `screenshots/mobile.png` 存在：1440×900 / 390×844（与 1440×900 / 390×844 一致）。
- README 的 QA 章节与产物路径：`qa/verify.mjs`（存在）、`qa/report.md`（本文件）、`qa/artifacts/`（本报告截图与 results.json）——一致；`node qa/verify.mjs` 命令存在：是。
- README 声明的关键行为（双击 file:// 可玩、无 debug 不暴露、7 色循环、转向缓冲 3、蛇尾让位不算自撞、暂停/重开/音效/best 持久化、390 无横向滚动、背景音乐与音效独立、≤400 音效仅图标、窄屏顶栏 4 按钮）均在本次自动化中实际验证并通过（见上表与断言明细）。
- **README 的「自动化验收」段已由 Lead 在 QA 完成后回填为第二轮结果**（37 / 37、528 / 528、121,859 B、sha 09b33cf9…、17 张 `*-qa.png`，记录时长 80.5 s）；测试 23 的 evidence 中 `readmeMentionsRound2` 五项全 true、`staleReadmeQaMentions` 为空。本次最终复跑为 79.7 s（与 README 记录的 80.5 s 属不同一次运行的 ±1s 正常时长浮动；其余结果完全一致，时长以本报告为准）。
- README 的“布局抽查：320/360/768/1024/1060/1366/1920”来自 Lead 自测，不属于本脚本自动断言范围；本脚本自动断言 1440×900、390×844、390 窄桌面 d-pad，以及 320/360/390/401/760 × 844 的 playing 顶栏 4 按钮可命中/不溢出。

## 八、测试时序发现与断言修订（非游戏缺陷）

- 首次与二次试跑（23:39、23:44；未作为最终报告）的 FAIL 已逐条定位为测试时序/断言假设，而不是游戏逻辑缺陷：X1 轮询延迟使蛇头多走（改为页面内 rAF 等待 + 宽断言 x>setupHead）；T15 忘记同 profile 仍保留 best=2（改为 finalBest=state.best）；X4 误以为 over 的 finalScore 是 3 位补零（HUD 才补零，over 用 String(score)）；13b touchEnd/tap 延迟后未立即冻结使蛇自行撞墙（改为 tap 返回后先 freeze(true)，再用页面内放行 320ms 验证自动移动）；09 暂停测试未留跑道余量（改为左半场摆位 + 页面内计时窗口）；T15/X5 Enter→freeze 之间蛇离开 (12,12) 使 setFood(13,12) 失效（改为先 freeze(true) 再 Enter）；X7 服务器请求路径带 ?debug=1（服务器端改记 pathname）；首版 buildReport 因 `meta.serverRequests` 未定义崩溃（已补）；13b `.is-pressed` 在旧版 160ms 自动移除时 40ms 后读取会错过（Lead 23:49 版改为「按住保持 + pointerup/cancel/leave 清理」，本次用 MutationObserver 记录 + 按住读取确认）。
- **第二轮**：Lead 补音乐/音效/微信适配期间 `index.html` 曾在 00:01→00:05 多次保存（基线 run 读到 121,868 B / 3dbf4bce…，运行途中变为 09b33cf9…）。按 Lead 确认，最终冻结版为 121,859 B / mtime 2026-12-30 00:05:28 / sha256 `09b33cf9…`；最终报告只针对该版，测试前后 hash 一致。旧 29 项基线在 121,868 B 版上 26/29 通过：01 仅因调试 API 从 12 → 14 个、05 仅因极光青苹果「精确像素」差 1 个色阶（`bestRGB [62,232,255]` vs `[61,232,255]`，改容差 ≤8）、X7 因并发保存导致 hash 变化——均为测试假设/并发编辑，不是游戏缺陷。
- **第二轮音频/时序**：`--mute-audio` 下 AnalyserNode 实测仍有数据（音乐 RMS ~0.03–0.06、peak ·0.08–0.18；吃苹果 peak ~0.11）；CDP 触摸 tap 返回时可能已走 0–4 步或尚未走步（取决于延迟），所以 13b/20 都在 tap 返回后立刻 freeze，自动移动用页面内定时窗口验证；音频测试用页面内 rAF/setTimeout 采样避免 CDP 轮询延迟；音乐/静音/切歌间用 1.5–1.7s 等待保证淡出完成。
- 以上均为 **QA 脚本假阴性/健壮性** 的处理记录；最终结果以「全部测试项」与「断言明细」的本次实际运行结果为准。

## 九、已知限制与未自动化项

- **平台**：只测了 Windows + Microsoft Edge 159.0.4402.78（headless）。未测 Firefox / Safari / 真实手机浏览器；无头环境与真机的字体、GPU 发光、触感可能有差异。
- **移动端 / 微信**：CDP 设备模拟（390×844、DPR 1、mobile:true、touch 模拟）+ `Emulation.setUserAgentOverride` 设 MicroMessenger UA；**没有真机微信客户端、没有 HTTPS 公网链接实测、没有微信 JS-SDK/真实 WeixinJSBridge 环境**。`WeixinJSBridgeReady` 只是 document 派发事件触发监听；真实 iOS/Android 微信的自动播放策略、`WeixinJSBridge` 就绪时序、微信内置浏览器手势/安全区/字体差异未实测。未测真机触摸手感、刘海/安全区、软键盘、双指缩放/长按；DPR 只测 1。
- **音频听感**：用 AnalyserNode 量化了音乐有数据（RMS/peak）、关音乐后归零、开音乐后回升、暂停 duck 0.55 / 继续 1 / 结束 0.8、吃苹果 peak 上升且 ~250ms 回落、7 个音色索引均发声；**没有人工听感评分，也没有录下实际扬声器输出**（headless + `--mute-audio`，分析节点仍取到数据）。「舒服治愈 / 清脆 Q 弹」是主观评价，不能由 RMS/peak 完全证明；如需要请真机试听。音乐 duck 只验证了 `bgm.duck` 状态与实际 RMS 延续；吃苹果瞬间 0.62 的 gain 自动化只能通过 analyser 峰值/回落间接佐证（未直接读 GainNode）。
- **视觉观感**：黑底/荧光蛇/闪光苹果/换色由截图 + Canvas 像素统计（荧光绿像素、苹果体精确色像素、周围光晕亮像素）+ CSS 变量/色盘/名称同步断言佐证；“好不好看/够不够闪”是主观判断，未做人工评分。
- **未自动化的代码路径**：填满 24×24 的「满屏通关」胜利路径（需 ~572 次吃苹果，未构造）；`visibilitychange` 自动暂停（无头难以稳定隐藏页面，未测）；真实旧 WebView 缺少 PointerEvent 时的 Touch 兜底（只做了源码分支检查：`!'PointerEvent' in window`、legacy touch 监听存在；未在加载前移除 PointerEvent 实跑）；`Enter/Space` 在按钮上的全部键盘默认行为；屏幕阅读器实际朗读（仅查 aria 文本/焦点）；`prefers-reduced-motion` 下音频是否照常（未断言）；页面隐藏时音频是否暂停（实现未暂停，未测）。
- **非主视口**：1060–1129 窄双栏、768/1024/1366/1920 等宽度的详细排版未逐项自动断言（Lead 自测截图在别处）；本脚本断言 1440×900、390×844、390 窄桌面，以及 320/360/390/401/760 宽 playing 时的顶栏 4 按钮/无横向溢出/d-pad 可见。
- **浮动时序**：音频采样、自动移动等时间断言（1.4–1.5s 采样、页面内 320–380ms 窗口、约 250ms 回落）在本次 headless 环境通过；极慢机器上可适当放宽（见脚本内 timeout）。
- **调试桥边界**：源码 `isDebugMode()` 使用 `URLSearchParams.has("debug")`，因此 `?debug=0`/`?debug` 也会暴露 `window.__snakeDebug`；无 debug 参数时不暴露（X3 已验证）。仅开发/QA 辅助、不影响用户功能，记录下来供 Lead 决定是否收紧。
- **文件稳定性**：报告对应开始快照的 sha256；若 `index.html` 在本次运行后又被改动，请重新执行 `node qa/verify.mjs`（报告会重写）。
- **本机 PATH**：本 QA shell 的 PATH 中没有 `node`，实际以 DSH runtime 自带 node 全路径执行；脚本本身不依赖绝对路径，仅依赖 Node ≥22 + 可执行 Edge（可用 `EDGE` 环境变量覆盖 Edge 路径）。

## 十、如何复跑

```powershell
cd "C:\Users\<用户名>\Downloads\贪吃蛇"
node qa/verify.mjs            # 若 PATH 中无 node：用任意 Node ≥ 22 的全路径运行同一脚本
```

- 退出码：全部 PASS 为 0，有失败为 1；报告与 `qa/artifacts/results.json` 每次重写，截图重新生成。
- 只依赖 Node 内置模块（http/net/child_process/fs/crypto）+ 内置 WebSocket/fetch，无 npm install。
- 如 Edge 不在默认路径：`$env:EDGE="D:pathmsedge.exe"; node qa/verify.mjs`。
- 脚本会清理 `qa/artifacts/` 中它自己上次产生的 `.edge-profile-*` 临时目录与已知截图名，再重建；不会触碰 `index.html`、`README.md`、`AI提示词.md`、`screenshots/`、`qa/*.png`（Lead 的过程图）。

---

_本报告由 `qa/verify.mjs` 在真实运行后自动生成；日期 2026-12-30，被测快照 sha256 `09b33cf9d906b773…`。_
