# ball-arena 项目状态

## 摘要区

2026-12-30 · Session 015 · [协作规则](AGENTS.md) · [决策](DECISIONS.md)

**当前焦点**　B1 本机联机阶段收尾。B1.1–1.6 已通过用户试玩，B1.7 计算排队、网页缓存和压缩、聊天增量已通过本机技术验收。全量检查 180 项通过，已复核重启后的服务。见[运行](README.md) · [实测与边界](tests/reports/B1.md)。B2 尚未授权开发。

**已完成**　A 阶段收尾，保留离线八场、教学、回放、沙盒与职业配置。模拟 9、内容 5、赛程 2。见 [A1](tests/reports/A1.md) · [A2](tests/reports/A2.md) · [A3](tests/reports/A3.md) · [A4](tests/reports/A4.md)。B1 单测试房支持手动开局、机器人补位、服务器计时与结算、同步观战、基础聊天、共享游客身份、断线恢复、同席接管、主动退出、无人在线收尾及正常完局 60 秒只读结果。SQLite 账目保留 30 天，支持只读核账。联机按席位发送完整快照与增量。联机须访问终端打印的 HTTP 网址，改代码后重启服务才生效。

**下一步**　Session 016 讨论 B2 优先级和 B2.1 范围。B2 沿用八种验证职业，不再新增四种。B2 后安排正式英雄、肉鸽与史诗战 EB，八种验证职业不进正式游戏。手机真机、再开意愿、满场等待、刺客单挑、施法特效与[音乐试听](design-log/005-art-audio.md)仍待补。职业平衡专项结合克制、配合与[肉鸽设计](design-log/006-roguelike-heroes.md)另议。

**B2 会话安排**　Session 015 已合并完成 B1.4–1.7。下表为后续计划，具体开发范围与验收标准待确认。

| Session | 主题 | 建议 effort |
|---|---|---|
| 016 | B2 规划、首页、游客资料与联机／离线入口 | Medium |
| 017 | 自动匹配、多房间、容量控制、续局与联机体验 | High |
| 018 | 手机横屏适配 | Medium |
| 019 | B2 综合验收与部署评估 | High |

### 会话入口 · Session 016 开场提示词

```text
现在开始 ball-arena Session 016，用中文协作。先读 AGENTS.md 和 PROJECT_STATE.md，按任务建议 effort，控制上下文和额度消耗，保持独立判断。
B1 本机联机已收尾。参考 003 §10、004 §1、DECISIONS.md 和 tests/reports/B1.md 的验收范围，先列上表的 B2 会话安排，再讨论 B2.1 首页、游客资料和联机／离线入口。
仅授权讨论。B2 不新增四名英雄，现有八种职业只供验证，不进正式游戏。正式英雄、肉鸽和史诗战 EB 放在 B2 后。暂不部署公网。
对照现有入口，给出优先级、取舍、范围与验收标准，集中确认关键问题，确认后再开发。结束时按 AGENTS.md 交接。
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
| 联机、续局与异常 | 001 §2–3、8，003 §6–8，004 §5–6 | N01–24、A09–11、A13、online、reconnect、ledger、transport、[B1 验证](tests/reports/B1.md) |
| 正式版、肉鸽与远期探索 | [正式阵容](design-log/characters/release/README.md)、[006 肉鸽](design-log/006-roguelike-heroes.md)、001 §11、002 §5 | 未授权实现 |
