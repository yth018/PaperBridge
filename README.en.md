<div align="center">
  <img src="docs/assets/mark.svg" width="72" height="72" alt="">
  <h1>PaperBridge · 纸桥</h1>
  <p><strong>Send files from a screen to a camera. One offline HTML file on both devices.</strong></p>
  <p>
    <a href="https://github.com/yth018/PaperBridge/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/yth018/PaperBridge?label=release&amp;color=2559e8"></a>
    <a href="https://github.com/yth018/PaperBridge/actions/workflows/ci.yml"><img alt="Build and test" src="https://github.com/yth018/PaperBridge/actions/workflows/ci.yml/badge.svg?branch=main"></a>
    <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-08795f"></a>
  </p>
  <p>
    <a href="https://github.com/yth018/PaperBridge/releases/download/v2.2.0/PaperBridge-v2.2.zip"><strong>Download ZIP</strong></a> ·
    <a href="https://github.com/yth018/PaperBridge/releases/download/v2.2.0/PaperBridge-v2.2.html">Standalone HTML</a> ·
    <a href="https://github.com/yth018/PaperBridge/releases/download/v2.2.0/SHA256SUMS">SHA-256 checksums</a> ·
    <a href="README.md">简体中文</a>
  </p>
</div>

![A desktop displays four codes. A phone shows the same camping checklist after verification.](docs/assets/transfer.png)

PaperBridge breaks a document, a piece of text or a spreadsheet selection into a sequence of QR codes. A second browser reads them through its camera and reassembles the content locally. Once both devices have the HTML file, they can work without a shared network, a server or an account.

**The interface is in Simplified Chinese.** This guide pairs the main controls with their English meanings.

## Send your first file

1. Download the ZIP and extract `PaperBridge-v2.2.html` on both devices. Open it in a browser that can run local JavaScript. A file preview may only show a static page. The GitHub source archives are for development.
2. On the sender, choose **发送文件** (Send). Select a small PDF, or open **纯文字** (Text) or **Excel 区域** (Spreadsheet range) and paste a sample. For sensitive files, enable **密码加密** (Password encryption) before generating the codes.
3. On the receiver, select **接收文件** (Receive) → **开启摄像头** (Start camera). Use the scanner inside PaperBridge. Keep all corner markers in frame. Click **开始播放** (Play) on the sender.
4. Enter the password if prompted. Wait for **SHA-256 校验通过** (Checksum verified) and select **保存文件** (Save). Stop playback manually. The sender gets no feedback from the camera.

<details>
<summary><strong>Try it on a single device</strong></summary>

Save the [original sample image](https://raw.githubusercontent.com/yth018/PaperBridge/v2.2.0/docs/assets/hello.png). Open **接收文件** (Receive) → **导入图片** (Import image) and pick the PNG. You can also scan it from another screen with PaperBridge.

<p align="center"><img src="docs/assets/hello.png" width="404" alt="A PaperBridge sample containing a two-line greeting"></p>

The result is a UTF-8 text file containing exactly these two lines.

```text
你好，纸桥！
Hello, PaperBridge!
```

[How the sample is tested](tests/browser-demo.cjs)
</details>

## Choosing what to send

| Input | What the receiver gets |
| --- | --- |
| A supported document or archive | The original file, up to 64 MiB. Supported formats include PDF, DOCX, XLSX, CSV, TXT, ODS, ODT, ZIP, 7Z and TAR. |
| Up to 100 non-empty files | A ZIP or individual files. Both the input total and the resulting archive must fit within 64 MiB. |
| Plain text | Copy or download a UTF-8 TXT file. The editor accepts up to 4 MiB. |
| Spreadsheet cells | Copy, save TSV or export XLSX with text cells. Up to 100,000 cells. Send the original workbook to keep formulas and formatting. |

If you need to pause, save the sender's `.pbs` task and export the receiver's `.pbr` progress. Reload the same task to resume. Re-encrypting a file creates a different task.

## Practical limits and privacy

- Anyone who records enough unencrypted frames may reconstruct the contents. Use a strong password for sensitive transfers and share it separately. Protect screenshots, tasks and progress files. The receiver can cache unfinished tasks in IndexedDB. Saved output files are outside that cache.
- A checksum verifies integrity. It cannot establish who sent a file. Only transfer material you are allowed to share and only open files from trusted sources. See the [security policy](SECURITY.md).
- For difficult scans, reduce glare, focus the camera and lower the code density or playback speed. The file size limit is independent of throughput. [Test results](docs/validation-2.2.md) use synthetic inputs and a virtual camera. Physical device performance varies.

## Build and test

The build uses the Python 3 standard library. Core tests also need Node.js 24 and a POSIX shell. Playwright is only used for browser tests.

```sh
git clone https://github.com/yth018/PaperBridge.git
cd PaperBridge
python3 scripts/build.py
sh scripts/check.sh
```

To verify a release on macOS, download `SHA256SUMS` and both release files to the same directory and run `shasum -a 256 -c SHA256SUMS`. On Linux, run `sha256sum -c SHA256SUMS`.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [Open an issue](https://github.com/yth018/PaperBridge/issues/new/choose) · [Full guide in Chinese](docs/GUIDE.md)

Original PaperBridge code is available under the [MIT License](LICENSE). Bundled qrcode, dijkstrajs and modified jsQR retain their [respective licenses](THIRD_PARTY_NOTICES.md).
