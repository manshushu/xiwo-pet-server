# 西沃智慧宠物 · 班级双端交互激励系统 (`xiwo-pet-server`)

面向机房有线局域网的班级双端交互系统，基于 Node.js + Express + `ws` + `express-session`，无外部数据库，所有运行时数据保存在本地 `data/` 目录。

## 核心目录与文件
- `src/server.js`：服务入口，默认监听 `3001`（支持 `PORT` 环境变量或 `data/config.json`），挂载 `/student`、`/teacher`、`/shared` 与 `/api/{auth,teacher,student,outfits,internal}`。
- `src/routes/`：接口路由，含 `auth.js`、`student.js`（挂载 `student/{profile-social,pet-care,cosmetics-shop,wardrobe-gacha}.js`）、`teacher.js`、`outfits.js`、`training.js`、`internal.js`。
- `src/services/`：核心业务层，含 `json-storage.js`（原子落盘与防抖合并）、`data-store.js`（及 `store/{pet-defaults,log-store,seat-trust,permissions-store}.js`）、`score-helper.js`、`ranking-helper.js`、`recovery-helper.js`、`security-helper.js`、`ai-review.js`、`decay.js`、`pwd-reset-queue.js`、`action-limiter.js`。
- `src/ws/`：`ws-server.js` 与 `broadcaster.js`，负责大屏与学生端实时状态广播。
- `src/public/`：前端静态资源，分 `student/`（`student-{core,courtyard,wardrobe,editor,social}.js`）、`teacher/`（`teacher-{core,classroom,audit,approvals}.js`）、`shared/`（`pet-renderer*.js`）。
- `data/`：真实运行数据（`students.json`、`roster.json`、`outfits.json`、`config.json`、`permissions.json`、`logs.json`、`classes/*.json`）。
- `scripts/`：控制台、保活服务、升级部署与打包脚本（`console.ps1`、`upgrade_deploy.ps1`、`build_update_pack.ps1`、`ConsoleLauncher.cs`、`UpgradeLauncher.cs`）。

- `tools/teacher-reset-notifier/`：独立教师电脑 Edge/Chrome 扩展，只读密码重置待审批角标，使用浏览器系统通知；不随服务器发布，不修改学生端或生产数据。

- `src/services/homework-reward-ledger.js`：按班级、学号、日期区分作业奖励；兼容旧日志班级切换记录，月归档仅每日首次加载，避免跨班误判重复。

- `scripts/reconcile-homework-rewards.js`：依据历史作业评级、班级切换及奖励日志核对跨班漏发；仅对隔离暂存数据执行补发，重复运行不重复发放。

- `src/services/student-growth-history.js` 与 `src/routes/student/growth-history.js`：按当前班级、登录身份、历史班级标签和切换日志生成成长史；同日作业奖励只统计一次，不推测历史升级日期。学生端 `student-growth.js/css` 沿用足迹弹窗，可离线生成 PNG 成长卡。

- `src/routes/teacher-student-preview.js`：仅教师会话/有效教师令牌可读取当前班指定学生的白名单宠物信息和成长史；班级切换时拒绝旧链接。教师端 `student-preview-entry.js/css` 只增强原网格，`student-preview.html`、`student-preview.js/css` 独立只读页，管理操作回到已有教师管理弹窗。

- `src/routes/adventure.js`、`src/services/adventure-map.js`、`src/services/adventure-rewards.js`：独立探险地图生成、Scratch验证、签名地图凭据、按班级和学生每天首胜15课堂币；原训练题库不变，所有区域地图必须经现有引擎验证有解。学生端 `adventure.html` 和 `adventure-*.mjs/css` 分工实现地图、积木舞台及渲染，沿用编程挑战入口。数据存储只新增独立原子进度快照方法和私有字段脱敏。

- `src/services/recovery-device-proof.js`：密码重置设备凭证，经过个人密码验证或人工批准完成重置才签发；共享IP只作辅助记录。重复设备码、无凭证、换机必须人工审批；凭证摘要不返回客户端。测试使用临时数据，不修改生产学生绑定。

## 常用命令
- 启动服务：`npm start`（或 `node src/server.js`）。
- 本地访问：教师大屏 `http://localhost:3001/teacher`，学生端 `http://localhost:3001/student`。
- 运行测试：`npm test`（或 `node --test tests/*.test.js`）。
- 打包升级包：执行 `scripts/build_update_pack.ps1`，产物输出至 `dist_update/`。

## 关键约束与避坑
- **严禁修改、清空或覆盖 `data/` 下的真实班级与学生数据**；测试验证使用临时副本或模拟请求。
- **机房完全离线**：前端禁止引入任何外网 CDN 资源。
- **控制读取范围**：检索和阅读代码时跳过 `dist_update/` 历史升级包目录；`src/routes/student.js`（约 48KB）和 `src/services/data-store.js`（约 37KB）先按关键词定位行号再局部读取，不要整文件通读。
- **Windows 部署脚本规范**：改动 `.bat` 须保持纯 ASCII、CRLF 换行且首行 `cd /d "%~dp0"`；`.ps1` 须为 UTF-8 with BOM + CRLF。
- **核心逻辑改动必须补测试**：修改积分、金币结算、冷却防刷等核心逻辑（如 `src/services/score-helper.js`、`action-limiter.js`、`decay.js` 等）时，必须在 `tests/` 补充或更新基于 `node:test` 的自动化测试并验证通过后再提交。
- **版本号只以 `package.json` 为准**：不要在 `VERSION`、界面或文档里各自手写维护多份版本号，需要展示或打包时统一读取 `package.json`。
