<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/hero-dark.svg">
  <img src=".github/assets/hero.svg" alt="锦囊 Quiver：纸条一张张收进锦囊，需要的时候再取出来">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/badges-dark.svg">
  <img src=".github/assets/badges.svg" alt="v0.1.0 · Windows 10/11 · 单文件 6.2 MB · 本地优先，默认不联网 · AGPL-3.0">
</picture>

**平时收进锦囊，急时打开就有。**

把散落在聊天窗口、收藏夹、备忘录里的提示词、写法、念头，收进一个**普通文件夹**，需要的时候找得回来。

[下载 v0.1.0](https://github.com/KALEsky/quiver/releases/latest) · [快速开始](#快速开始) · [数据在你这边](#数据在你这边) · [English](#english)

</div>

> v0.1.0（2026-12-19）。桌面端可用；托盘、全局热键、让助手直接存进来的 MCP 都还没做。

## 存 → 找 → 用

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/demo-dark.gif">
  <img src=".github/assets/demo.gif" alt="真实操作演示：粘进去、存好、切到「取」、搜「审稿」、点开、复制">
</picture>
</div>

锦囊（Quiver）是一个 Windows 桌面小工具：单文件 exe，约 6.2 MB，免安装。

- **本地优先**：库就是 exe 旁边的一个普通文件夹，里面是 Markdown + frontmatter。自己能打开看，能 `git init`，能丢进网盘。
- **默认不联网**：只有你自己在设置里打开「自动整理」并填了接口地址，存进去的内容才会发到那个地址；不填就一个字节都不出去。
- **不用整理**：标题、标签、集合都不用填，粘进去点一下就存好。

## 快速开始

1. 下载 Release 里的 `quiver-v0.1.0-win-x64.exe`，下载即用；或者按[构建](#构建)自己打一份，运行 `dist/quiver/quiver-win_x64.exe`。
2. 第一次打开会自动在 exe 旁边建库，不用选文件夹。库是空的时，列表里有「先放 3 条示例看看」。
3. 顶栏左边是「存 / 取」两个模式，右边永远有「存一条」。

## 存：粘进去就行

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/save-dark.png">
  <img src=".github/assets/save-light.png" alt="「存」模式：一个输入框，下面是后台整理队列">
</picture>
</div>

切到「存」，整页只有一个输入框。粘进去或打字，点「存进去」；剪贴板里有东西就点「读取剪贴板」。

标题、标签、集合都不用填。存好之后：

- 没连模型：按本地规则补个大概（标题取首行，类型按长度猜）。
- 连了模型：进后台队列，AI 把标题、摘要、标签、类型、集合、提炼稿和分组补上。队列就在输入框下面，能看到「AI 正在整理 · 还剩 N 条」。

粘进来的内容里要是有疑似密钥（`sk-…` 之类），会在输入框下面列出来，让你先「打码」或「保留原样」再存。

还有两种不用切模式的存法：在「取」模式里直接 `Ctrl+V`；把 `.md` / `.markdown` / `.txt` / `.text` 文件拖进窗口。

## 找：用日常说法搜

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/use-dark.png">
  <img src=".github/assets/use-light.png" alt="「取」模式：左边是条目列表，右边是详情">
</picture>
</div>

搜索框用日常说法搜（「干什么用的、给谁用」），也认拼音首字母（论文 → `lw`）。搜索框里能写令牌：`tag:`、`collection:`、`type:`、`is:`（长度、含不含变量），打字时会补全。

点一条，右边是详情：提炼版 / 原始稿 / 版本。

- 顶栏四个视图：全部、收件箱、收藏、最近。「更多」里是情境、集合、标签、已归档、回收站、待修复。
- 筛选弹层里点一下就往搜索框加一个令牌，再点一下去掉；顶上有个小输入框，标签上百个以后靠它找。
- 情境 = 名字 + 视图 + 搜索 + 排序。存一次「写论文」的条件，以后点一下就回到那批条目。它不搬动任何条目。

## 用：填好变量再复制

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/fill-dark.png">
  <img src=".github/assets/fill-light.png" alt="变量面板里填好两个变量，正文里的占位符变成填进去的值，右下角提示已复制">
</picture>
</div>

- 提示词里有 `{{变量}}` 的，详情里会摊开变量面板，填好再复制，复制的是填好的文本；内置变量有「剪贴板」和当时的时间。
- 复制：整条复制；点句子挑几句再复制；长文里每个标题上还有「整节复制」「整节挑出来」。挑中的句子可以「存成提炼版」。
- 排序：按相关度 / 按最近使用 / 按创建时间 / 按标题 / 按复用次数。复制一次算复用一次，「最近」和复用次数都靠它。

## 长文也存得下

<div align="center">
<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/long-dark.png">
  <img src=".github/assets/long-light.png" alt="一条 1514 字的长文：目录、整节复制、正文里查找">
</picture>
</div>

一段 AI 输出的方案、一篇改了五版的稿子，都是「一条」。长文有目录，点一节跳过去；`Ctrl+F` / `F3` 在这条里找；每次改都有版本历史和差异视图。

<details>
<summary>其它功能</summary>

批量操作（多选、Shift+点击连选）、标签治理（改名 / 合并 / 删）、版本历史与差异视图、回收站（删了能撤销）、只读模式（库所在位置写不进去时自动降级）、本地使用统计（可关可清空）、导出 JSON / 导入 JSON、浅色 / 深色 / 跟随系统。

</details>

## 数据在你这边

库在 `<exe 所在目录>/锦囊/`：

```
锦囊/
  items/<集合>/<标题>.md     ← 条目：frontmatter + 「## 提炼版」+「## 原始稿」
  .shiyi/                    ← 内部文件，别动
```

- exe 旁边写不进去时（装在 Program Files、只读盘），界面会挂只读横幅，可以一键改用「文档/锦囊」，也能改回程序旁边。
- 这个软件以前叫「拾遗」。改名之后老用户不用搬家：exe 旁边（以及文档目录、用户资料目录）要是只有旧的 `拾遗/` 而没有 `锦囊/`，程序会接着用旧的，两个都在才用新的。
- 中文叫锦囊，英文叫 Quiver。设置 → 界面语言 里切换，界面里的名字跟着换（目前只换名字，其余文案还是中文）。

## 自动整理（可选）

默认关闭。设置里填三样：接口地址、模型名、密钥。接口是 OpenAI 兼容的 `/chat/completions`（「测试连接」打的是 `/models`），本地 Ollama、LM Studio、各种网关都行。

发出去的只有两样：这条内容的正文（按句编号），和库里现有的标签名、集合名。别的都不发。

规则：

- 原始稿先落盘，整理结果回来再补进去；这期间你改过这条，就不覆盖——你亲手改的优先。
- 提炼稿只补空的，你写的不会被动。
- 文稿类（AI 输出、方案）只让模型「原样摘几句」，不许它替你改写。
- 失败三次自动暂停队列，给「重试 / 去设置」。
- 密钥只存本机；不勾「记住密钥」就只在这次运行里有效。

<details>
<summary>设置里有什么</summary>

自动整理（接口地址 / 模型 / 密钥 / 记住密钥 / 保存 / 测试连接 / 把没整理过的重排一遍）、外观、界面语言、库位置、本地使用统计、导出与导入。

</details>

<details>
<summary>构建</summary>

需要 Node.js 和 Neutralino CLI：

```bash
npm i -g @neutralinojs/neu      # 不装全局也行，后面都换成 npx @neutralinojs/neu
neu update                      # 拉二进制和 resources/js/neutralino.js（都在 .gitignore 里）
neu build --embed-resources     # 产出 dist/quiver/quiver-win_x64.exe
```

仓库里没有 package.json，构建不依赖任何 npm 包。验证过的一套：Node v24 + CLI 11.8.0 + 二进制 6.11.0。

产物是 `dist/quiver/quiver-win_x64.exe`（`binaryName` 改成了 `quiver`）。exe 换了名字，库不用搬家：旧名字的库文件夹照样认（见上面「数据在你这边」）。

</details>

<details>
<summary>本地调试（不打包）</summary>

`.dev/` 是给开发用的替身：把 `resources/` 原样端出来，把 Neutralino 换成 mock，文件操作落在一个临时库里，碰不到真实数据。只监听 127.0.0.1。

```bash
node .dev/server.mjs            # http://127.0.0.1:5173
```

地址栏参数可以摆状态：

| 参数 | 作用 |
| --- | --- |
| `?reset=1` | 清掉本地配置，把临时库重置成种子 |
| `?exedir=/gone` | 假装 exe 装在读不到的地方（验「库打不开」） |
| `?nostore=1` | storage 整个读不出来 |
| `?readonly=1` / `?failwrite=1` | 所有写入失败 / 只有保存失败 |
| `?theme=light\|dark\|system` | 外观 |
| `?ai=ok\|delay1500\|slow\|http500\|garbage\|notjson\|empty` | 后台整理指向本机的假接口 |
| `?ai=real&aibase=…&aimodel=…` | 后台整理指向真模型，两个参数都要给；密钥放 `.dev/ai-key.txt`（被 .gitignore 挡住） |
| `?open=/path/x.json` | 「导入 JSON」的文件选择框返回什么 |
| `?pick=/vault` | 文件夹选择框返回什么 |

`.dev/shot.mjs` 用无头 Chrome 跑一段操作并截图（`--url --w --h --wait --waitfor --click --type --key --eval --shot` 之类），控制台有报错就非零退出。`.dev/*-check.mjs` 是一堆自检脚本（排序、标签、导入、差异、监听、性能、类型……），各自直接 `node` 跑。

</details>

<details>
<summary>现状与边界：验证过什么、没验证什么</summary>

已验证（开发替身 + 无头 Chrome）：

- 存 / 取 / 搜索 / 筛选 / 情境 / 批量 / 版本 / 差异 / 导入导出 / 只读降级 / 回收站 / 主题，全流程跑通，控制台无报错。
- 自动整理对着一个真实的 OpenAI 兼容接口跑通过一次：15 条种子条目里 14 条需要整理，全部整理成功；文稿类条目的提炼版是原样摘句，分组合法；没有 frontmatter 的坏文件被跳过。

没验证：

- 打包后的 exe 没有实际点过，所有交互都是在替身里验的。
- 真实系统剪贴板的读写、真实的鼠标键盘（用的是合成事件）。
- 只构建并验证了 Windows x64，macOS / Linux 没试。
- 真实模型只连过那一次，没做长时间、大库的压测。
- 接口异常（500、超时、返回非 JSON、空 choices）只在假接口上验过。

</details>

## 第三方

- [Neutralinojs](https://neutralinojs.org/)（MIT）—— 运行时。客户端库由 `neu update` 拉取，不在仓库里。
- 正文衬线字体是 Noto Serif SC（思源宋体）的 GB2312 子集，SIL OFL 1.1，许可全文在 `resources/fonts/OFL.txt`。
- 拼音首字母表由 pinyin-pro 3.29.5（MIT）生成，只取 6763 个汉字的首字母。

## 许可

AGPL-3.0，全文见 [LICENSE](LICENSE)。Copyright (c) 2026 Quiver contributors.

- 你可以自由地使用、修改、再分发，也可以商用；但只要分发，或者把它做成网络服务，就必须以同样的 AGPL-3.0 公开完整源码，并保留这里的版权与许可声明。
- AGPL 允许别人 fork 和改名，所以改了再发布时请换一个名字，并保留本项目的出处——协议管的是「必须开源、必须署名」，不是「不许别人动手改」。
- 字体是另一回事：`resources/fonts/` 里的思源宋体子集按 SIL OFL 1.1 授权，许可全文在 `resources/fonts/OFL.txt`，不受本仓库代码协议影响。

## English

**Quiver** (锦囊, *jǐnnáng* — the small pouch ancient strategists kept their best plans in) is a local-first Windows desktop app for the prompts, snippets and half-formed ideas you scatter across chat windows, bookmarks and notes. Store them when you are not using them; find one in plain words and copy it when you need it.

- Single-file exe, about 6.2 MB, Windows 10/11, no install.
- Your library is a plain folder of Markdown + frontmatter next to the exe. Open it, `git init` it, sync it.
- Offline by default. Nothing leaves your machine unless you turn on "auto-organize" and point it at an OpenAI-compatible endpoint of your own.
- No filing: paste and save. Titles, tags and collections are filled in for you — locally, or by your own model if you enable it.
- Prompts with `{{variables}}` get a fill-in panel; what you copy is the filled-in text.

The rest of this README and the app's interface are in Chinese for now.

---

<div align="center">
<sub>锦囊 Quiver · AGPL-3.0 · <a href="https://github.com/KALEsky/quiver">github.com/KALEsky/quiver</a></sub>
</div>
