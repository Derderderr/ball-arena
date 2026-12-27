# ball-arena 项目状态

## 摘要区

2026-12-27 · Session 009 后文档整理 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　A1 单场沙盒已评审。[运行方式](README.md) · [沙盒操作](design-log/007-battle-sample.md)。本地每方 0–100 名开场角色，正式预测上限 20，召唤物另计。参赛席位与角色数量独立。

**已完成**　A1.1–A1.6，包括八职业、独立召唤剑士、编辑器与 JSON、天空庭院、音效和跳字。用户认可辨识度和原速，无预测奖励仍愿再看。[A1 报告](tests/reports/A1.md)记录 S009 的 81 项自动测试和 Chrome 预览。本次只整理文档。

**下一步**　讨论 A2 本地八场的范围。离线双击、原生 JSON 选档、真实手机触控、极端负载、连续八场疲劳及[音乐试听](design-log/005-art-audio.md)仍待核实。后续 A3、A4 和 B 见[架构 §8、§10](design-log/003-architecture.md)。

### 会话入口 · Session 010 开场提示词

```text
现在开始 ball-arena Session 010，用中文协作。先读 AGENTS.md，沿用「长期协作与沟通」和「后续 Session 提示词交接」，按任务加载上下文。
A1 已评审。核对 A1 报告和遗留项，不重复无关测试。若换工作树，确认有 src/rendering/audio.ts 和 Floating numbers。
本次只规划 A2。按「八场、预测与机器人」和「点数与结算」查阅，先列已定规则，再讨论模块、实现顺序、验收和未决问题。重点验证观察、预测和排名能否支撑连续八场。
开发仅授权 A1 和 TypeScript 5.8.3。未经明确批准不实现 A2，不扩展依赖、回放、联机或肉鸽，不改平衡，不提交或推送。展示范围与验收清单，征求确认，按 AGENTS.md 收尾。
```

## 按任务查阅

编号指 design-log 文件。案例按编号查[验收表](tests/acceptance.md)，测试短名对应 `tests/<短名>.test.mjs`。表中包含后续规划。

| 任务 | 设计入口 | 案例与测试 |
|---|---|---|
| 授权、打包、版本 | [003 架构](design-log/003-architecture.md) §1、5、9–10，[运行](README.md) | build、offline |
| 角色、技能、蓝量 | [MVP](design-log/characters/mvp/README.md)、[002 战斗](design-log/002-combat-system.md) §3、003 §2 | B15–17、catalog、combat、mana |
| 索敌、攻速、碰撞 | 002 §2–3、003 §3–4 | geometry、melee、arena、workshop |
| 治疗、召唤、护盾、灾害 | MVP 支援、002 §3–4 | G06–08、G17–21、healer、skills、rules |
| 编辑器、JSON | [007 沙盒](design-log/007-battle-sample.md) §2–3 | balance、workshop、mana |
| 观赛、音效、实机 | [005 视听](design-log/005-art-audio.md)、[A1 报告](tests/reports/A1.md) | audio、rendering、offline |
| 确定性、性能 | 003 §3–5、8–9 | A03–05、B06、T03、T06、flow、arena |
| 八场、预测与机器人 | [001 循环](design-log/001-core-loop.md) §1–4、7、9，003 §6，[004 界面](design-log/004-ui-ux.md) §1–3 | P01–17、A07、A12 |
| 点数与结算 | 001 §6、003 §6.4、004 §5 | G09–14、G24–26、A08 |
| 触控、回放、创作者 | 001 §5、003 §5、004 §4–9 | G22–23、G27–38、A06 |
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–19、A09–11、A13 |
| 正式版、肉鸽与远期探索 | [正式版差异](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
