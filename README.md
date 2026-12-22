# Jcode Lens for Paseo

A community plugin that turns [Jcode](https://github.com/1jehuang/jcode) activity into expandable rows inside the [Paseo](https://github.com/getpaseo/paseo) chat timeline.

[简体中文](#简体中文) · [Data access and limitations](OVERVIEW.md)

![A Jcode plan with completed, active and pending tasks above background build events](assets/timeline.png)

## Install from GitHub

Use Paseo 0.20.2 or newer with Jcode already connected through ACP. Review the source before installing. Paseo plugins run as trusted code.

```sh
paseo plugin add git:jinclaudio/paseo-jcode-lens --ref v1.0.0
paseo plugin ls acp-jcode
```

Open a Jcode conversation and expand a **Plan** row. Select **Show raw JSON** to inspect the original payload. Background rows reveal the original notification, including any log excerpt supplied by Jcode. Consecutive progress events are grouped only within one message. Ordinary messages and code diffs stay with your current renderer.

The plugin ID is `acp-jcode`. If you already have the local development version installed, use only one source at a time. To turn it off, run `paseo plugin disable acp-jcode`.

## Development

Use Node.js 24 and run these commands from the repository root.

```sh
npm ci --ignore-scripts
npm run typecheck
npm test
paseo plugin install "$PWD"
```

After editing, run `paseo plugin reload acp-jcode`. The screenshots show the plugin component rendered with sample data. This project is independent of the Jcode and Paseo maintainers.

## 简体中文

Jcode Lens 在 Paseo 对话中将 Jcode 计划显示为清单，突出当前任务、后台进度和失败原因。点击任务可查看原始通知，展开计划后可单独查看原始 JSON。

![计划清单与后台任务示例](assets/timeline-zh.png)

先在 Paseo 中通过 ACP 接入 Jcode，再按上方命令安装。界面跟随 Paseo 的语言设置。[功能、数据访问及限制](OVERVIEW.zh-CN.md)。
