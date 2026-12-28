# ball-arena 项目状态

## 摘要区

2026-12-28 · Session 011 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　Session 011 完成本地八场至 A2.6 和接敌、观赛修正，待整局实机验收。[运行](README.md) · [A1 沙盒](design-log/007-battle-sample.md) · [A1 验证](tests/reports/A1.md) · [A2 验证](tests/reports/A2.md)

**已完成**　A1.7 试玩通过后，共用模拟升至 9，对称近战等双方落格再起手。内容 5、设置 v4、阵容 v2。A2 赛程 v2、时钟、轻量机器人、首页教学、预测、观赛、结算、明细和再开已接通。桌面和横屏固定战场上下区，真人用滑块或三档快捷按钮，头像行中央打开混排伤害浮窗。默认检视首位角色。全景可跨场保留，选边时昵称和按钮标题位置固定，机器人名末尾加星号。音频、显示和退出在齿轮中。教学种子 8。

**下一步**　验收全景与白雾移除后的观感、[M06–07、G05](tests/acceptance.md)、精简教学、滑块与伤害浮窗、字号与齿轮、手机真机横屏、整局节奏和再开意愿，再讨论 A3。人数优势和平局暂不专项调参。回放、职业微调、满场等待、刺客单挑、施法特效、极端负载和[音乐试听](design-log/005-art-audio.md)留待后续。[流派方向](design-log/006-roguelike-heroes.md)仅作备忘。

### 会话入口 · Session 012 开场提示词

```text
现在开始 ball-arena 的 Session 012，用中文协作。先读 AGENTS.md，按会话开始顺序加载上下文，控制额度，保持独立判断。
A2.1–6 已实现，模拟 9 已修正对称近战起手。先看 A2 报告末节和试玩反馈，按 M06、M07、G05 核对接敌、阶段切换时战场稳定性、滑块、伤害浮窗与设置，再评估连续八场的观赛、预测价值与再开意愿。
已授权范围止于 A2.6。先验收 A2，再按 003 §10 讨论 A3 范围和验收标准，确认后再开发。暂不扩展联机、肉鸽、正式角色或回放。
区分自动测试和实际试玩，列出仍需确认的问题。结束时按 AGENTS.md 更新交接，不自动提交或推送。
```

## 按任务查阅

编号指 design-log 文件。案例按编号查[验收表](tests/acceptance.md)，测试短名对应 `tests/<短名>.test.mjs`。表中包含后续规划。

| 任务 | 设计入口 | 案例与测试 |
|---|---|---|
| 授权、打包、版本 | [003 架构](design-log/003-architecture.md) §1、5、9–10，[运行](README.md) | build、offline |
| 角色、技能、蓝量 | [MVP](design-log/characters/mvp/README.md)、[002 战斗](design-log/002-combat-system.md) §3、003 §2 | B15–17、catalog、combat、mana |
| 索敌、攻速、碰撞 | 002 §2–3、003 §3–4 | geometry、melee、arena、workshop、hex |
| 治疗、召唤、护盾、灾害 | MVP 支援、002 §3–4 | G06–08、G17–21、healer、skills、rules |
| 编辑器、JSON | [007 沙盒](design-log/007-battle-sample.md) §2–3 | balance、workshop、mana |
| 观赛、音效、实机 | [005 视听](design-log/005-art-audio.md)、[A1 报告](tests/reports/A1.md) | audio、rendering、offline |
| 确定性、性能 | 003 §3–5、8–9 | A03–05、B06、T03、T06、flow、arena |
| 八场、预测与机器人 | [A2 验证](tests/reports/A2.md)、M01–07、[001 循环](design-log/001-core-loop.md) §1–4、7、9，003 §6，[004 界面](design-log/004-ui-ux.md) §1–3 | P01–17、A07、A12 |
| 点数与结算 | 001 §6、003 §6.4、004 §5 | G09–14、G24–26、A08 |
| 触控、回放、创作者 | 001 §5、003 §5、004 §4–9 | G22–23、G27–38、A06 |
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–19、A09–11、A13 |
| 正式版、肉鸽与远期探索 | [正式版差异](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
