# 教师电脑密码重置提醒

独立的 Edge / Chrome 本地扩展，仅监听 http://localhost:3001/teacher/ 已登录教师页现有的密码审批数量。不会增加服务器轮询；不会读取密码、姓名或学生页面；不审批、不修改数据。只通知新待办，800ms 汇总连续变化，同一通知替换而非堆积，点击打开审批；角标保留未处理数量。多个教师标签页只选一个消息源。

安装（教师电脑）：打开 edge://extensions/ 或 chrome://extensions/，开启开发人员模式，选择“加载解压缩的扩展”，指向本目录。刷新已登录宠物教师页。点击扩展图标试发通知；Windows 设置→系统→通知中需允许对应浏览器的通知。请保持教师页打开，最小化或切换标签不影响；退出浏览器或关闭教师页则停止接收。卸载扩展即完全移除，不修改线上平台。

版本为 manifest.json 内的1.0.0，独立于服务端2.5.0；不发布到 部署服务器。

测试：在仓库根目录运行 "node --test tests/teacher-reset-notifier.test.js" 和 "node tests/teacher-reset-notifier-browser.cjs"；后者启动独立临时 Chrome、模拟页面，验证系统通知 API 登记和学生端隔离，退出即清理测试环境。Windows 实际可见弹窗需安装后点击扩展图标确认。

默认仅匹配教师机本地 localhost:3001。如确有需要在另一台教师电脑使用，请将 manifest.json、content.js、worker.js 中的 localhost / 端口一致地改为你有权管理的服务器地址，重新加载扩展。不要放宽到所有网站。
