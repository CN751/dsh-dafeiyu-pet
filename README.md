# dsh-dafeiyu-pet

把「大肥鱼」Live2D 桌宠接进 DeepSeek Harness：Agent 可以拉起/停止桌宠、让她说话、播动作、读状态。

**本插件不打包桌宠运行时**（Electron 与模型通常 300MB+，且模型版权归原作者、禁止二次分发）。请自备运行时，用 `appExe` 指向它。

## 前提

1. 一份「小鳍 · Finlet」桌宠运行时（`大肥鱼Live2d桌宠.exe`），可从 [dafeiyu-suite](https://gitee.com/z9487343490/dafeiyu-suite) 构建或使用你自己的打包版；
2. 角色模型按原作者（B 站 **神宫凉子**）的说明自行获取，放到运行时的 `model/` 目录；
3. 可选：本地 TTS 服务（61988），让她出声。

## 配置

```yaml
autoStart: false
appExe: "D:\path\to\大肥鱼Live2d桌宠.exe"
ttsUrl: http://127.0.0.1:61988
voice: ja-JP-NanamiNeural
play: true
waitMs: 45000
```

## 工具

`dafeiyu_full_start / stop / status / say / motion / look` 等，具体见插件详情页。

## 归属

模型版权归原作者，本仓库不附带模型、音频、权重。相关功能与原作者见 [CREDITS.md](CREDITS.md)。

## 许可

MIT。
