# Stanford CS329Z: Engineering AI Agents (Fall 2026) — 完整中文课程书稿

> **课程主页**：[https://cs329z.stanford.edu/](https://cs329z.stanford.edu/)  
> **授课团队**：Diyi Yang、John Yang、Michael Ryan 及多位客座嘉宾（Andrew Ng、Terminal-Bench 团队、SWE-bench 团队）  
> **编排说明**：本合集基于斯坦福大学 CS329Z（2026 秋季学期）全部 **19 讲**官方课程视频字幕与配套 Keynote/PDF 幻灯片精编而成。全书保留完整讲授脉络、案例推演与课堂 Q&A，并对涉及图表、架构图、实验数据与数学公式的段落结合原版幻灯片图像逐一核验、改写并嵌入了对应页面截图（本地相对路径 `./lecXX/slides_png/slide_XX.png`）。

---

## 全书目录（共 19 讲）

| 讲次 | 日期 | 章节标题（中文 / 英文） | 讲师 / 嘉宾 | 原始资源 |
| :---: | :--- | :--- | :--- | :--- |
| **01** | 2026-09-23 | [第 01 讲：导论——什么是智能体系统（Introduction: What Are Agentic Systems?）](./01-introduction-what-are-agentic-systems.md) | Diyi Yang | [视频](https://youtu.be/DGI4vucR71w) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture01.pdf) |
| **02** | 2026-09-28 | [第 02 讲：面向构建者的大语言模型（LLMs for Builders）](./02-llms-for-builders.md) | CS329Z 团队 | [视频](https://youtu.be/Vr1NzH8bT44) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture02.pdf) |
| **03** | 2026-09-30 | [第 03 讲：检索增强生成（Retrieval-Augmented Generation, RAG）](./03-retrieval-augmented-generation.md) | CS329Z 团队 | [视频](https://youtu.be/psLc-46GqY0) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture03.pdf) |
| **04** | 2026-10-05 | [第 04 讲：工具使用与函数调用（Tool Use & Function Calling）](./04-tool-use-and-function-calling.md) | CS329Z 团队 | [视频](https://youtu.be/s0S38lz6O7M) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture04.pdf) |
| **05** | 2026-10-07 | [第 05 讲：智能体框架与编排（Frameworks & Orchestration）](./05-frameworks-and-orchestration.md) | CS329Z 团队 | [视频](https://youtu.be/q0Q-Hy8TTps) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture05.pdf) · [Code](https://github.com/cs329z/lecture5-frameworks) |
| **06** | 2026-10-12 | [第 06 讲：智能体设计模式与脚手架（Agent Design Patterns & Scaffolds）](./06-agent-design-patterns-and-scaffolds.md) | CS329Z 团队 | [视频](https://youtu.be/JC_pLC5EX_w) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture06.pdf) |
| **07** | 2026-10-14 | [第 07 讲：智能体记忆架构（Agent Memory Architectures）](./07-agent-memory-architectures.md) | Michael Ryan | [视频](https://youtu.be/qh5tP6PBZ6U) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture07.pdf) |
| **08** | 2026-10-19 | [第 08 讲：多智能体系统（Multi-Agent Systems）](./08-multi-agent-systems.md) | Michael Ryan | [视频](https://youtu.be/TlX_ft_PQIM) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture08.pdf) |
| **09** | 2026-10-21 | [第 09 讲：智能体优化（Optimization）](./09-optimization.md) | Michael Ryan | [视频](https://youtu.be/e_m99aR7_3Q) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture09.pdf) |
| **10** | 2026-10-26 | [第 10 讲：客座讲座——Terminal-Bench（Guest Lecture: Terminal-Bench）](./10-guest-lecture-terminal-bench.md) | Alex Shaw & Ryan Marten | [视频](https://youtu.be/7GW-9ug2nvw) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture10.pdf) |
| **11** | 2026-10-28 | [第 11 讲：智能体需要什么数据（What Data Do Agents Need?）](./11-what-data-do-agents-need.md) | John Yang | [视频](https://youtu.be/HbgZFwWj4vY) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture11.pdf) |
| **12** | 2026-11-02 | [第 12 讲：数据筛选与质量控制（Data Selection & Quality）](./12-data-selection-and-quality.md) | John Yang | [视频](https://youtu.be/y2cwbmOy12U) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture12.pdf) |
| **13** | 2026-11-04 | [第 13 讲：评测基础与基准设计（Evaluation Fundamentals & Benchmark Design）](./13-evaluation-fundamentals-and-benchmark-design.md) | John Yang | [视频](https://youtu.be/_iVIugwpiUI) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture13.pdf) |
| **14** | 2026-11-09 | [第 14 讲：吴恩达炉边对话（Fireside Chat with Andrew Ng）](./14-fireside-chat-with-andrew-ng.md) | Andrew Ng & Diyi Yang | [视频](https://youtu.be/aDHf1r6ZZRA) · *无 PDF* |
| **15** | 2026-11-11 | [第 15 讲：LLM-as-a-Judge 与评测基础设施（LLM-as-Judge & Evaluation Infrastructure）](./15-llm-as-judge-and-evaluation-infrastructure.md) | John Yang | [视频](https://youtu.be/J61-q-mk9y0) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture15.pdf) |
| **16** | 2026-11-16 | [第 16 讲：客座讲座——SWE-bench 是如何建成的（Guest Lecture: SWE-bench）](./16-guest-lecture-swe-bench.md) | Carlos Jimenez, Alexander Wettig & John Yang | [视频](https://youtu.be/heiGKFgvJvk) · *无 PDF* |
| **17** | 2026-11-18 | [第 17 讲：智能体安全与护栏（Agent Safety & Guardrails）](./17-agent-safety-and-guardrails.md) | Diyi Yang | [视频](https://youtu.be/svGRZtwuUs4) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture17.pdf) |
| **18** | 2026-11-30 | [第 18 讲：编程与软件工程智能体（Coding & Software Agents）](./18-coding-and-software-agents.md) | John Yang | [视频](https://youtu.be/kx6314HoVPI) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture18.pdf) |
| **19** | 2026-12-02 | [第 19 讲：主动智能体（Proactive Agents）](./19-proactive-agents.md) | Diyi Yang | [视频](https://youtu.be/qGPH0rxoBwE) · [Slides](https://web.stanford.edu/class/cs329z/slides/lecture19.pdf) |

---

## 目录结构说明

```text
stanford-cs329z/
├── index.md                                         # VitePress 电子书首页
├── README.md                                        # 全书总目录（本文件）
├── 01-introduction-what-are-agentic-systems.md      # 第 01 讲正文
├── ...
├── 19-proactive-agents.md                           # 第 19 讲正文
├── lec01/ ... lec19/
│   └── slides_png/slide_XX.png                      # 正文引用的 172 张高清幻灯片截图
├── .vitepress/
│   ├── config.mts                                   # VitePress 站点配置（侧边栏、检索、MathJax）
│   └── theme/
│       ├── index.ts                                 # 自定义主题（幻灯片点击放大灯箱）
│       └── custom.css                               # 中英文书稿排版与深浅色样式
├── scripts/
│   ├── build-pdf.py                                 # Pandoc + Typst 整书 PDF 构建脚本
│   └── typst-header.typ                             # Typst 书籍排版样式定义
├── .github/workflows/deploy.yml                     # GitHub Pages 自动构建与整书 PDF 发布工作流
├── package.json                                     # pnpm 脚本与依赖声明
└── pnpm-lock.yaml                                   # pnpm 依赖锁文件
```

## 本地预览与 PDF 构建

```bash
pnpm install            # 安装依赖
pnpm run docs:dev       # 本地启动 VitePress 阅读预览
pnpm run docs:build     # 构建静态站点到 .vitepress/dist/
pnpm run docs:pdf       # 使用 Pandoc + Typst 生成整书 PDF（需安装 pandoc、typst 与 Pillow）
```
