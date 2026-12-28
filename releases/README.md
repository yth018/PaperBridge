# 历史版本与兼容性测试

普通用户请下载 [GitHub Releases 中的当前版本](https://github.com/yth018/PaperBridge/releases/latest)。这里保存早期版本的原始文件，供回归测试使用。构建脚本不会改写它们。

| 版本 | 用途 |
| --- | --- |
| [1.9.4](v1.9.4/) | 旧文档协议、任务和进度兼容性。WebKit 发送端使用单码。 |
| [2.0](v2.0/) | 旧版文档互传和界面回归。[验证记录](../docs/v2.0/validation.md) |
| [2.1](v2.1/) | 批量归档、传输速度和接收内存对照。[验证记录](../docs/validation-2.1.md) |

这些文件保留各自内嵌的第三方声明和历史字节。纸桥对 jsQR 的修改以及各组件的来源见[第三方说明](../THIRD_PARTY_NOTICES.md)。原件校验值见 [docs/SHA256SUMS](../docs/SHA256SUMS)。

新版本从 [src/](../src/) 构建，发布产物随 GitHub Release 分发。
