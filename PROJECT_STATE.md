# ball-arena 项目状态

## 摘要区

2026-12-29 · Session 012 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　A 阶段本地版已收尾。A1–A3 已通过用户验收，A4 已按试玩反馈修正盾卫动作并通过 140 项测试。下一步讨论 B1 本机联机范围，尚未开工。[运行](README.md) · [A1](tests/reports/A1.md) · [A2](tests/reports/A2.md) · [A3](tests/reports/A3.md) · [A4](tests/reports/A4.md)

**已完成**　模拟 9、内容 5、赛程 2、教学种子 8。八场预测、机器人、观赛、三榜、结算与重开已接通。单场模拟回放 v1，正式每场自动保存，沙盒手动，教学不保存。沙盒含 Debug 检视、统计与事件筛选，按部署区容量布阵。设置 v5 兼容读取 v4，阵容 v2。普攻各阶段默认随攻速缩放，Quick actions 仅供沙盒对照。

**下一步**　优先明确 B1 如何让多个浏览器看到同一场战斗，同时保护隐藏预测并保证账目一致。手机真机与再开意愿待补。满场等待、刺客单挑、施法特效与[音乐试听](design-log/005-art-audio.md)留待后续。本期跳过批量胜率、职业平衡专项与极端压测。后续结合职业克制、体系配合与[肉鸽设计](design-log/006-roguelike-heroes.md)分析平衡。

### 会话入口 · Session 013 开场提示词

```text
现在开始 ball-arena 的 Session 013，用中文协作。先读 AGENTS.md，沿用「长期协作与沟通」和「后续 Session 提示词交接」，按会话开始顺序加载上下文。控制上下文和额度消耗，保持独立专业判断。
A 阶段本地版已收尾。先核对提交与工作区，再讨论 B1 本机联机的最小可玩范围。参考 003 §1、6–10、001 §8 和 N01–19，按需查房间与战斗实现。
已授权讨论 B1。区分既定架构与首批交付，评估服务器裁决、多浏览器同步、隐藏信息、断线接管、聊天和 SQLite 的分期。核查共享配置与地图状态对多房间隔离的影响。确认范围、依赖与验收方式后再开发，暂不部署公网或扩展玩法。
用一局多人预测说明玩家各自能看到什么、谁负责计时和结算、异常如何恢复。给出推荐分期、成本与可验证目标，集中提出 3–5 个关键问题，等用户拍板。结束时按 AGENTS.md 更新文档与下一份提示词。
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
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–19、A09–11、A13 |
| 正式版、肉鸽与远期探索 | [正式版差异](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
