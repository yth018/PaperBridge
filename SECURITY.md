# 安全与隐私 · Security

## 私下报告

请用 GitHub 的 [Report a vulnerability](https://github.com/yth018/PaperBridge/security/advisories/new) 私下提交安全问题。请勿在公开 Issue、拉取请求或评论中放置漏洞细节。请提供受影响版本、系统和浏览器、复现步骤、预期与实际结果。复现材料请用合成数据，移除文件名、传输码、进度文件、密码和个人信息。

当前维护版本是 [2.2](https://github.com/yth018/PaperBridge/releases/latest)。历史版本用于兼容性验证。常规使用问题可查阅[使用指南](docs/GUIDE.md)或提交[普通问题](https://github.com/yth018/PaperBridge/issues/new/choose)。

## 数据会去哪里

| 内容 | 处理方式 |
| --- | --- |
| 文件、剪贴板与相机 | 离线页面在本地编码和识别，内容安全策略设置了 `connect-src 'none'`。剪贴板读取由用户操作触发。调用系统分享后，数据由所选应用处理。 |
| 屏幕与截图 | 足够多的未加密码图或分片可以还原原文。请留意旁观者、录屏、截屏、屏幕共享和同步到云端的相册。 |
| 密码加密 | 可选。使用浏览器 Web Crypto 的 PBKDF2-SHA-256 和 AES-256-GCM 保护文件名与内容。分片仍可透露传输长度、任务标识等信息。请使用独立长密码，通过其他渠道告知接收方。 |
| 校验与保存 | SHA-256 用于检查传输包的完整性，不能验证发送者身份。还原后保存的文件不会自动附加传输密码。请仅打开可信文件。 |
| 任务、进度和偏好 | 默认使用 IndexedDB 暂存未完成分片。运行中或下次打开时清理超过 24 小时无更新的进度。可在接收设置里关闭自动保存并清理旧记录。偏好、导出的 `.pbs` / `.pbr`、已下载文件以及浏览器或系统备份需要单独管理。 |

接收表格时，直接粘贴原文或导入 TSV 可能让办公软件自动转换编号或执行公式。对于来源明确、需要保留文本的表格，优先选「另存为 Excel」，该导出功能会把每个单元格写为文字。直接传入的工作簿保持原样。

仅在设备持有人及相关规则允许时使用纸桥。当前测试包含合成数据、浏览器和虚拟相机，未进行独立安全审计。

## Reporting in English

Please use [GitHub private vulnerability reporting](https://github.com/yth018/PaperBridge/security/advisories/new) for security issues affecting the current 2.2 release. Include the version, environment, expected behavior, observed result and minimal steps using synthetic data. Keep private documents, screenshots of real transfers, task files, progress and passwords out of reports.

Unencrypted frames can reveal the entire file. Optional password encryption protects file names and content, while length and task identifiers may remain visible. The SHA-256 check cannot authenticate the sender. Local progress, copied text, downloads and shared files can outlive a browser session. Clear them on shared devices. Only transport data you have permission to share.
