# 花笺的来路

## 版本归档

截至 2026 年 12 月 15 日，[Elysia Codex](https://github.com/Furinasd/elysia-codex) 已只读归档。花笺从 5.1.0 起独立维护。两个项目都用过构建号 62，查找旧版时请同时核对项目名和版本号。

### 公开发行

| 项目 | 发行页 | 构建 | 发布日期（北京时间） | 可获取的内容 |
| --- | --- | --- | --- | --- |
| 花笺 | [5.2.5](https://github.com/Furinasd/elysia-atelier/releases/tag/v5.2.5) | 68 | 2026-12-14 | 一日画集、分场景选图与原声更新。含 macOS 应用压缩包 |
| 花笺 | [5.1.0](https://github.com/Furinasd/elysia-atelier/releases/tag/v5.1.0) | 62 | 2026-12-12 | 独立工坊、对话内面板与滚动优化。含 macOS 应用压缩包 |
| Elysia Codex | [5.0.1](https://github.com/Furinasd/elysia-codex/releases/tag/v5.0.1) | 61 | 2026-12-12 | 日夜画稿与侧栏长标题修复。含 macOS 应用压缩包 |
| Elysia Codex | [4.0.1](https://github.com/Furinasd/elysia-codex/releases/tag/v4.0.1) | 58 | 2026-12-02 | 工坊和启动器沿用签名身份。含 macOS 应用压缩包 |
| Elysia Codex | [0.9.0](https://github.com/Furinasd/elysia-codex/releases/tag/v0.9.0) | 49 | 2026-11-19 | 任务页人物位置滑块。仅发布源码 |

<details>
<summary>核对四个公开安装包的 SHA-256</summary>

在下载目录运行 `shasum -a 256 文件名`，与下表逐字比对。GitHub 自动打包的源码、同版本本机构建和重新压缩的备份都有各自的校验值。

| 文件名 | SHA-256 |
| --- | --- |
| `Elysia-Atelier-5.2.5-macOS-arm64.zip` | `fb05f89b7cc0609d44cb58af44e091544e6d89b0a7670c8ca7ff05e3dd32b5d0` |
| `Elysia-Atelier-5.1.0-macOS-arm64.zip` | `1d59fabd1206ab87d780bcf10868738757db61121a2a8378441fa3556feebf84` |
| `elysia-codex-5.0.1-macOS-arm64.zip` | `70d00ae79ce80ffb3725e2818318e771a2d5798282b46b88aca63d0eafa8f3c3` |
| `elysia-codex-4.0.1-macOS-arm64.zip` | `14af6f87fb36c140bb4418443fae8012a59994465b939c645ddd0df001229252` |

</details>

4.0.1 和 5.2.5 的本机构建分别记录于 12 月 1 日和 12 月 13 日，均在次日发布。0.9.0 发布后还在本机修复了 Dot 消息气泡重复绘制的问题，版本号没有变化。查阅发布时的源码请以发行页标签为准。

### 开发版本与留存范围

下表的构建日期取自 2026 年的本机日志，按北京时间列出。这些版本没有单独发布到两个仓库的 Releases。标为「本机包」的版本有可核对的应用副本，已公开的源码和说明可从表中查阅。旧版的验收结论仅适用于当时的客户端和系统。

| 花笺 | 构建 | 日期 | 改动与记录 | 留存 |
| --- | --- | --- | --- | --- |
| 5.2.4 | 67 | 12-13 | [新聊天、伙伴聊天与对话分开选图](5.2.4-场景验收.md) | 本机包 |
| 5.2.3 | 66 | 12-13 | [问候和收笔分组轮换，调整响度](5.2.3-声音验收.md) | 本机包 |
| 5.2.2 | 65 | 12-13 | [人物与整栏纸色融合](../PROJECT_STATUS.md#522--构建-65--本地体验) | 本机包 |
| 5.2.1 | 64 | 12-13 | [按对话区尺寸放大人物](../PROJECT_STATUS.md#521--构建-64--本地体验) | 本机包 |
| 5.2.0 | 63 | 12-13 | [一日花笺、开屏与共享草稿](../PROJECT_STATUS.md#520--构建-63--本地体验) | 本机包，保留两次构建 |

| Elysia Codex | 构建 | 日期 | 改动与记录 | 留存 |
| --- | --- | --- | --- | --- |
| 5.0.2 | 62 | 12-12 | [推理档位滑块修复](https://github.com/Furinasd/elysia-codex/pull/6)随花笺 5.1.0 交付 | 本机包、旧库草稿 PR |
| 5.0.0 | 60 | 12-12 | 两套日间纸色、夜间纸色与日夜画稿 | 本机包、[旧库记录](https://github.com/Furinasd/elysia-codex/blob/9c0d674f9413221a1beb56d503e679d340f9da2d/PROJECT_STATUS.md#L14) |
| 4.0.2 | 59 | 12-12 | [由官方客户端承担自身的系统权限请求](https://github.com/Furinasd/elysia-codex/commit/b8b50da364858c380c6f9e771c2f613a94f6e7a1) | 本机包、源码 |
| 4.0.0 | 57 | 11-29 | [侧栏适配与减少动态效果](https://github.com/Furinasd/elysia-codex/commit/3a2864473e73fff906c18640eef2a20b9be79a15) | 源码 |
| 3.0.3 | 56 | 11-28 | 滚动停止后更新桌宠避让位置 | [旧库记录](https://github.com/Furinasd/elysia-codex/blob/9c0d674f9413221a1beb56d503e679d340f9da2d/PROJECT_STATUS.md#L38) |
| 3.0.2 | 55 | 11-23 | [统一摘要面板与书签菜单](https://github.com/Furinasd/elysia-codex/commit/54ca28085dd8cba51c6537b2f7b78eb2c537f1e1) | 源码 |
| 3.0.1 | 54 | 11-23 | 调整书签挂载位置与终端渲染 | [旧库记录](https://github.com/Furinasd/elysia-codex/blob/9c0d674f9413221a1beb56d503e679d340f9da2d/PROJECT_STATUS.md#L30) |
| 3.0.0 | 53 | 11-23 | 任务背景和顶栏、侧栏渐变联调 | 本机记录 |
| 0.9.3 | 52 | 11-23 | 修复侧栏重复选中边框，复核工坊与启动入口 | 本机记录 |
| 0.9.2 | 51 | 11-23 | 时间戳与活动文字下方增加局部衬色 | 本机安装与会话记录 |
| 0.9.1 | 50 | 11-20 | 直边侧栏与选中反馈 | [旧库记录](https://github.com/Furinasd/elysia-codex/blob/9c0d674f9413221a1beb56d503e679d340f9da2d/PROJECT_STATUS.md#L24) |

11 月 19 日的本机适配包沿用小小GPT美化工坊 0.8.5（构建 48）的版本号。上游来源与许可见[第三方声明](../THIRD_PARTY_NOTICES.md)。

## 从旧工坊迁入花笺的改动

这里保留了 [Elysia Codex](https://github.com/Furinasd/elysia-codex) 六次改动的原因、验证方法和在花笺里的去向。原作者均为 [Furinasd](https://github.com/Furinasd)。日期均为 2026 年，按北京时间列出，前五项为合并日，最后一项为草稿创建日。

| 原始记录 | 日期 | 当时的状态 | 花笺中的去向 |
| --- | --- | --- | --- |
| [PR 1 · 保留 macOS 签名身份](https://github.com/Furinasd/elysia-codex/pull/1) | 12 月 2 日 | [已合并](https://github.com/Furinasd/elysia-codex/commit/0b1668da708c89225721282bc2851ac31fdde88e) | 升级时检查应用身份 |
| [PR 2 · 4.0.1 安装包与构建要求](https://github.com/Furinasd/elysia-codex/pull/2) | 12 月 2 日 | [已合并](https://github.com/Furinasd/elysia-codex/commit/62c7dc9c4e7ef13ef92696f075887594f963e213) | 明确最低系统版本、解压复验 |
| [PR 3 · 阅读书签、人物构图与流萤演示](https://github.com/Furinasd/elysia-codex/pull/3) | 12 月 2 日 | [已合并](https://github.com/Furinasd/elysia-codex/commit/117190a4cfe80444572eeca1786aef163560fcb5) | 保留交互和复测方法 |
| [PR 4 · 日夜画稿与侧栏标题](https://github.com/Furinasd/elysia-codex/pull/4) | 12 月 12 日 | [已合并](https://github.com/Furinasd/elysia-codex/commit/66181a63967a7119a9e0735de4a1953191e72557) | 日夜切换、原声与长标题布局 |
| [PR 5 · 只展示当前版本](https://github.com/Furinasd/elysia-codex/pull/5) | 12 月 12 日 | [已合并](https://github.com/Furinasd/elysia-codex/commit/9c0d674f9413221a1beb56d503e679d340f9da2d) | 首页使用花笺实机画面 |
| [PR 6 · 推理档位高亮遮挡](https://github.com/Furinasd/elysia-codex/pull/6) | 12 月 12 日 | [未合并草稿](https://github.com/Furinasd/elysia-codex/pull/6/files) | 修复已进入[花笺首个提交](https://github.com/Furinasd/elysia-atelier/commit/fa09c4e) |

## 为什么升级会重复请求权限

在 4.0.1 之前，临时签名把授权和特定构建绑定在一起。后来工坊与启动器各自使用固定的应用标识，构建时复用钥匙串中的代码签名证书。旧版测试中，即使两次构建的代码摘要不同，它们仍能通过对方的身份检查。改回临时签名的测试副本则被拒绝。

花笺有自己的应用标识和偏好目录。首次从旧版切换时仍可能收到系统提示。同一台 Mac 从源码升级时，请保留原来的签名身份。[签名脚本](../setup-signing.sh)负责首次准备证书，[构建脚本](../build-app.sh)负责覆盖前校验。官方客户端由[启动辅助程序](../Sources/CodexProcess.m)验签后启动。

早期构建还曾意外继承开发机 SDK 的最低系统版本。现在工坊、启动器和辅助程序均显式设置部署目标。发版时从 ZIP 解压后逐个读取实际架构与最低系统版本，再复验签名，并在空白目录初始化主题。

[继续讨论安装与升级](https://github.com/Furinasd/elysia-atelier/discussions/2)

## 哪些界面最容易回归

- **书签与画稿。** 在对话里记住阅读位置，滚动几屏后返回，再切到另一条对话确认两条记录独立。收起侧栏或打开右侧面板，核对正文、人物和输入框。切换流萤后确认动态首页和静态对话页能往返，切回爱莉后没有残留视频。
- **展示图。** 早期演示把书签、人物位置和阅读纸讲清楚了，但旧图容易让人误判当前界面。花笺只在首页展示本版实机截图，使用相对路径。旧图和设计稿保留在原 PR 中。
- **标题闪烁。** 旧样式会根据溢出标记改变标题宽度，让宿主不断重新测量。改用稳定标记后，旧版实验从 1.7 秒内切换 51 次降到 2.2 秒内零次。回归时还要试悬停和键盘聚焦。
- **推理滑块。** 原生焦点层位于轨道上方，通用菜单高亮会盖住填充色。[主题样式](../Engine/assets/theme.css)排除了原生滑块，保留键盘和拖动行为。复测覆盖两张日间纸色、夜间纸色和流萤，检查方向键往返、拖动、悬停和禁用刻度。

[继续讨论主题适配](https://github.com/Furinasd/elysia-atelier/discussions/3) · [花笺的滚动优化](https://github.com/Furinasd/elysia-atelier/pull/1) · [当前实测范围](../PROJECT_STATUS.md)

## 爱莉还可以怎样打招呼

5.1 支持在本机获取四段中文原声，保留独立的声音开关。录音不随项目分发。旧稿里的问候轮换、信末小花、月下落款与纸笺音色仍是候选设计，新增音频尚未逐条核听。

[参与声音与彩蛋讨论](https://github.com/Furinasd/elysia-atelier/discussions/4)
