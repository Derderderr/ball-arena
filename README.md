# ball-arena

观察阵容与站位，判断左方胜、右方胜或平局，再看自动战斗如何展开。当前可玩的是 **A1 本地单场沙盒**。八场预测、点数和联机尚未实现。

## 运行

在仓库根目录使用 Node.js 22.16 或兼容的更新版本。

```sh
npm ci
npm run build
```

打开 `dist/ball-arena.html`，或运行 `npm run preview`。构建只需 TypeScript 开发依赖，HTML 内嵌资源。先试 Backline dive，看刺客能否越过前排，再拖动站位、重开对比。详见[沙盒操作](design-log/007-battle-sample.md)。

默认加载 All classes（8v8）。开战前拖动换位，悬停查看起手范围和近战触及上限。Seed 影响争格与刺客暴击。设置 v4、阵容 v2 只读写当前格式。详见[战斗规则](design-log/002-combat-system.md)和[验收报告](tests/reports/A1.md)。

## 开发与验证

| 命令 | 输出与作用 |
|---|---|
| `npm run check -- --refs` | 严格类型检查、注册表、翻译和武器能力引用者 |
| `npm run build` | 编译前检查，内嵌 CSS、英文 JSON 与模块，只生成当前版 `dist/ball-arena.html` |
| `npm run test:ui` | 快速打包，执行界面、场景图、调参和离线交互测试。使用模拟控件，不含类型检查及真实浏览器验收 |
| `npm test` | 重新构建并运行全部自动测试，包括执行 HTML 内实际打包的模块 |
| `npm run batch` | 运行当前样本与职业组合，输出含版本、完整初态、种子及逐场指标的 `dist/batch.json` |
| `npm run scale` | 四组 20v20 正反对照与刺客单挑，写入 `dist/scale.json` |
| `npm run preview` | 可选的本机 HTTP 预览，仅提供已构建的单一页面。离线双击不需要启动服务 |

源码见 [角色](src/content/catalog.ts)、[配置](src/content/config.ts)、[模拟步](src/simulation/battle.ts)、[场景](src/debug/scenes.ts)、[绘制](src/rendering/arena.ts)、[界面](src/ui/main.ts)。生成目录不跟踪。渲染不参与判定。Node 的类型擦除和测试用 VM 模块会发出实验性功能提示。

[开发进度和任务索引](PROJECT_STATE.md) · [角色](design-log/characters/README.md) · [验收案例](tests/acceptance.md) · [A1 实测](tests/reports/A1.md)
