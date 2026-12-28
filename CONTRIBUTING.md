# 参与纸桥 · Contributing

欢迎反馈使用问题、补充设备实测、改进文档或提交代码。请遵守[社区行为准则](CODE_OF_CONDUCT.md)。涉及安全的问题请按[安全说明](SECURITY.md)私下报告。

## 反馈问题

请到 [Issues](https://github.com/yth018/PaperBridge/issues/new/choose) 选择问题或建议模板。描述收发两端的版本、系统、浏览器、打开 HTML 的方式、文件类型和大小。遇到扫码问题时，补充密度、屏速、单码或四码、相机档位和页面显示的报错。

请用虚构文件重现。截图和进度文件本身可能携带原始内容。请勿上传工作资料、真实二维码、`.pbs`、`.pbr`、密码或带有个人信息的日志。

## 本地验证

构建仅使用 Python 3 标准库。建议使用 Python 3.10 及以上版本、Node.js 24 和 POSIX shell。Windows 可以通过 WSL 运行以下命令。

```sh
git clone https://github.com/yth018/PaperBridge.git
cd PaperBridge
python3 scripts/build.py
sh scripts/check.sh
```

- 构建在根目录生成 `PaperBridge-v2.2.html`、`PaperBridge-v2.2.zip` 和 `SHA256SUMS`。ZIP 只有同一份 HTML。请修改 `src/`，不要手工编辑或提交生成物。
- 核心测试会重新构建，核对历史基线、打包字节、离线策略和内嵌许可。还会测试分片丢失与补齐、压缩加密、64 MiB 边界、剪贴板与表格、内存、调参、WebAssembly 与 JavaScript 回退，以及 1.9.4、2.0、2.1 双向传输。
- 根目录校验值对应这次构建。[docs/SHA256SUMS](docs/SHA256SUMS) 记录实际归档的发行文件。不同压缩库可能生成字节不同的 ZIP，请同时比对解压后的 HTML。

### 浏览器回归

Playwright 是开发依赖。安装依赖和浏览器时需要联网，纸桥运行时不需要。Linux 上如缺少系统库，可在安装浏览器时加入 `--with-deps`。

```sh
python3 scripts/build.py
npm ci --ignore-scripts
npx --no-install playwright install chromium webkit
for engine in chromium webkit; do
  ENGINE="$engine" npm run test:browser
  ENGINE="$engine" MIB=64 npm run test:large
done
```

`test:browser` 运行页面交互、批量归档、剪贴板、参数调整和[首页示例码](docs/assets/hello.png)回读测试。`test:large` 使用真实首尾码图，中间用合成进度文件验证导入、合并、立即刷新、解密、下载和缓存清理。测试会阻止外部网页请求，不读取实体摄像头。如果本机已有 Chromium 系浏览器，可用 `PB_CHROMIUM` 指定可执行文件。`PB_WORK` 可指向已存在的临时目录，用来保留合成截图或读数。

在 Linux 的 Playwright WebKit 中，WPE 和 GTK 的 canvas.captureStream() 都曾返回活动流，但独立播放器和纸桥均未获得画面。因此该环境的快速检测测试将 1080p 画布帧直接送入取图环节，保留定位、空白重测、双层解码和文件字节检查。Chromium 和 macOS WebKit 仍验证原生画布视频流。可用 `PB_DIRECT_FRAMES=1 ONLY=quick node tests/browser-v21.cjs` 单独验证直接送帧。

重新生成示例码时，运行 `node tests/browser-demo.cjs --generate`，再在两个引擎中运行 `node tests/browser-demo.cjs`。常规测试只读取仓库中的样例。

### 性能与实机

```sh
PAIRS=5 node tests/bench.cjs
LOOP_MIB=64 node tests/bench.cjs
```

第一条命令在预热后交替比较 2.1 与 2.2 的同一测试包。第二条只测一次完整的 64 MiB 加密传输，连续播放并逐字节检查下载结果。两条命令都把 Chromium 中的发送画布当作虚拟相机。运行时间取决于硬件和当前负载。请将这类读数与真机测试分开报告。

实机测试请保持显示器、距离、亮度、摄像头和参数一致，记录任务大小、首次识别至收齐的时间、漏扫与最终校验结果。涉及系统保存或分享时，请检查目标位置是否真的收到文件。

## 代码位置

| 模块 | 职责 |
| --- | --- |
| [template.html](src/template.html)、[styles.css](src/styles.css) | 页面结构、样式、离线策略与依赖许可 |
| [lib.js](src/lib.js) | 二维码、画面定位、分片、纠错、压缩和传输协议 |
| [app.js](src/app.js)、[workspace.js](src/workspace.js) | 播放、相机、后台线程和页面状态 |
| [tasks.js](src/tasks.js)、[preferences.js](src/preferences.js) | 接收进度、IndexedDB 与偏好 |
| [archives.js](src/archives.js)、[batches.js](src/batches.js)、[clips.js](src/clips.js) | 归档、批量文件、剪贴板和表格 |
| [quality.js](src/quality.js)、[tuning.js](src/tuning.js) | 识别观测、参数推荐与调速 |
| [scripts/](scripts/)、[tests/](tests/) | 构建、核心回归和浏览器验证 |

构建脚本按固定顺序内联模块。后台线程从同一份脚本中提取编码和识别代码。调整 `const QR=`、`webpackUniversalModuleDefinition`、`const Optic=` 或 `const Relay=` 边界时，请同时检查线程行为和兼容性测试。修改第三方代码时请同步更新[许可和修改说明](THIRD_PARTY_NOTICES.md)。

## 提交改动

从最新的 `main` 新建分支，让每个拉取请求聚焦一个问题。说明改动原因、验证命令、测试环境与未覆盖的范围。修改协议或缓存时请交代旧任务的行为。界面截图请用合成数据。提交前检查 `git diff --cached`，避免带入个人资料、系统文件和测试下载。

## English quick start

Bug reports, device results and documentation fixes are welcome. Use [the issue forms](https://github.com/yth018/PaperBridge/issues/new/choose) and synthetic inputs. Keep real QR frames, progress files, tasks and passwords private. Report security concerns [privately](SECURITY.md).

Edit the source under `src/`. Run `python3 scripts/build.py` and `sh scripts/check.sh` with Python 3 and Node.js 24. The browser commands above install the pinned Playwright dependency and exercise Chromium and WebKit. Keep pull requests focused, include test results and clearly distinguish virtual camera runs from physical device tests.
