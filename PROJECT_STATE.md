# ball-arena 项目状态

## 摘要区

2027-01-02 · Session 019 · C1 已完成 · 下一步 C2.1 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　[阶段 C · Demo 设计](design-log/008-demo.md) 已完成 C1 范围评审。下一项为 [C2.1 地形标高与接敌](design-log/008-demo.md#8-c2-起点--地形标高与接敌)。只做设计，原阶段 C、D 顺延至 D、E。先看 [S019 标高](DECISIONS.md#s019-补充--地形标高与交接范围)与[初始岛](DECISIONS.md#s019-补充--初始岛与规则复用)。旧版战斗稿与原型实测记录适用于 A/B，未确认继承的规则不带入 C。

**B2 收尾**　以电脑端为主。首访直达大厅，8v8 背景默认亮度 35%，镜头以 45° 起步，可换纯白。浏览器本地预载下一场开局，演示无 Storm，五分钟换场。手机暂时缩放电脑版，保留全屏入口，专用 UI 留至 D。见 [B2 验证及部署评估](tests/reports/B2.md)。

**A/B 已实现**　B2.1–B2.4 已按内部验证范围收尾。A 阶段收尾，保留离线八场、教学、回放、沙盒与职业配置。模拟 9、内容 5、赛程 3。常规赛程 18×8，旧赛程 v1/v2 与沙盒默认 20×10。见 [A1](tests/reports/A1.md) · [A2](tests/reports/A2.md) · [A3](tests/reports/A3.md) · [A4](tests/reports/A4.md)。联机支持限容多房间、自动匹配、机器人补位、服务器计时与结算、同步观战、基础聊天、共享游客身份、断线恢复、同席接管、主动退出、无人在线收尾、计划维护及同组续局。正常完局保留结果 60 秒，前 10 秒可聊天、准备和撤回。SQLite 账目保留 30 天，支持只读核账。联机按席位发送完整快照与增量。联机须访问终端打印的 HTTP 网址，改代码后重启服务才生效。

**C1 已定**　每方初始岛 5×5，共 25 格。两族各两位英雄，每族另有 12 种可招募单位，独立首领暂缓。每层以精英战收尾，赢下最后一层精英战通关。层数与失败细则留 C4。首发两族待 C2 后再选，植物系和水系为候选。装备、陷阱后置。八种验证职业不进入正式游戏。Ball Arena 保留为项目代号。

**下一步**　只用地块标高。先定允许范围、扩张高差及两岛接缝，再推演通行、近战、绕路和不可达目标。地表不绑定标高，海洋仅限标高 0 的水域。信标仍为候选，C2 后优先对照初始岛中心格、前沿与无信标。建议未来离线、联机、肉鸽与沙盒共用空岛战斗规则，迁移方式另议。跨族范围与远程改动未定。美术沿用 [005 §9–11](design-log/005-art-audio.md#9-阶段-c--球形生命体与空岛)。[音乐后置](design-log/005-art-audio.md#5-音乐与混音)，以后考虑主页主题曲与各族特色音乐。

**保留待办**　手机全屏、触摸、键盘、安全区、后台恢复、密集战斗与换场流畅度保留为真机待测项。8–16 人仅作部署评估，暂用 Mac，未部署或购买。正式英雄、肉鸽、史诗战 EB、商城、好友等推出后再考虑公测。保留再开意愿、满场等待、刺客单挑与施法特效复评，职业平衡结合克制、配合与[肉鸽设计](design-log/006-roguelike-heroes.md)另议。

### 会话入口 · Session 020 开场提示词

```text
现在开始 ball-arena Session 020，使用中文协作。先读 AGENTS.md 和 PROJECT_STATE.md 摘要，按会话开始顺序核对工作区。控制上下文和额度消耗，保持独立专业判断。
C1 已完成。进入 C2.1，先读 design-log/008-demo.md §5、§8 和 DECISIONS.md 末尾两条 S019 补充。按需查 002 §2–3 和 src/simulation/hex.ts，仅对照 A/B。
本轮只做设计。每方初始岛 5×5，中心信标仅为候选。先定 Terrain Height 允许范围、扩张高差与两岛接缝，再讨论岸线、台阶、陡壁的通行与近战。只用地块标高，地表不绑定固定高度。
用同种草地跨高度、同高不同地表、两岛错层接缝做纸面推演，说明推荐和取舍，集中问 3–5 个关键问题，确认后记录。暂不开发、部署、敲定首发族群或制作音乐。结束时更新交接。
```

## 按任务查阅

编号指 design-log 文件。案例按编号查[验收表](tests/acceptance.md)，测试短名对应 `tests/<短名>.test.mjs`。除标明阶段 C 的行外，以下索引供查阅 A/B 原型及其规划。

| 任务 | 设计入口 | 案例与测试 |
|---|---|---|
| 阶段 C · C2.1 地形与接敌 | [008 §5、§8](design-log/008-demo.md#8-c2-起点--地形标高与接敌)、[S019 补充](DECISIONS.md#s019-补充--地形标高与交接范围) | §8.3 纸面案例，尚未实现 |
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
| 阶段 C、正式版与肉鸽 | [008 Demo](design-log/008-demo.md)、003 §10、[正式阵容](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11.2 为长期方向，002 §5 仅供对照 A/B 估值 | 未授权实现 |
