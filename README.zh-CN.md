# dsh-env-doctor · DeepSeek Harness 跨平台工作区环境诊断、端口探测与密钥体检插件

[English](README.md) · [简体中文](README.zh-CN.md)

为 **DeepSeek Harness (`0.2.2-rc.5+`)** 提供一键工作区诊断：并发探测工具链版本、分析项目清单与 `.gitignore` 规范、跨平台探测常用本机开发端口、扫描可能误提交的 API Key/私钥（严格脱敏仅报文件路径与行号），支持一键复制 Markdown 体检报告与零 Token 命令 `/env-doctor`、`/scan-secrets`。

## 安装

从 [Releases](https://github.com/kiive357q/dsh-env-doctor/releases) 下载 `.tgz` 后执行：

```bash
dsh plugin --profile desktop add ./dsh-env-doctor-0.1.0.tgz
```

## 开源协议

MIT © 2026 kiive357q
