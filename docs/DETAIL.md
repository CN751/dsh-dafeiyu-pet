# 大肥鱼 Live2D 桌宠（DSH 接入插件）

把「小鳍 · Finlet」桌宠接进 DeepSeek Harness。插件本身只负责三件事：拉起/停止桌宠进程、通过它的本地 HTTP API 让她说话和播动作、把 DSH 会话状态写进 `~/.dsh/live2d/status.json`。

## 本插件包含

- 桌宠进程管理（start / stop / status）
- 工具：说话、表情、姿势、手势、成套动作、视线、待机动作
- 与 DSH 会话联动的工作状态（思考 / 干活 / 等待 / 成功 / 出错）

## 不包含（按版权要求）

- 大肥鱼 Live2D 模型（原作者：B 站 神宫凉子，禁止二次分发）
- 预录音频、GPT-SoVITS 权重、克隆音色
- Electron 运行时（用 `appExe` 指向你自己的打包版）

## 使用

1. 准备桌宠运行时 `大肥鱼Live2d桌宠.exe`，并在其 `model/` 目录放入模型；
2. 插件配置写 `appExe` 的绝对路径；
3. 打开 `autoStart` 即随 DSH 启动。

可选：配置 `ttsUrl`（默认 61988）让她用本地语音服务开口；没有时只动嘴不出声。

## 限制

- 互动热区按大肥鱼模型调校，换成别的 Cubism 5 模型需要自己调；
- 桌宠必须运行在同一台机器上（本地 HTTP + token）。

## 归属

见 [CREDITS.md](../CREDITS.md)。
