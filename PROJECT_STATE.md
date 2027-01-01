# ball-arena 项目状态

## 摘要区

2027-01-01 · Session 018 收尾 · B2 内部验收完成 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　Session 019 开始阶段 C 前的 [Demo 设计](design-log/003-architecture.md#b2-后阶段-c-前的-demo-设计)。先明确模式范围与一局体验，再定机制、英雄和肉鸽。只做设计，尚未授权实现。

**B2 收尾**　以电脑端为主。首访直达大厅，8v8 背景默认亮度 35%，镜头以 45° 起步，可换纯白。浏览器本地预载下一场开局，演示无 Storm，五分钟换场。手机暂时缩放电脑版，保留全屏入口，专用 UI 留至 C。见 [B2 验证及部署评估](tests/reports/B2.md)。

**已完成**　B2.1–B2.4 已按内部验证范围收尾。A 阶段收尾，保留离线八场、教学、回放、沙盒与职业配置。模拟 9、内容 5、赛程 3，保留旧地图回放。见 [A1](tests/reports/A1.md) · [A2](tests/reports/A2.md) · [A3](tests/reports/A3.md) · [A4](tests/reports/A4.md)。联机支持限容多房间、自动匹配、机器人补位、服务器计时与结算、同步观战、基础聊天、共享游客身份、断线恢复、同席接管、主动退出、无人在线收尾、计划维护及同组续局。正常完局保留结果 60 秒，前 10 秒可聊天、准备和撤回。SQLite 账目保留 30 天，支持只读核账。联机按席位发送完整快照与增量。联机须访问终端打印的 HTTP 网址，改代码后重启服务才生效。

**下一步**　用一份纸面样局检验玩家决策、可见信息、胜负与结算，标出未决设计。八种验证职业不进入正式游戏。手机全屏、触摸、键盘、安全区、后台恢复、密集战斗与换场流畅度保留为真机待测项。8–16 人仅作部署评估，暂用 Mac，未部署或购买。八种验证职业不进入正式游戏。正式英雄、肉鸽、史诗战 EB、商城、好友等推出后再考虑公测。保留再开意愿、满场等待、刺客单挑、施法特效与[音乐试听](design-log/005-art-audio.md)，职业平衡结合克制、配合与[肉鸽设计](design-log/006-roguelike-heroes.md)另议。

### 会话入口 · Session 019 开场提示词

```text
现在开始 ball-arena Session 019，使用中文协作。先读 AGENTS.md 和 PROJECT_STATE.md 摘要，控制上下文和额度消耗，保持独立专业判断。
B2 已按内部验收范围收尾。现在进入阶段 C 前的 Demo 设计阶段，目标是定稿具体机制、英雄和肉鸽设计。本轮先讨论 Demo 包含哪些模式，以及一局从进入到结束时玩家能看到什么、做哪些决定、如何获胜。
先读 design-log/003-architecture.md §10 的 Demo 设计小节，按需查 001 §11、002 §5、006 和正式阵容目录。区分已确认规则、验证原型和候选想法，八种验证职业不进入正式游戏。
先给推荐范围与取舍，用一局简短示例说明，再集中问 3–5 个关键问题。确认后记录设计，不直接开发，不部署，不扩展手机 UI。结束时按 AGENTS.md 更新交接。
```

## 按任务查阅

编号指 design-log 文件。案例按编号查[验收表](tests/acceptance.md)，测试短名对应 `tests/<短名>.test.mjs`。表中包含后续规划。

| 任务 | 设计入口 | 案例与测试 |
|---|---|---|
| 授权、打包、版本 | [003 架构](design-log/003-architecture.md) §1、5、9–10，[运行](README.md) | build、offline |
| 角色、技能、蓝量 | [MVP](design-log/characters/mvp/README.md)、[002 战斗](design-log/002-combat-system.md) §3、003 §2 | B15–17、catalog、combat、mana |
| 索敌、攻速、碰撞 | 002 §2–3、003 §3–4 | geometry、melee、arena、workshop、hex |
| 治疗、召唤、护盾、灾害 | MVP 支援、002 §3–4 | G06–08、G17–21、healer、skills、rules |
| A4 参数、时序和兼容 | [A4 报告](tests/reports/A4.md)、007 §5 | G46–47、workshop、replay |
| 编辑器、JSON | [007 沙盒](design-log/007-battle-sample.md) §2–3 | G45、B36、arena、balance、workshop、mana、replay |
| 沙盒检视、图层与耗时 | 007 §4、003 §5、[A3 验证](tests/reports/A3.md) | G42–44、inspect |
| 三榜、内部事件 | [A3 验证](tests/reports/A3.md)、004 §5 | G39–41、report、match-ui |
| 观赛、音效、实机 | [005 视听](design-log/005-art-audio.md)、[A1 报告](tests/reports/A1.md) | audio、rendering、offline |
| 确定性、性能 | 003 §3–5、8–9 | A03–05、B06、T03、T06、flow、arena |
| 八场、预测与机器人 | [A2 验证](tests/reports/A2.md)、M01–07、[001 循环](design-log/001-core-loop.md) §1–4、7、9，003 §6，[004 界面](design-log/004-ui-ux.md) §1–3 | P01–17、A07、A12 |
| 点数与结算 | 001 §6、003 §6.4、004 §5 | G09–14、G24–26、A08 |
| 触控、回放、创作者 | 001 §5、003 §5、004 §4–9 | G22–23、G27–38、A06、replay |
| 首页、游客与练习 | 004 §1、003 §10 | online-build、match-ui、[B2 验证](tests/reports/B2.md) |
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–28、A09–11、A13、online、matching、reconnect、ledger、transport、[B1 验证](tests/reports/B1.md) |
| Demo 设计、正式版与肉鸽 | 003 §10、[正式阵容](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
