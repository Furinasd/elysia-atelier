# 花笺的来路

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
