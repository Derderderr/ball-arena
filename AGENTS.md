# 项目规则

## 会话开始
按顺序读：
1. PROJECT_STATE.md 顶部摘要区
2. DECISIONS.md
3. 相关的 design-log/ 文件
4. git log --oneline -10

## 会话结束
1. 更新 PROJECT_STATE.md 的「当前焦点」「下一步」「已完成」
2. 如有新决策，追加到 DECISIONS.md
3. 提醒我 commit

## 禁止
- 不修改 DECISIONS.md 中标记为「已拍板」的条目
- 认为需要推翻某条决策时，先问我
- 探索性功能先产出 design-log/00X-*.md，我批准后再实现

## 语言
- md 文件用中文
- 代码标识符、JSON key、commit message 前缀用英文
- UI 字符串走 i18n JSON，源语言英文
