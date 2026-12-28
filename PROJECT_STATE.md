# ball-arena 项目状态

## 摘要区

2026-12-28 · Session 010 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　A1.7 已完成。下一步规划 A2 本地八场预测。[运行](README.md) · [沙盒](design-log/007-battle-sample.md) · [验证](tests/reports/A1.md)

**已完成**　仅保留六边形，默认 20 × 10，八职业及召唤、阵容与参数编辑、设置 v4 和阵容 v2。每方开场最多 20 名，召唤另计。旧格式不转换。用户已认可修正版（模拟 8、内容 5）。同格争夺保留抽签，已修正盾卫折返和接敌判断，蓝条连续显示，法师普攻单体、陨石范围 2。双方伤害区域统一红色，施法者和阵营特效留待后续。流派设计原则见[肉鸽稿](design-log/006-roguelike-heroes.md) §3。

**下一步**　规划八场预测与结算流程，关注满场近战等待、镜像平局和刺客单挑优势对预测的影响。离线双击、原生选档、真机触控、极端负载、连续八场疲劳及[音乐试听](design-log/005-art-audio.md)待核实。

### 会话入口 · Session 011 开场提示词

```text
现在开始 ball-arena Session 011，用中文协作。控制上下文和额度消耗，保持独立专业判断。先读 AGENTS.md 和项目状态摘要，核对 Git，保留未提交修改。
A1.7 六边形整合已完成。按「八场、预测与机器人」「点数与结算」查阅，先列已定规则，再规划 A2 的模块、顺序、验收与未决问题。
本次先讨论范围。未经确认不实现 A2、不改平衡、不恢复旧版，不扩展联机或肉鸽。重点判断连续八场的可读性、预测价值和排名变化。给出范围与验收清单后征求确认，更新交接，不提交或推送。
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
| 八场、预测与机器人 | [001 循环](design-log/001-core-loop.md) §1–4、7、9，003 §6，[004 界面](design-log/004-ui-ux.md) §1–3 | P01–17、A07、A12 |
| 点数与结算 | 001 §6、003 §6.4、004 §5 | G09–14、G24–26、A08 |
| 触控、回放、创作者 | 001 §5、003 §5、004 §4–9 | G22–23、G27–38、A06 |
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–19、A09–11、A13 |
| 正式版、肉鸽与远期探索 | [正式版差异](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
