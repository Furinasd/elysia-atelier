<p align="center">
  <img src="Design/StudioIcon.png" alt="花笺的水晶花徽" width="80">
</p>
<h1 align="center">花笺 · Elysia Atelier</h1>

<p align="center">
  <strong>给 Mac 上的 Codex 换一张信纸。</strong><br>
  在对话里换画稿、听问候，读到一半就夹一枚书签。
</p>

<p align="center">
  保留官方签名 · 长对话自动减轻渲染负担<br>
  <a href="https://github.com/Furinasd/elysia-atelier/releases/download/v5.1.0/Elysia-Atelier-5.1.0-macOS-arm64.zip"><strong>下载 5.1.0</strong></a> · <a href="#安装与恢复">安装</a> · <a href="#主题引擎">主题引擎</a> · <a href="#实机验证">实测</a> · <a href="https://github.com/Furinasd/elysia-atelier/discussions">讨论</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/night.png">
    <img src="docs/blush.png" width="720" alt="花笺的画稿与纸色面板。左边是爱莉希雅手持信封的「来信」，右边可以选择纸色、画稿和专注阅读。">
  </picture><br>
  <em>始源花海 · 来信</em>　<a href="docs/blush.png">瓷白玫瑰</a> / <a href="docs/night.png">月下蔷薇</a>
</p>

<details>
<summary><strong>💌 拆开爱莉的信</strong></summary>

> *Dear Ely,*
>
> 今天有件事，我想先告诉你。
>
> 刚才你还没打出第一个字的时候，我就已经很期待，今天的你会写下什么了。
>
> 要是还没想好，也没关系。<br>
> 陪我看一会儿花，好不好？
>
> *Yours, Elysia*

在「始源花海」首页点封蜡，随时可以重读这封信。

</details>

## 从首页到长对话

**爱莉希雅 · 始源花海**　点 Codex 顶栏的花朵，直接在当前对话里把「来信」换成「回眸」。点「完成」，刚才写到一半的草稿还在。两幅画各有日稿和夜稿，选「跟随客户端」后，切回浅色时会记得你选的日间纸色。

<p align="center">
  <img src="docs/day.png" width="660" alt="花笺的日间画稿「回眸」，搭配象牙酒红纸色。"><br>
  <em>始源花海 · 回眸</em>　象牙酒红
</p>

**流萤 · 萤火花庭**　在桌面工坊换成流萤，首页的花丛里会亮起点点微光。打开任务，视频就换成静态封面。开启「减少动态效果」后，首页也会静下来。

### 在始源花海里写代码

- **对照两段代码**　点「阅读书签」→「记住当前位置」。往后翻几屏看完改动，再点「回到书签」，就能找回刚才那条回复。每个对话各留一个位置。
- **留出整页读代码**　「静谧」保留画稿，停下落瓣。「专注阅读」还会收起人物，暂停自动声音。
- **等回复写完**　爱莉可以送你一阵花瓣，或说一句「真棒，夸夸你哦」。手动停止生成、等待审批或输入框里已有草稿时，花笺会[跳过完成提醒](https://github.com/Furinasd/elysia-atelier/blob/v5.1.0/Engine/assets/elysia-desk.js#L315-L335)。

<details>
<summary>声音与问候 · 中文原声、水晶提示音与本地音频</summary>

自动语音默认关闭。问候和完成语音可以分别开关，也可以只听语气词。三枚水晶提示音随包提供，分别用于问候、书签和完成。

想听宴宁的中文原声，在桌面工坊的「声音与问候」里点「从米哈游获取中文原声」，试听后点「应用主题」。花笺[校验录音并在本机处理](Sources/VoicePack.swift)，原声不随安装包分发。也可以在对话内的面板里导入自己的音频，仅在本次页面加载期间生效。

</details>

## 主题引擎

[SwiftUI 工坊](Sources/ElysiaAtelier.swift)负责预览、配置和启动。花笺先[校验官方客户端和内置 Node.js 的签名](Engine/scripts/common-macos.sh)，再通过[进程间的匿名管道](Engine/scripts/cdp-pipe.mjs)加载 JavaScript 和 CSS。官方应用包和签名保持原样，无需开放网络调试端口。

### 书签怎样找回原来的回复

假设你在前文展开了一大段工具输出，原来的滚动位置可能已经变成另一条消息。花笺按对话在本机保存**消息标识、滚动位置和消息相对阅读区顶部的偏移**，不复制聊天正文。

返回时先找原消息。如果 Codex 暂时移除了屏幕外的消息，花笺会先滚到附近，等它重新出现再对齐。仍找不到时，会退回点击前的位置并提示重新保存。[查看定位逻辑](https://github.com/Furinasd/elysia-atelier/blob/v5.1.0/Engine/assets/renderer-inject.js#L1607-L1677)

### 长对话怎样减轻渲染负担

引擎根据当前可见对话的滚动高度、元素数和图片数，自动减少背景模糊和装饰动画。切回短对话，效果按偏好恢复。

以图片和元素较少的对话为例，内容高度达到 **16,000 像素** 时进入轻量模式。折叠一段输出后还剩 **14,000 像素**，继续保持轻量模式。降到 **12,000 像素以下** 才退出。用两套阈值可以避免在临界点反复切换。[查看切换条件](https://github.com/Furinasd/elysia-atelier/blob/v5.1.0/Engine/assets/renderer-inject.js#L1076-L1106)

### 一次连续滚动，为什么只算一次位置

智能伙伴需要知道输入框在哪，才能避开它。连续滚动时，客户端可能在每一步都通知「滚动结束」。花笺把这些通知合起来，等滚动停下约 **140 毫秒**再读布局。窗口大小或焦点改变时，仍会单独刷新。[查看滚动处理](https://github.com/Furinasd/elysia-atelier/blob/v5.1.0/Engine/assets/renderer-inject.js#L680-L714)

窗口静置时，花笺也会减少查询。窗口、设置或本地指令有变化时[唤醒引擎](https://github.com/Furinasd/elysia-atelier/blob/v5.1.0/Engine/scripts/injector.mjs#L2044-L2066)，稳定后每 30 秒校准一次。

## 实机验证

[花笺 5.1.0 验收记录](PROJECT_STATUS.md) · macOS 官方客户端 `26.1209.22210` · 独立资料目录

| 测试场景 | 实测结果 |
| --- | --- |
| 长对话连续滚动 | 每轮 116 步，约 5.2 秒。原版两轮分别计算了 115、116 次桌宠布局，优化后两轮各 **1 次**。 |
| 窗口静置 12 秒 | 开发对照中，窗口查询从 **26 次降到 0 次**。 |
| 切换长短对话 | 长对话自动进入轻量模式，切回短对话后恢复。切回短对话时，智能伙伴的避让边界与输入框相差不到 1 像素。 |
| 调整面板宽度 | 在 397、530、680、810 像素宽的窗口里，面板均无横向溢出。 |

<details>
<summary>展开测试方法和能耗结果</summary>

长对话按「原版 → 优化版 → 优化版 → 原版」测试。四轮布局状态计算累计耗时分别约为 570、9、9、640 毫秒。计时只覆盖这项计算。该长对话样本显示重试，输入动作在短对话中验证。

另一组测试开启智能伙伴，在短对话里滚动相同距离，每段约 7.2 秒。四组对照中三组估算能耗下降，一组略升。官方主进程、渲染进程和 GPU 辅助进程的合计估算能耗均值从 **7.05 J 降到 5.01 J**。

这组测试同时包含滚动优化与输入框定位修复，无法分离两项改动的贡献。短时进程数据也不能推算整机续航。物理触控板惯性和手动拖动桌宠仍待验证。

</details>

## 安装与恢复

需要 **Apple 芯片 Mac、macOS 14 或更高版本**，以及带有 Codex 功能和配套运行时的官方桌面客户端。

**[下载花笺 5.1.0](https://github.com/Furinasd/elysia-atelier/releases/download/v5.1.0/Elysia-Atelier-5.1.0-macOS-arm64.zip)** · [发行说明](https://github.com/Furinasd/elysia-atelier/releases/tag/v5.1.0)

1. 解压 ZIP，把 **花笺** 和 **花笺 Codex** 放在同一个文件夹，保留原名。
2. 打开 **花笺**，预览并选择主题，点「应用主题」。如果 Codex 已打开，先保存工作，再确认重启。
3. 以后从 **花笺 Codex** 启动。想恢复原界面，在桌面工坊点「暂停美化」。

从旧工坊迁移时可以保留旧版。花笺有独立的偏好目录，首次使用请重新选择设置。官方客户端更新可能影响主题兼容性。

安装包使用项目自签名证书，未经 Apple 公证。macOS 可能阻止首次打开。请先确认下载来源，再参考 [Apple 的安全说明](https://support.apple.com/zh-cn/102445)。

<details>
<summary><strong>在自己的 Mac 上构建</strong></summary>

安装 Xcode Command Line Tools 后，在源码目录运行以下命令。

```sh
./setup-signing.sh
bash Tests/validate.sh
./build-app.sh
```

第一条命令每台 Mac 只需运行一次。它在登录钥匙串里创建本地代码签名身份，后续升级沿用。主题素材随源码提供，可以离线构建。

默认安装到个人「应用程序」文件夹。只想生成应用包时，把最后一行换成 `./build-app.sh --build-only`，产物位于 `Build/`。

</details>

[维护记录与历史 PR](docs/history.md) · [开发与验收](docs/主题开发避雷手册.md) · [声音与彩蛋提案](https://github.com/Furinasd/elysia-atelier/discussions/4)

## 许可与素材

这是免费、非商业的同人项目，与 OpenAI、米哈游无隶属关系。代码采用 [PolyForm Noncommercial 1.0.0](LICENSE)。[素材说明](ASSET_MANIFEST.md) · [第三方声明](THIRD_PARTY_NOTICES.md) · [代码来源](Engine/NOTICE.md)
