<p align="center">
  <img src="Design/StudioIcon.png" alt="花笺的水晶花徽" width="104">
</p>
<h1 align="center">花笺 · Elysia Atelier</h1>
<p align="center">给 Mac 上的 Codex 换一张信纸。</p>

**[下载花笺 5.1.0 · Apple 芯片 Mac](https://github.com/Furinasd/elysia-atelier/releases/download/v5.1.0/Elysia-Atelier-5.1.0-macOS-arm64.zip)**　[更新说明](https://github.com/Furinasd/elysia-atelier/releases/tag/v5.1.0)　[参与讨论](https://github.com/Furinasd/elysia-atelier/discussions)

![花笺的画稿与纸色面板，象牙酒红搭配回眸](docs/day.png)

在「始源花海」里，点一下 Codex 顶栏的花朵，画稿和纸色就在当前对话里展开。选「回眸」或「来信」，再按「完成」回到手上的事。草稿留在原处。

| 瓷白玫瑰 · 来信 | 月下蔷薇 · 来信 |
| --- | --- |
| ![瓷白玫瑰](docs/blush.png) | ![月下蔷薇](docs/night.png) |

日间另有象牙酒红可选。选「跟随客户端」，入夜后切到月下蔷薇，回到日间会记得原来的纸色。

### 想让她安静一点

- **静谧**保留画稿，停下花瓣。**专注阅读**暂时收起人物，留出整页给正文。长对话会自动减轻渲染负担。
- 在「声音与问候」里分开控制人声和音效。想听宴宁的中文原声，在桌面工坊点「从米哈游获取中文原声」。录音只保存在你的 Mac 上。
- 桌面工坊还有流萤主题。首页播放动态画面，进入对话就换成静态封面。

### 第一次打开花笺

需要 Apple 芯片 Mac、macOS 14 或更高版本，以及带有 Codex 功能和配套运行时的官方桌面客户端。

1. 解压下载的 ZIP，把 **花笺** 和 **花笺 Codex** 一起放进同一个文件夹。
2. 打开 **花笺**，预览画稿和纸色，点「应用主题」。如果 Codex 已经打开，先保存工作，再确认重启。
3. 以后用 **花笺 Codex** 启动。已连接同版花笺的「始源花海」会话可以直接从顶栏切换画稿、日夜与声音。

从旧工坊迁移时可以保留旧版。花笺有独立的偏好目录，首次使用请重新选择喜欢的设置。它通过启动时建立的本地管道工作，保留官方应用的签名与资源。

安装包使用项目自签名证书，未经 Apple 公证。macOS 可能阻止首次打开。请先确认下载来源，再参考 [Apple 的安全说明](https://support.apple.com/zh-cn/102445)。

### 在自己的 Mac 上构建

安装 Xcode Command Line Tools 后，在源码目录运行

```sh
./setup-signing.sh
bash Tests/validate.sh
./build-app.sh
```

第一条命令只需运行一次。它在登录钥匙串里创建本地代码签名身份，后续升级沿用。构建需要的主题素材都在仓库里。只想构建到当前目录时，最后一条改为 `./build-app.sh --build-only`。

默认安装到个人「应用程序」文件夹。主题素材随源码提供，可离线构建。

[维护记录与历史 PR](docs/history.md) · [实测范围](PROJECT_STATUS.md) · [声音与彩蛋提案](https://github.com/Furinasd/elysia-atelier/discussions/4)

### 许可与素材

这是免费、非商业的同人项目，与 OpenAI、米哈游无隶属关系。代码采用 [PolyForm Noncommercial 1.0.0](LICENSE)。[素材说明](ASSET_MANIFEST.md) · [第三方声明](THIRD_PARTY_NOTICES.md) · [代码来源](Engine/NOTICE.md)
