# Third-party notices · 第三方组件

PaperBridge is distributed as a single offline HTML document. The [MIT license](LICENSE) at the root covers original PaperBridge work. The components below retain their own terms and attribution. Their full license texts are included at the end of [src/template.html](src/template.html) and in the generated HTML, including the copy inside the download ZIP.

纸桥离线运行所需的代码都随 HTML 分发。仓库根目录的 MIT 许可适用于纸桥原创部分。以下第三方代码保留各自的许可与署名，完整许可文本随源代码模板和发行文件一同提供。

| Component | License and attribution | Use in PaperBridge |
| --- | --- | --- |
| [qrcode 1.5.4](https://github.com/soldair/node-qrcode) | [MIT](https://github.com/soldair/node-qrcode/blob/master/license) · Ryan Day, 2012. The source also credits Ryan Day, 2011 and Kazuhiko Arase, 2009. | The encoder core and its local module loader build QR matrices from binary packets. |
| [dijkstrajs 1.0.3](https://github.com/tcort/dijkstrajs) | [MIT](https://github.com/tcort/dijkstrajs/blob/master/LICENSE.md) · Wyatt Baldwin, 2008. | Bundled path-finding routines used by the QR encoder. |
| [jsQR](https://github.com/cozmo/jsQR) | [Apache License 2.0](https://github.com/cozmo/jsQR/blob/master/LICENSE) · the jsQR contributors. | QR decoding, including modifications described below. |

## Modifications

[The bundled source](src/lib.js) includes a **modified version of jsQR**. PaperBridge adds a direct grid reader, caches decoding routes for supported layouts, and adds fast paths for unpacking and error correction with WebAssembly and a JavaScript fallback. PaperBridge also exposes decoder counters to the scanning UI. The original jsQR project does not maintain these changes. These notices also apply to the historical HTML copies under [releases/](releases/).

[Playwright](https://github.com/microsoft/playwright) and its dependencies are used only for development and testing. They are not bundled with the offline tool.

QR Code is a registered trademark of DENSO WAVE INCORPORATED.
