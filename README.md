# ball-arena

观察阵容与站位，判断左方胜、右方胜或平局，再看自动战斗如何展开。当前提供 **本机联机、八场练习与离线回放**。局内点数仅用于本局排名。另可在同一台电脑上测试多人联机。

当前可运行内容是 A/B 验证版。空岛、正式英雄和肉鸽见[阶段 C 设计](design-log/008-demo.md)，尚未实现。进度与当前会话入口见[项目状态](PROJECT_STATE.md)。

## 运行

在仓库根目录使用 Node.js 22.16 或兼容的更新版本。

```sh
npm ci
npm run build
```

双击玩家版 `dist/ball-arena.html`，也可运行 `npm run preview`。单文件内嵌全部资源。开发者用的 `dist/developer.html` 单独保留沙盒，勿随玩家版分发。

- **首页**　首次访问直达 Betting 大厅，已有对局优先恢复。大厅和匹配页默认展示 8v8 局部战场，镜头以 45° 斜向缓移，触边反弹。浏览器本地预备下一场开局，演示无 Storm，未分胜负时到 5 分钟直接换场。齿轮里的 Lobby brightness 可调亮度（默认 35%），White background 切换纯白并停止演示。点 Edit 可换昵称和头像。浏览器允许本地存储时记住昵称、头像和教学完成状态。在离线大厅点 How to play 可体验一场不计分的 2v2，顶部按步骤操作。Exit tutorial 返回首页，完成后可用 Replay tutorial 重看。
- **八场预测**　点 Start match 后与七名机器人开始新局。前 10 秒公开意向，后 10 秒隐藏。预测区显示距锁定的总时间，锁定后倒数至开战。选 Left wins、Draw 或 Right wins，再拖动 0–100% 滑块或点 25%、50%、ALL IN。悬停滑块下的比例与金额可查命中净收益。截止自动锁定，空白、无效或 Skip 都不扣款。揭晓 3 秒，开战扣款，播放结束结算。第八场结算后可展开个人明细或点 Play again。
- **观赛**　桌面与横屏按可用宽高等比适配战场。点职业头像查类型，点单位或统计行查实例。点双方职业头像之间的 Stats 打开浮窗，切换 Damage（伤害）、Healing（有效治疗）、Taken（含防御与护盾的承伤）。拖标题移动，拖右下角调整大小，点 × 关闭。满条对应当前指标全场最高值。召唤者按合计排名，浅色斜纹为召唤物贡献，悬停看明细。召唤物也单列。悬停或聚焦技能图标可查说明。滚轮或双指缩放，拖动平移，点战场右下角的 Show full map 图标恢复完整背景。全景时向下滚动可继续浏览页面。右上角齿轮内有 Mute、Audio 和 Display。Display 中可开启 High-contrast hex grid，让六边格在战斗中持续清晰。战斗中不能暂停、加速或改选。齿轮底部的 Leave match 需确认，确认窗口不暂停时钟。
- **回放**　正式每场结算自动入库。首页点 Replays 按整局查找，或在最终榜展开个人明细点 Replay。教学不保存。沙盒结束后点 Save replay 手动保存。回放中拖动时间轴后松开跳转，Step 前进一个模拟步，Events 跳至事件前 2 秒。点单位或 Stats 查数据，My pick 看本人预测和结算。Hide UI 隐藏界面，点战场恢复。
- **保存与分享**　同一浏览器和访问地址下保存最近 7 天，收藏在容量紧张时优先保留。离线文件和本地网址的存储可能分开。使用 Export JSON 独立保留单场，正式场导出含本人选择、投入及结算。Import JSON 需要兼容版本。出现 Session only 时请在关闭页面前导出。
- **单场沙盒**　仅在开发者版首页点 Sandbox。默认 All classes（8v8），开战前拖动换位，悬停看起手和触及范围。沙盒人数取决于部署格数，18、20、30、40 列地图每方分别可放 72、80、192、320 名。Seed 影响争格与刺客暴击。普攻前摇、有效段和冷却默认随攻速同步缩放。在 Battle settings 勾选 Quick actions 可对比短动作。攻防按整点增减，移速最高 90，攻速最高每秒 60 次，召唤数量可超过 5。设置导出 v5，兼容读取 v4，阵容仍为 v2。点 Local match 返回首页，正式对局使用 18 列 × 8 行、左右各半的地图和默认职业。点 Debug 打开检查浮窗，开战后也可直接点单位。Inspect 查看移动与攻击范围，Measure step 输入步号查耗时，留空跟随当前步。Stats 查看统计，Events 按角色和类型筛选。详见[沙盒操作](design-log/007-battle-sample.md)。

## B2.2 本机联机

已安装锁定依赖时，在终端运行以下命令并保持终端开启。首次安装用上面的 `npm ci`。

```sh
cd ~/Desktop/ball-arena && npm run online
```

1. 在同一台电脑打开 Chrome 和 Safari，分别访问 [本机测试房间](http://127.0.0.1:48113/)。首次进入自动生成游客资料。右上角 Edit 可改名和头像。在 Betting 点 Play 自动匹配。同一浏览器、同一网址的标签页共享游客身份，需要允许网站存储。
2. 两个浏览器在 15 秒内先后点 Play。满 8 席或匹配到时即锁定名单，空位由机器人补齐，倒计时 3 秒后开局。匹配期间可取消，后加入者不重置时钟。单人也可开局。
3. 试一次公开期选左方、隐藏期改右方，另一页核对何时看得到选择和金额。右侧 Chat 仅折叠。点其他真人的聊天昵称或排行榜头像可屏蔽，点头像可解除。同名时按席位区分。本局八场、刷新和接管期间保留屏蔽，新局清空。每条最多 160 个 UTF-16 码元，每席最多连发 6 条，每秒恢复 1 条，不接受连续重复。房间只保留最近 30 条，屏蔽后可见条数可能更少。两端核对结算与最终榜。
4. 已开局时刷新当前页，检查自己的投入、当前阶段和聊天。另开同浏览器标签页可预览进度，点 Take over 才接管在线席位。旧页停止更新。排行榜 ◌ 表示断线，↪ 表示已退出。
5. 用齿轮菜单 Leave match 确认退出。锁定前退出撤销预测，锁定后照常结算，本局无法重返。断线窗口的 Return to lobby 只停止本页重试。重连前不会重发尚未确认的输入。
6. 开局前全员关页会取消。开局后全员关页，服务器确认无人在线后保留 60 秒重连机会，当前场照常结清，场间等待。全员主动退出也要收完本场。其他房间可继续匹配和开局。
7. 第八场结束有 10 秒选择 Play together 或 Cancel ready，准备状态对本房可见，仍可聊天。到期在线且已准备的真人同组重排，其他玩家留在旧榜，聊天只读。未离开或转入下一局的玩家在正常完局后 60 秒内可刷新查看结果。点 Back 返回大厅。结束测试后可在启动服务的终端按 Control+C。重启会丢失内存中的对局和结果。

**容量与等候**　默认最多同时 10 房，额外等候上限 32 人，最多两个并行战斗计算任务。启动时可用 `ARENA_ROOMS`、`ARENA_WAITING`、`ARENA_WORKERS` 分别调整。设 `ARENA_WAITING=0` 可关闭候排。先找能容纳整组的最早房间，无空房时开始计等候时间，10 秒后突出离线入口，60 秒后可手动重排。排队时可取消。取得名额后才开始匹配。

**计划维护**　向确认属于本项目的 Node 服务进程发送 SIGTERM，停止接纳、取消候排与尚未锁定的匹配。已锁定的比赛可继续并恢复席位，收尾后自动关闭服务。Control+C 仅用于本机立即停止。

**排查连接失败**　请用终端打印的完整网址打开页面。双击 `dist/online.html` 只提供启动指引。若网址无法访问，检查运行服务的终端是否仍在运行，若已退出，先保留报错，再执行上面的启动命令。

`npm run online` 仅监听本机，默认端口 48113。改代码后需重新运行启动命令以加载新版本。Practice 在同站点的 `/local` 开始一人七机器人八场，退出回到在线大厅。Play offline 进入本地大厅，提供教学重看和本地回放。联机回放与其余四个栏目暂未开放。服务不提供开发者构建。

### 手机与局域网测试

在可信的私人 Wi-Fi 下执行 `cd ~/Desktop/ball-arena && npm run online:lan`。Mac 和手机均打开终端打印的同一个 HTTP 地址，各自进入大厅。两端进 Betting 后相隔不到 15 秒点 Play。此模式仅绑定一个本机私有 IPv4 地址，使用独立账本和大厅。地址与端口变化后浏览器资料不互通。网络开启客户端隔离时设备可能无法互访。

- 自动选择常用物理网卡，遇到多个候选时从提示中选择 Wi-Fi 地址，执行 `ARENA_LAN_IP=实际地址 npm run online:lan`。不支持通配监听。默认端口 48113，同一账本只运行一个服务。
- 明文 HTTP 和 WebSocket，仅用临时昵称。同网设备能访问，请勿端口转发或使用公共网络。测试结束后在启动终端按 Control+C。
- 手机暂按比例缩放电脑版，左右栏常驻，聊天在右侧榜单下方。推荐横屏点大厅左上角全屏图标，也可在齿轮里点 Full screen 或 Exit full screen。浏览器不支持时查看齿轮内的提示。
- 可在网址末尾加 `#perf` 再刷新，联机战斗中每秒显示前台动画回调帧率和该窗口最长间隔。切后台重置，数据不上传。普通入口默认不显示。
- `npm run ledger -- --lan check` 只读核对局域网账本。离线压测 `node --experimental-strip-types tools/online-load.mjs full 2 8 7` 使用临时账本、模拟连接与时钟，按两间满房完整八场测量，首个种子为 7。

### 本机账目与传输

每个账本只运行一个服务进程。本机和局域网账本分开。首次启动使用 Node 内置 SQLite 创建 `.ball-arena/ledger.sqlite`，Node 22.16 会提示实验性功能。采用 WAL 模式，允许查账时继续结算。同目录的 -wal 和 -shm 文件由 SQLite 管理。账目独立于 60 秒结果页。结束满 30 天的记录在启动和每日检查时清理。重启将遗留活动局标记为中断，不恢复战斗。存储故障会停止当前局和入房，修复磁盘空间或写入权限后重新启动。请勿公开账本，内含战斗种子。

| 只读命令 | 用途 |
|---|---|
| `npm run ledger` | 最近 20 局的 ID、状态与时间 |
| `npm run ledger -- show <局ID>` | 查看指定局逐席明细并核账，将占位符替换为实际 ID |
| `npm run ledger -- check` | 核对所有保留局的阶段、金额、命中和排名，可追加单个局 ID。中断局只检查已提交部分，异常返回非零退出码 |

服务启动时预压缩网页，支持 Brotli、gzip 和原文。浏览器每次复用前校验版本，未变化时可返回 304。只有静态页面使用 HTTP 缓存。聊天平时只发新可见内容和过期行标记，重新连接、调整屏蔽或缺少基准时刷新个人可见记录。保持旧客户端的全量聊天路径。

战场增量独立于聊天。每 10 个序号内及切换阶段时刷新完整状态，缺少基准则请求重新同步。运行 `node --experimental-strip-types tools/wire.mjs` 对照种子 7 八场的逐包内容和状态消息字节数，无需监听端口。运行 `node --experimental-strip-types tools/transfer.mjs` 对照网页和聊天的传输量，先用 `npm run test:base` 生成最新页面。

### 本机负载测量

[负载脚本](tools/online-load.mjs)使用模拟连接和独立临时账本，无需启动服务，不占用测试房。一次运行只测一种配置。示例命令如下。

```sh
node --experimental-strip-types tools/online-load.mjs burst 5 8 7
node --experimental-strip-types tools/online-load.mjs stagger 10 8 7
node --experimental-strip-types tools/online-load.mjs match 5 1 7
node --experimental-strip-types tools/online-load.mjs hall 10 8 7
```

前三种模式依次为多房同时开场、每 100 毫秒启动一房、串行整局。第四种经大厅自动分房，固定每房八名模拟真人，验证首场和提前收尾核账，见 [B2 实测](tests/reports/B2.md)。参数依次为模式、房间数或整局数（1–50）、每房模拟真人席位数（1 或 8）、起始种子（默认 7）。开场模式使用真实战斗 Worker，进程内默认同时最多两个，按 `ARENA_WORKERS` 调整，其余按顺序等候。准备时间含排队。建议从少量房间开始。整局模式同步计算并加速计时，测量状态量和账本，不含公网、浏览器或 Worker 启动。结果口径见 [B1 实测](tests/reports/B1.md)。

## 开发与验证

日常改代码只跑全局基础检查和受影响的专项。每条专项命令已包含基础检查，无需再跑一次。跨模块用 `npm run test:base -- online match-ui` 组合，自动去重。参数可用组名或测试文件短名。同名时组名优先，用 `match.test.mjs` 精确选择单个文件。例：仅改重连提示用 `npm run test:base -- reconnect`。具体分组见[测试入口](tools/test.mjs)。

| 日常命令 | 覆盖范围 |
|---|---|
| `npm run test:base` | 类型、配置、引用、翻译、联机、离线和开发者构建、首访大厅、可选教学与入口隔离 |
| `npm run test:online` | 匹配、多房间、续局、维护、重连、聊天、权限、同步观赛、房间结算、任务队列及网页缓存压缩 |
| `npm run test:match` | 预测、账目、八场赛程与机器人 |
| `npm run test:ui` | 八场界面、绘制和音效。回放与沙盒已独立分组 |
| `npm run test:combat` | 战斗、职业、几何、确定性与统计 |
| `npm run test:sandbox` | 阵容、配置、沙盒编辑与检视 |
| `npm run test:replay` | 回放与战斗统计 |

打包交互测试使用模拟控件。受影响的浏览器体验另行验收。发布前或无法界定影响时才跑全套。纯文档按项目规则核对差异与链接。

### 其他命令

| 命令 | 输出与作用 |
|---|---|
| `npm run check -- --refs` | 严格类型检查、注册表、翻译和武器能力引用者 |
| `npm run build` | 编译前检查，内嵌 CSS、英文 JSON 与模块，生成玩家版 `dist/ball-arena.html` 与开发者版 `dist/developer.html` |
| `npm test` | 重新构建并运行全部自动测试，包括执行 HTML 内实际打包的模块 |
| `npm run batch` | 运行当前样本与职业组合，输出含版本、完整初态、种子及逐场指标的 `dist/batch.json` |
| `npm run scale` | 四组 20v20 正反对照与刺客单挑，写入 `dist/scale.json` |
| `node --experimental-strip-types tools/match-sample.mjs 0 100` | 统计 100 局战斗规模、战果和按默认时钟估算的整局时长 |
| `node --experimental-strip-types tools/bot-sample.mjs 100` | 在同一批赛程比较投入策略和机器人行为 |
| `npm run online` | 构建联机页面并启动本机 WebSocket 服务，需安装锁定的 ws |
| `npm run preview` | 可选的本机 HTTP 预览，仅提供已构建的单一页面。离线双击不需要启动服务 |

源码见 [角色](src/content/catalog.ts)、[配置](src/content/config.ts)、[模拟步](src/simulation/battle.ts)、[场景](src/debug/scenes.ts)、[绘制](src/rendering/arena.ts)、[八场界面](src/ui/match.ts)、[沙盒界面](src/ui/main.ts)。生成目录不跟踪。渲染不参与判定。Node 的类型擦除和测试用 VM 模块会发出实验性功能提示。

[开发进度和任务索引](PROJECT_STATE.md) · [角色](design-log/characters/README.md) · [验收案例](tests/acceptance.md) · [A1 实测](tests/reports/A1.md) · [A2 实测](tests/reports/A2.md) · [A3 实测](tests/reports/A3.md)
