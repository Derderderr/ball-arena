# ball-arena 项目状态

## 摘要区

2026-12-29 · Session 013 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　B1.1–1.2 本机多人试玩通过。用户确认联机、聊天和界面正常，动画与进度条修正后复测流畅。[运行](README.md) · [验证与边界](tests/reports/B1.md)。仅本机测试，不部署公网。下一批开发未授权。

**已完成**　A 阶段已收尾，离线八场、教学、回放、沙盒与职业配置保留。模拟 9、内容 5、赛程 2。见 [A1](tests/reports/A1.md) · [A2](tests/reports/A2.md) · [A3](tests/reports/A3.md) · [A4](tests/reports/A4.md)。B1 单测试房支持多页独立入席、手动开局、机器人补位、服务器计时和结算、战场快照与追赶、基础聊天。联机页与离线页独立构建。重启服务才会加载代码修改。S013 补充修正直接打开联机文件时的误导提示，双击只显示启动指引，联机须访问终端打印的 HTTP 网址。

**下一步**　讨论 B1.3 断线、接管、主动退出及无人在线的范围。SQLite、聊天管理、增量传输、容量和成本实测后置。手机真机、再开意愿、满场等待、刺客单挑、施法特效与[音乐试听](design-log/005-art-audio.md)仍待补。职业平衡专项结合克制、配合与[肉鸽设计](design-log/006-roguelike-heroes.md)另议。

### 会话入口 · Session 014 开场提示词

```text
现在开始 ball-arena 的 Session 014，用中文协作。先读 AGENTS.md，沿用「长期协作与沟通」和「后续 Session 提示词交接」，按会话开始顺序加载上下文。控制上下文和额度消耗，保持独立专业判断。
B1.1–1.2 本机多人八场预测、同步观赛与基础聊天已完成，流畅度复测通过。先核对工作区及 tests/reports/B1.md，从 B1.3 的席位身份与重连边界开始，参考 003 §6–7、001 §8 及 N01–19。
已授权到 B1.2 试玩。讨论 B1.3 的断线重连、同席接管、主动退出、无人在线与异常收尾，确认范围和验收后再开发。暂不部署公网，不提前做正式匹配、SQLite 或新玩法。
重点保护隐藏预测、单次扣款和结算，区分本机多页独立席位与未来同身份接管。按 AGENTS.md 在需要用户环境时先请用户执行相应命令。按影响做回归和双页验证，在试玩节点征求反馈。结束时按 AGENTS.md 更新文档与下一份提示词。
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
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–19、A09–11、A13、online、[B1 验证](tests/reports/B1.md) |
| 正式版、肉鸽与远期探索 | [正式版差异](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
