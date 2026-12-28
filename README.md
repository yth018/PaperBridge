<div align="center">
  <img src="docs/assets/mark.svg" width="72" height="72" alt="">
  <h1>纸桥 · PaperBridge</h1>
  <p><strong>用屏幕发，用镜头收。两台设备离线传文件，只需要同一个 HTML。</strong></p>
  <p>
    <a href="https://github.com/yth018/PaperBridge/releases/latest"><img alt="最新版本" src="https://img.shields.io/github/v/release/yth018/PaperBridge?label=release&amp;color=2559e8"></a>
    <a href="https://github.com/yth018/PaperBridge/actions/workflows/ci.yml"><img alt="构建与测试" src="https://github.com/yth018/PaperBridge/actions/workflows/ci.yml/badge.svg?branch=main"></a>
    <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-08795f"></a>
  </p>
  <p>
    <a href="https://github.com/yth018/PaperBridge/releases/download/v2.2.0/PaperBridge-v2.2.zip"><strong>下载 ZIP</strong></a> ·
    <a href="https://github.com/yth018/PaperBridge/releases/download/v2.2.0/PaperBridge-v2.2.html">下载单文件 HTML</a> ·
    <a href="docs/GUIDE.md">使用指南</a> ·
    <a href="README.en.md">English</a>
  </p>
</div>

![电脑显示四格文件码，手机已校验并还原同一份周末露营清单](docs/assets/transfer.png)

电脑上的表格想带到手机上，两台设备又没有共同网络？把单元格粘到纸桥，电脑会把内容编成一组连续播放的二维码。手机用纸桥扫码，在本地拼回表格，还能另存为 Excel。传 PDF、压缩包或一段文字也是同样的过程。

纸桥不需要账号、服务器、蓝牙或局域网。**两端都要先拿到 HTML**，然后可以断网使用。请只传输获准交换的内容。

## 第一次传文件

1. **两端打开纸桥。** 下载上方 ZIP，解压后用浏览器打开 `PaperBridge-v2.2.html`。也可以直接下载 HTML。GitHub 的 `Source code` 压缩包供开发者使用。
2. **电脑选内容。** 在「发送文件」里选择文件，或切到「纯文字」「Excel 区域」粘贴内容。第一次建议用小文件和默认参数。需要加密时，在生成文件码前设置密码。
3. **手机扫码。** 在纸桥内点「接收文件 → 开启摄像头」，让整个码区和四周色块入镜。电脑点「开始播放」。系统相机和普通扫码软件无法还原纸桥文件。
4. **校验后保存。** 收齐后按提示解密，看到「SHA-256 校验通过」再保存。通道是单向的，接收完成后记得在电脑上暂停。

<details>
<summary><strong>只有一台设备？用一张示例图试收</strong></summary>

保存下面的[示例原图](https://raw.githubusercontent.com/yth018/PaperBridge/v2.2.0/docs/assets/hello.png)，在纸桥里点「接收文件 → 导入图片」并选中它。如果有另一块屏幕，也可以用纸桥对准图案扫码。

<p align="center"><img src="docs/assets/hello.png" width="404" alt="纸桥示例码，内容为中英文问候语"></p>

收到后应显示两行文字，可以复制，也可以保存为 TXT。此图只包含这两行文字。

```text
你好，纸桥！
Hello, PaperBridge!
```

[查看示例码的离线回归测试](tests/browser-demo.cjs)
</details>

## 能传什么

| 想做的事 | 操作和限制 |
| --- | --- |
| 带走一份文档 | 支持 PDF、Word、Excel、CSV、TXT、WPS 等[文件格式](docs/GUIDE.md#批量发送与压缩包)。单文件上限 **64 MiB**。 |
| 一次发多份文件 | 最多 100 份。原文件合计和生成的 ZIP 都不能超过 64 MiB。接收后可以整包或逐份保存。 |
| 复制一段文字 | 在发送页按 `Ctrl+V` 或 `⌘V`，核对内容后再生成。编辑区上限 4 MiB，支持 UTF-8。 |
| 只传表格的一部分 | 粘贴最多 10 万个单元格。另存为 XLSX 时各格按文字写入，适合保留前导零和长编号。要保留公式和样式，请传原工作簿。 |
| 中途离开，稍后继续 | 发送端保存 `.pbs` 任务，接收端导出 `.pbr` 进度。用原任务继续播放，已收到的分片可以复用。 |

[发送首页](docs/v2.2/send.png) · [粘贴表格](docs/v2.2/table.png) · [手机接收](docs/v2.2/table-received.png) · [参数推荐](docs/v2.2/recommend.png) · [扫码检测](docs/v2.2/quick.png)

## 使用前值得了解

- **画面也能携带文件。** 能拍到足够多二维码的人可能还原未加密内容。敏感文件请启用密码加密，另行传递密码，妥善保管截图、任务和进度。校验只能检查内容是否完整，无法确认发送者身份。[安全说明](SECURITY.md)
- **速度取决于拍摄条件。** 先试「快速检测扫码效果」。遇到漏扫，先避开反光、调好对焦，再降低密度或屏速。大文件需要持续拍摄，64 MiB 是容量上限。实测方法和设备限制见[验证记录](docs/validation-2.2.md)。
- **需要能运行本地网页的浏览器。** 文件管理器的预览窗口可能无法执行脚本。相机权限受限时可导入完整码图。[打开方式和常见问题](docs/GUIDE.md#常见问题)

## 开发与参与

构建只用 Python 3 标准库。运行核心测试还需要 Node.js 24 和 POSIX shell。

```sh
git clone https://github.com/yth018/PaperBridge.git
cd PaperBridge
python3 scripts/build.py
sh scripts/check.sh
```

构建会在根目录生成 HTML、单文件 ZIP 和 `SHA256SUMS`。源码在 [src/](src/)，历史成品用于[兼容性测试](releases/README.md)。浏览器测试和修改指南见 [CONTRIBUTING.md](CONTRIBUTING.md)。

[版本记录](CHANGELOG.md) · [报告问题或建议](https://github.com/yth018/PaperBridge/issues/new/choose) · [私下报告安全问题](SECURITY.md) · [校验下载](docs/GUIDE.md#校验下载)

## 许可

纸桥原创代码采用 [MIT 许可](LICENSE)。二维码编码与解码使用 qrcode、dijkstrajs 和经过修改的 jsQR，感谢这些项目的作者与贡献者。各组件保留[原有许可和署名](THIRD_PARTY_NOTICES.md)。
