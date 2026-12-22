# Jcode for Paseo

在聊天里直接查看 Jcode 后台任务、进度、错误、任务计划和子代理。点击状态行展开并复制原始消息。完整命令输出以 Jcode 实际提供的内容为准。

插件仅在客户端渲染，不写入会话，不连接外部服务。按同一条消息中连续出现的任务 ID 合并进度。Paseo 按插件 ID 排序，`acp-jcode` 在 Better Paseo 之前识别特定通知和工具输出。其他消息和代码差异沿用现有渲染器。转换接口没有提供来源代理字段，其他代理逐字输出相同格式时也可能触发此展示。

开发使用 Node 24，执行 `npm ci`、`npm run typecheck` 和 `npm test`。本地安装用 `paseo plugin install "$PWD"`，更新后用 `paseo plugin reload acp-jcode`。停用用 `paseo plugin disable acp-jcode`。
