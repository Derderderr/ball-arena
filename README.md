# ball-arena

观察阵容与站位，判断左方胜、右方胜或平局，再看自动战斗如何展开。当前提供 **本地八场预测、单场沙盒与回放**。局内点数仅用于本局排名。另可在同一台电脑上测试多人联机。

## 运行

在仓库根目录使用 Node.js 22.16 或兼容的更新版本。

```sh
npm ci
npm run build
```

双击 `dist/ball-arena.html`，也可运行 `npm run preview`。构建只用 TypeScript 开发依赖，HTML 内嵌资源。

- **首页**　首页的演示战斗独立运行，无需联网。点 Edit 可换昵称和头像。浏览器允许本地存储时记住昵称、头像和教学完成状态。点 How to play 可体验一场不计分的 2v2，顶部按步骤操作。Exit tutorial 返回首页，完成后可用 Replay tutorial 重看。
- **八场预测**　点 Start match 后与七名机器人开始新局。前 10 秒公开意向，后 10 秒隐藏。预测区显示距锁定的总时间，锁定后倒数至开战。选 Left wins、Draw 或 Right wins，再拖动 0–100% 滑块或点 25%、50%、ALL IN。悬停滑块下的比例与金额可查命中净收益。截止自动锁定，空白、无效或 Skip 都不扣款。揭晓 3 秒，开战扣款，播放结束结算。第八场结算后可展开个人明细或点 Play again。
- **观赛**　桌面与横屏按可用宽高等比适配战场。点职业头像查类型，点单位或统计行查实例。点双方职业头像之间的 Stats 打开浮窗，切换 Damage（伤害）、Healing（有效治疗）、Taken（含防御与护盾的承伤）。拖标题移动，拖右下角调整大小，点 × 关闭。满条对应当前指标全场最高值。召唤者按合计排名，浅色斜纹为召唤物贡献，悬停看明细。召唤物也单列。悬停或聚焦技能图标可查说明。滚轮或双指缩放，拖动平移，点战场右下角的 Show full map 图标恢复完整背景。全景时向下滚动可继续浏览页面。右上角齿轮内有 Mute、Audio 和 Display。Display 中可开启 High-contrast hex grid，让六边格在战斗中持续清晰。战斗中不能暂停、加速或改选。齿轮底部的 Leave match 需确认，确认窗口不暂停时钟。
- **回放**　正式每场结算自动入库。首页点 Replays 按整局查找，或在最终榜展开个人明细点 Replay。教学不保存。沙盒结束后点 Save replay 手动保存。回放中拖动时间轴后松开跳转，Step 前进一个模拟步，Events 跳至事件前 2 秒。点单位或 Stats 查数据，My pick 看本人预测和结算。Hide UI 隐藏界面，点战场恢复。
- **保存与分享**　同一浏览器和访问地址下保存最近 7 天，收藏在容量紧张时优先保留。离线文件和本地网址的存储可能分开。使用 Export JSON 独立保留单场，正式场导出含本人选择、投入及结算。Import JSON 需要兼容版本。出现 Session only 时请在关闭页面前导出。
- **单场沙盒**　首页点 Sandbox。默认 All classes（8v8），开战前拖动换位，悬停看起手和触及范围。沙盒人数取决于部署格数，20、30、40 列地图每方分别可放 80、192、320 名。Seed 影响争格与刺客暴击。普攻前摇、有效段和冷却默认随攻速同步缩放。在 Battle settings 勾选 Quick actions 可对比短动作。攻防按整点增减，移速最高 90，攻速最高每秒 60 次，召唤数量可超过 5。设置导出 v5，兼容读取 v4，阵容仍为 v2。点 Local match 返回首页，正式对局使用默认地图和职业。点 Debug 打开检查浮窗，开战后也可直接点单位。Inspect 查看移动与攻击范围，Measure step 输入步号查耗时，留空跟随当前步。Stats 查看统计，Events 按角色和类型筛选。详见[沙盒操作](design-log/007-battle-sample.md)。

## B1.2 本机联机

已安装锁定依赖时，在终端运行以下命令并保持终端开启。首次安装用上面的 `npm ci`。

```sh
cd ~/Desktop/ball-arena && npm run online
```

1. 在同一台电脑开两个浏览器窗口，分别访问 [本机测试房间](http://127.0.0.1:48113/)。各自输入昵称并点 Join room。相同浏览器的两个标签页也可独立操作。
2. 两边都看到名单后，任意一方点 Start match。倒计时 3 秒，空位由机器人补齐。开局后不能插队。单人也可开局。
3. 试一次公开期选左方、隐藏期改右方，另一页核对何时看得到选择和金额。右侧 Chat 可折叠，每条最多 160 个 UTF-16 码元，保留本局最近 30 条。两端核对结算与最终榜。
4. 暂不支持刷新恢复或接管。关掉全部测试页可释放测试房间。完局后各自返回大厅加入新局。结束测试后可在启动服务的终端按 Control+C。

**排查连接失败**　请用终端打印的完整网址打开页面。双击 `dist/online.html` 只提供启动指引。若网址无法访问，检查运行服务的终端是否仍在运行，若已退出，先保留报错，再执行上面的启动命令。

服务仅监听本机，默认端口 48113。改代码后需重新运行启动命令以加载新版本。联机不含教学、回放下载或沙盒，离线页面仍可单独使用。

## 开发与验证

| 命令 | 输出与作用 |
|---|---|
| `npm run check -- --refs` | 严格类型检查、注册表、翻译和武器能力引用者 |
| `npm run build` | 编译前检查，内嵌 CSS、英文 JSON 与模块，只生成当前版 `dist/ball-arena.html` |
| `npm run test:ui` | 快速打包，执行界面、场景图、调参和离线交互测试。使用模拟控件，不含类型检查及真实浏览器验收 |
| `npm test` | 重新构建并运行全部自动测试，包括执行 HTML 内实际打包的模块 |
| `npm run batch` | 运行当前样本与职业组合，输出含版本、完整初态、种子及逐场指标的 `dist/batch.json` |
| `npm run scale` | 四组 20v20 正反对照与刺客单挑，写入 `dist/scale.json` |
| `node --experimental-strip-types tools/match-sample.mjs 0 100` | 统计 100 局战斗规模、战果和按默认时钟估算的整局时长 |
| `node --experimental-strip-types tools/bot-sample.mjs 100` | 在同一批赛程比较投入策略和机器人行为 |
| `npm run online` | 构建联机页面并启动本机 WebSocket 服务，需安装锁定的 ws |
| `npm run preview` | 可选的本机 HTTP 预览，仅提供已构建的单一页面。离线双击不需要启动服务 |

源码见 [角色](src/content/catalog.ts)、[配置](src/content/config.ts)、[模拟步](src/simulation/battle.ts)、[场景](src/debug/scenes.ts)、[绘制](src/rendering/arena.ts)、[八场界面](src/ui/match.ts)、[沙盒界面](src/ui/main.ts)。生成目录不跟踪。渲染不参与判定。Node 的类型擦除和测试用 VM 模块会发出实验性功能提示。

[开发进度和任务索引](PROJECT_STATE.md) · [角色](design-log/characters/README.md) · [验收案例](tests/acceptance.md) · [A1 实测](tests/reports/A1.md) · [A2 实测](tests/reports/A2.md) · [A3 实测](tests/reports/A3.md)
