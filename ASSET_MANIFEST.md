# 花笺的素材

`assets.sha256` 记录构建使用的所有视觉与声音文件。运行时脚本与两套主题配置由 `Engine/runtime.list` 逐项列出。构建只复制这两份清单内的引擎文件，不下载额外美术资源。

- `Design/StudioIcon.swift` 绘制两枚图标。分别运行 `swift Design/StudioIcon.swift Design/StudioIcon.png` 与 `swift Design/StudioIcon.swift Design/LauncherIcon.png --launcher` 重新生成。
- `Engine/assets/theme-art/elysia-v5-*.png` 包含回眸、来信的日夜画稿、封蜡，及基于这两张原画制作的晨安、共读、收笔、晚安和午后花房。`Engine/assets/elysia-v5/` 内是十二段原创「月露」水晶音效（含三种切页节奏、问候、完成与待答，合成方法和测量见 [月露](Design/Audio/MoonDew.md)）及 Pinyon Script 字体，字体许可见同目录的 font-license.txt。
- 其余主题图、语义卡片、终端插画及流萤首页视频沿用原项目的非商业同人素材，来源与权利见 [第三方声明](THIRD_PARTY_NOTICES.md)。人物和相关知识产权归原权利人。
- 中文原声由使用者主动获取。在本机校验源文件并制作片段，录音不随本项目分发。
