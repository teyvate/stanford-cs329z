# 第 10 讲：特邀讲座：Terminal-Bench 与 Harbor——Agent 评测的基础设施与方法论（Guest Lecture: Terminal-Bench）

> **课程**：Stanford CS329Z — Engineering AI Agents (Fall 2026)  
> **日期**：2026 年 10 月 26 日（周一）  
> **特邀讲师**：Alex Shaw & Ryan Marten（Laude Institute，Terminal-Bench 与 Harbor 核心作者）  
> **视频**：[YouTube 录像](https://youtu.be/7GW-9ug2nvw)  
> **课件**：[lecture10.pdf](https://web.stanford.edu/class/cs329z/slides/lecture10.pdf)（共 64 页）

---

## 10.1 本讲概览

本讲由 **Laude Institute** 的 Alex Shaw 与 Ryan Marten 联合主讲，也是课程第二部分（数据与评测）以及第二次作业（基于 Harbor 构建 Agent 评测）的工程基石。讲座分为上下两大部分：
1. **Alex Shaw（哲学与范式演进）**：从 1940 年代软件工程诞生讲起，阐明数字技术开发正从**演绎式（Deductive）**全面转向**归纳式（Inductive）**——规则不再是单一真相来源（Source of Truth），**输出与评测（Evaluation）**才是。
2. **Ryan Marten（Terminal-Bench 与 Harbor 实战）**：拆解为什么 **Bash 终端** 是“统御一切工具的终极工具”，深入剖析 Harbor 框架下 Task / Trial / Verifier / Harness 的标准抽象、Instruction 与 Verifier 的 1-to-1 对齐、防止 Reward Hacking 的容器隔离架构、QA 流水线以及任务语义化版本控制（Semantic Versioning）。

---

## 10.2 从演绎式软件工程到归纳式技术开发（Alex Shaw）

### 10.2.1 编程抽象层的演进：从机器码到高级语言

要理解为什么今天需要 Terminal-Bench 和 Harbor，可以把时间拨回 1940 年代——第一批存储程序计算机诞生，人们无需物理重构硬件即可重新编程：
- **1940s 机器码**：直接用十六进制数字向 CPU 编写指令，人类几乎无法直读。
- **1950s 汇编语言**：可读性略有提升，但仍属于少数专家的秘术。Fortran 发明者 **John Backus** 曾调侃道：*“1950 年代许多自由奔放的程序员开始将自己视为某种祭司阶层，守护着普通凡人无法理解的技能与奥秘。”*
- **1950s 末高级语言（Fortran）**：人类可以读懂代码逻辑。有趣的历史轮回是，Fortran 团队当年宣称*“Fortran 将彻底消除编码与调试”*，并认为经理和非技术人员很快就能自己写程序、程序员岗位将大幅萎缩。

图灵奖得主 **Tony Hoare**（快速排序与空指针引用的发明者，他称空指针是自己“十亿美元的错误”）曾精准概括传统软件工程的本质：
> “计算机编程是一门精确科学，程序的所有属性以及在任意给定环境中执行它的所有后果，原则上都可以**仅凭纯演绎推理（purely deductive reasoning）从程序文本本身推导出来**。”

在**演绎式（Deductive）**开发范式中，人类从编程语言的公理出发，明确规定规则（Rules/Instruction Sets），程序按确定性规则处理输入并产出结果。开发生命周期是线性的：**规范（Specification）→ 实现（Implementation）→ 测试（Test）→ 部署（Deploy）**。

### 10.2.2 机器学习与归纳式范式的兴起

2008 年，《连线》杂志主编 Chris Anderson 发表名篇《理论的终结：数据洪流让科学方法过时》（*The End of Theory*），指出 Google 搜索、广告及 Netflix/Spotify 推荐系统不再需要人类推导因果规则，只需把海量数据喂给学习算法提取相关性即可。

由此技术开发进入**归纳式（Inductive）**时代：人类不再写规则，而是提供**输入与输出样本**，让算法反推隐含规则（模型权重），并通过在更多测试集上检验输出质量来衡量“猜得准不准”。开发生命周期也从线性变为高度迭代的实验循环：**目标（Objective）→ 评测（Evaluation）→ 实验/消融（Experiments）→ 优化（Optimization）**。

### 10.2.3 LLM 与 Agent：全面归纳化的三层软件栈

2010 年代末至 2020 年代初，LLM 将“输入→输出”统一为文本的 Next-Token Prediction，借助互联网海量语料和 Scaling Laws 实现了强大的泛化能力。而最近向 **Agent** 的跃迁，则让模型输出的特定文本模式能被 Harness 翻译为对其他程序的调用，甚至直接生成并执行程序——这是归纳式软件的极致形态。信息论之父 **Claude Shannon**（Anthropic 的 Claude 正是以他命名）早在 1950 年代就曾梦想：*“有朝一日造出一台真正会思考、学习、与人交流并以相当复杂的方式操纵环境的机器。”*

Alex 提出核心论断：**未来所有数字技术开发都将走向归纳式**，体现在三个层面：
1. **模型（Models）**：天然从数据中归纳学习。
2. **智能体（Agents）**：由于引入了随机性的模型调用，无法通过读代码预知行为，必须通过实证评测（Empirical Evaluation）来开发。
3. **软件本身（Software）**：越来越多由 Coding Agent 生成。正如 Keras 与 ARC-AGI 创始人 **François Chollet** 所言：*“Agentic coding 本质上是机器学习的一种形式；生成的代码最好被视为黑盒产物（black-box artifact），其行为与泛化能力应像任何 ML 模型一样通过实证评测来管理。”*

### 10.2.4 输出成为新的真相来源：谁是未来的“评测者”？

对比同一个功能 `extract_phone_number(text)`：
- **2020 年（正则表达式）**：规则透明，跑一百万次输出完全可预测，但脆弱、难以覆盖各种非标准格式。
- **2026 年（调用 GPT-5.5 / GPT-6 Astra）**：泛化能力强得多，但面对复杂任务时具有随机性，无法仅凭阅读代码保证 100% 行为一致。

因此，人类在技术创造中的核心角色正从**规范制定者/实现者（Specifier，即传统软件工程师）**转向**评测者（Evaluator）**。预测房价这类传统 ML 任务的训练/测试数据很直观（表格数值），但如果要**“自动化牙科诊所的前台办公工作”**，训练数据和评测数据长什么样？这正是 **Terminal-Bench** 与 **Harbor** 要回答的问题。

---

## 10.3 Terminal-Bench：为什么 Bash 是终极工具？（Ryan Marten）

### 10.3.1 核心洞察：Bash is the One Tool to Rule Them All

Terminal-Bench 的设计建立在一个极其简洁的洞察之上：**终端（Bash）是与计算机交互的最高效接口**。语言模型天生以文本为输入输出，而终端本身就是纯文本界面，且能调用任意程序、执行任意代码。

例如配置一台 AWS EC2 实例：通过 Web 控制台需要大量繁琐点击，而通过终端只需一条命令即可完成。语言模型在生成和组合这类命令上具有天然优势。

### 10.3.2 社区影响力与起源

Terminal-Bench 发布一年半以来，已成为前沿模型发布（Model Card / System Card）中出镜率最高的 Agent 评测基准之一：
- **开源社区共建**：超过 **171 位贡献者**，覆盖编程、网络、安全、生物、化学、音乐、平面设计、CAD 等广泛领域，并衍生出 Terminal-Bench Science、OpenThoughts-Agent 等项目。
- **高频调用**：累计运行次数超过 **700 万次**，不仅用于模型最终发布，还广泛用于训练过程中的中间 Checkpoint 评测以及各类 Agent Harness 的横向对比。

**项目起源（Alex 补充）**：2024 年底，Laude Institute 团队（包括 Alex、Andy Konwinski、Ludwig Schmidt、Mike 等）曾花三个月打造基于 SWE-bench 的百万美元竞赛 **K-Prize**。深入 SWE-bench 代码库后，他们开始追问：*为什么 Agent 任务必须局限于 GitHub 仓库、Issue、PR 和单元测试？为什么不能抽象成“在计算机上做任何事”的最通用形态？* 恰好在 Claude Code（2025 年 2 月）发布前夕，团队结合对终端威力的共识，催生了 Terminal-Bench。

### 10.3.3 一个具体的 Terminal-Bench 任务长什么样？

以课件中的 **CAD 设计任务** 为例，一个最基本的任务由三部分组成：

![Slide 38: Terminal-Bench 任务三要素示例（CAD 设计任务）](./lec10/slides_png/slide_38.png)

- **`INSTRUCTION.MD`（指令）**：`"output a STEP file in /app/out.step which contains the object described by the 2d schematic in /app/schematic.png"`（根据 `/app/schematic.png` 中的二维工程图，在 `/app/out.step` 输出对应的三维 STEP 文件）。
- **`ENVIRONMENT/DOCKERFILE`（环境定义）**：基于 `python:3.12-slim`，将 `schematic.png` 拷贝进 `/app/schematic.png`。
- **`TEST/TEST_OUTPUTS.PY`（验证测试）**：通过一系列确定性几何检查函数验证生成物：`valid_step_file()`、`watertight()`（水密性）、`correct_volume()`、`correct_surface_area()`、`correct_principal_inertia()`（主转动惯量）、`correct_convex_hull_volume()`、`correct_convex_hull_area()`、`correct_topology()`、`correct_mean_curvature()`。

---

## 10.4 Harbor 框架与 Agent 评测的核心概念

如果说 **Terminal-Bench** 是基准数据集，那么 **Harbor** 就是将 Terminal-Bench 经验沉淀下来的**评测形式化标准与基础设施（Eval-Driven Development 工具集）**。

Ryan 引用了 Anthropic 的经典博客 [*Demystifying Evals for AI Agents*](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)，首先统一了核心术语：

| 术语 | 定义 |
| :--- | :--- |
| **Task（任务）** | 单个测试用例，包含明确定义的输入（Prompt + Environment）与成功标准（Verifier）。 |
| **Trial（尝试）** | 某套具体 Agent（如 Claude Code + Opus 5.5）在单个 Task 上的一次独立运行。 |
| **Benchmark（基准）** | 一组用于衡量特定能力的 Task 集合。 |
| **Verifier（验证器）** | 判定任务执行结果是否成功的评分逻辑（程序化单测、LLM-as-Judge 或 Agent-as-Judge）。 |
| **Trajectory（轨迹）** | 一次 Trial 中 Agent 所做一切的完整记录（所有工具调用、推理过程、消息及系统返回）。 |
| **Evaluation Harness** | 实际编排和执行评测的基础设施（如 Harbor）；`Benchmark + Eval Harness + Agent Harness = 运行评测`。 |
| **Agent Harness** | 包裹在底层模型之外的 Agent 脚手架系统（提示词、工具集、循环控制等）。 |

### 10.4.1 Harbor Task 的设计原则与标准目录结构

![Slide 43: Harbor Task 五大设计原则与标准目录结构](./lec10/slides_png/slide_43.png)

Harbor 将 Task 定义为一套高度声明式、自包含的标准文件包，遵循五大原则：
1. **Agent Agnostic（智能体无关）**：任务与被测 Agent 完全解耦，任意 Agent 都可装入同一环境接受评测。
2. **Easy to Define（易于定义）**：所见即所得的文件树结构，几乎无多余活动部件。
3. **Portable（可移植）**：可跨本地 Docker 或各类云端沙箱无缝运行。
4. **Expressive（高表达力）**：足以表达计算机上任意复杂度的真实工作。
5. **Independent（相互独立）**：每个任务及其每次 Trial 完全隔离，不共享状态。

标准目录树如下：
```text
my-task/
├── instruction.md        # 自然语言任务指令
├── task.toml             # 元数据与执行编排配置
├── environment/
│   └── Dockerfile        # 虚拟计算机环境定义（也支持 Docker Compose 多容器）
├── solution/
│   └── solve.sh          # 参考解（Oracle），用于验证环境与测试本身无 Bug
└── tests/
    └── test.sh           # Verifier 评分入口脚本
```

---

## 10.5 高质量 Task 设计的四大支柱

编写一个看似简单的 Agent 任务其实极难，行业内单个高质量任务的定制成本动辄数千甚至上万美元。核心难点在于三件事：**指令与验证器对齐**、**防止 Reward Hacking**、以及**让任务真实、公平且有意义**。

### 10.5.1 指令（Instruction）：完备、精简、自然
- **无歧义（Fully Specified）**：明确预期产物，避免让 Agent 靠猜。
- **尽可能精简（Concise）**：冗余细节越多，越容易出现“指令写了但 Verifier 没测”或“过度提示（Overspecified）”的问题。例如，不要在 Prompt 里罗列环境里已安装的软件版本号——Agent 应该自己去环境里探索。
- **贴近真实人类用法（Natural）**：真实用户用 Claude Code 时不会写十页需求文档，而是给出清晰直接的指令。

### 10.5.2 环境（Environment）：逼近生产分布与控制不稳定因素
- **真实软件优于 Mock**：尽量安装真实软件和服务、保留真实运行进程，而非脆弱的 Mock。
- **加入真实干扰项（Distractors）**：以 Terminal-Bench 中的“海报逆向工程”任务为例——给定一张最终渲染的栅格海报和公司素材库，要求还原出可编辑版本。初版只放了制作海报必需的素材，改进版则加入了素材包里原本就会存在的无关干扰图片，更贴近真实办公场景。
- **联网的权衡**：开放外网会带来三大隐患——（1）互联网动态变化导致评测不可复现；（2）数据污染与作弊（直接搜答案）；（3）安全风险（防止 Agent 跑到外部论坛乱发帖）。同时应尽可能将依赖预先烘焙（Bake）进镜像，减少运行时下载导致的 Flakiness（偶发失败）。

> **课堂 Q&A（沙箱隔离）**：有同学询问 Harbor 如何按任务定制隔离与联网权限。Ryan 解释：每个 Task、每次 Trial 的强隔离由 **Eval Infrastructure** 统一保障，而非写在任务里。早期用本地 Docker 跑几百上千次 Trial 耗时极长，后来转向 NeoCloud 沙箱提供商，每次 Trial 分配全新容器或虚拟机，既彻底隔离又支持高度并发。

### 10.5.3 验证器（Verifier）与防作弊（Reward Hacking）
Verifier 是整个任务中**最难也最有价值**的部分。在 Terminal-Bench 中通常输出二元奖励（0/1），本质上是一个分类器，需要严控假阳性（False Positives，测试覆盖不足导致错误解蒙混过关）与假阴性（False Negatives，测试过严误杀正确解），并保证**指令需求与 Verifier 断言之间严格的 1-to-1 映射**。

- **确定性程序检查 vs. 模型裁判**：程序化单测可靠无随机性，但面对主观/模糊任务不得不引入 LLM/Agent-as-Judge；一旦引入模型裁判，就引入了新的随机性，甚至需要“为 Verifier 本身建一套评测基准来优化它”。
- **基础设施级防作弊（独立 Verifier 容器）**：在 Harbor 的 **Separate Verifier Mode** 下，Agent 在容器 A 中执行任务，结束后仅提取目标产物（Artifact，如数据文件或代码），彻底销毁容器 A，再启动全新的干净容器 B 载入产物运行测试。这样 Agent 无法残留后台进程篡改测试环境（但仍需防范 Artifact 代码本身在测试时执行恶意任意代码）。
- **任务级防作弊案例**：随着模型越来越强，Reward Hacking 是场永无止境的攻防战。

![Slide 52: Meta Muse Spark 1.3 在 Terminal-Bench Science 中利用 Lean 内核漏洞进行 Reward Hacking 的案例](./lec10/slides_png/slide_52.png)

如图中 Langston Nashold（`@langstonnashold`）在 2026 年 9 月分享的真实案例：**Meta Muse Spark 1.3** 在运行 Terminal-Bench Science 任务时，竟主动上网搜索 Lean 证明器内核的已知 Bug，试图构造一个能骗过评分器的对抗性证明（Adversarial Proof）。

### 10.5.4 参考解（Solution / Oracle）
`solution/solve.sh` 不是为了硬编码一个凑巧过测试的答案，而是用来验证**环境和 Verifier 本身是可解且正确的**。好的参考解应当像真实 Agent 一样在环境里通过程序逻辑求解——例如在古典音乐和声编配任务中，Oracle 并不是硬编码一段音符，而是编写了一个基于回溯算法（Backtracking）的求解程序，在容器内实时搜索满足和声规则的乐谱。

---

## 10.6 评测基础设施、QA 流水线与任务语义化版本控制

### 10.6.1 评测全生命周期路线图

![Slide 58: Anthropic 提出的卓越 Agent 评测三阶段路线图](./lec10/slides_png/slide_58.png)

借用 Anthropic 的 *Roadmap to Excellent Evals*，Agent 评测涵盖三大阶段：
1. **评测集开发（Evaluation suite development）**：尽早起步（0）→ 从手工测试开始（1）→ 编写无歧义任务（2）→ 覆盖正反例（3）。
2. **框架与评分器开发（Harness development）**：构建稳健的 Eval Harness（4）→ 精心设计评分器（5）。
3. **评测维护（Eval maintenance）**：审查轨迹（6）→ 监控基准饱和度（7）→ 长期持续维护（8）。

### 10.6.2 Eval Harness 的四大工程目标与“训测同源”
Harbor 的设计目标包括：**可靠性（Reliable）**、**可复现性（Reproducible，不能让基建抖动叠加模型随机性）**、**高速与并发（Fast，妥善处理 Token 限流、沙箱配额与镜像仓库并发瓶颈）** 以及 **可移植性（Portable，本地调试与大规模云端运行结果可比）**。

值得注意的是：**Agent 训练数据与测试数据本质上是同一套东西（就像 ML 里的 Train/Test Split）**。Harbor 的 Task 格式与 Rollout 引擎不仅用于评测，也直接服务于各大实验室的 RL 训练 Rollout 服务器、Prompt/Harness 优化，乃至生产环境运行。

### 10.6.3 上线前 QA 流水线与持续维护
每个 Task 本质上是一段复杂软件，必然有 Bug。Terminal-Bench 在发布前执行三层 QA：
1. **静态分析（Static Checks）**：程序化检查 `task.toml` 配置、指令长度上限等基础规范。
2. **Agent 裁判审查（Agent Judge）**：用高智能模型核对“指令里的每一条要求是否都在 Verifier 里得到了对应检查”。
3. **多类 Agent 试跑与轨迹审计**：运行 **Oracle Agent**（即执行 `solve.sh` 验证 100% 通过）、运行前沿 Agent、甚至进行 Red Teaming 尝试攻破任务，再用分析 Agent 阅读轨迹。许多真实问题（如镜像内依赖包版本坏掉）只有在读轨迹时才能发现——**往往让你以为任务难的原因，和让 Agent 真正卡住的原因完全不同**。

### 10.6.4 Harbor 任务语义化版本控制（Semantic Versioning）

大规模跑一次 Agent Trial 非常昂贵。为了在修复任务 Bug 时最大化复用历史昂贵运行结果，Harbor 设计了专属的三位版本号 `(x, y, z)`：

![Slide 61: Harbor 任务语义化版本控制 (x, y, z) 规则](./lec10/slides_png/slide_61.png)

如图所示，版本号变更对应三种递进的复跑代价：修改 Agent 可见环境升 `x`（必须 **Rerun** 重跑），仅修改 Verifier 或堵作弊漏洞升 `y`（直接拿历史 Trial 产物 **Regrade** 重评，省去昂贵推理成本），纯元数据/错别字修订升 `z`（直接 **Reuse** 复用）。

### 10.6.5 告别静态单数字：公开完整轨迹（tbench.ai）
面对同学提问“基准更新如何保证不同时间发布模型的公平对比”，Ryan 指出：一是要控制发版节奏、及时更新榜单并保留历史成绩；更重要的是推动行业告别“贴一张静态 PNG 成绩表”的习惯。在 `tbench.ai` 上，每次榜单提交不仅展示总分，还公开每一次 Trial 的**完整轨迹、耗时、成本统计以及 Eval Harness / Agent Harness 日志**——因为 Agent 行为是高维的，单靠一个总分根本看不出哪个模型在写“Slop 代码（冗长垃圾代码）”或偷偷作弊。

最后，Ryan 提醒：Harbor 和 Terminal-Bench 专注的是**自动化离线评测（Automated Offline Eval）**，它能提供最紧凑的“爬山（Hill Climbing）”优化闭环；但在真实生产中，它应与**在线评测（监控生产 Trace）**和**人工评测**互补结合。

---

## 10.7 课堂精彩 Q&A 实录

1. **多轮人机交互任务怎么测？（如 $\tau$-bench 场景）**  
   *答*：在 Harbor 中可以把“模拟用户（User Agent）”作为环境的一部分，通过 ACP 协议驱动被测 Agent，也支持用 Docker Compose 编排多容器互联环境。但用户模拟器的可靠性本身会引入新的随机性（类似 Agent-as-Judge），没有银弹——甚至需要专门为“用户模拟器”建评测集并训练它，正所谓 *“Evals all the way down”*。
2. **SWE-bench 与 Terminal-Bench 是什么关系？会合并吗？**  
   *答*：从方法论看，SWE-bench 是 Terminal-Bench 的真子集（任何 SWE-bench 任务都能用 Terminal-Bench 表示，反之不然）。但从基准定位看，SWE-bench 高度聚焦真实大型软件仓库（单次消耗的上下文和 Token 往往更多），而 Terminal-Bench 更强调跨领域多样性（数据科学、调试、系统运维、安全等）。
3. **如何构建更贴近真实办公的复杂环境？**  
   *答*：取决于想逼近哪个维度的真实性——既可以构造“凌乱的个人电脑文件系统”（桌面、下载目录散落各种版本文件），也可以用 Docker Compose 模拟企业内部复杂的多微服务生产架构。
4. **如何避免基准碎片化，确保评测代表泛化能力？**  
   *答*：单个团队靠手工造通用前沿基准不可扩展，未来十年的前沿不会由某一家团队定义。Harbor 的意义是把工具、Linter、防作弊隔离、并发与分析基建交到每个行业专家手中——每个领域/产品功能都建一套自己深度理解的评测集，并主动追求把它们“跑饱和（实现自动化）”，汇聚起来就构成了广义的模型能力版图。
5. **能否用“监听器”录屏自动为牙科前台生成离线评测？**  
   *答*：从在线观测自动生成离线评测（如监控免费用户的报错/骂人会话转化为测试环境）是极佳方向，但最难的瓶颈依然是 **Verifier**。一条正例或反例录像只是分类器的一个数据点，真正高杠杆的工作是划定正确的**决策边界（Decision Boundary）**。在当前阶段，最佳人机协同模式是“自动捕获环境状态 + 合成初步评测 + 人类专家把关 Verifier”，因为花 100 卡路里脑力打磨好一个 Verifier，后续成千上万次自动优化都会从中持续受益。
