# 第 5 讲：Agent 框架与编排（Frameworks & Orchestration）

- **课程**：Stanford CS329Z: Engineering AI Agents (Fall 2026)
- **主讲**：Michael Ryan（讲义合著：Diyi Yang, Michael Ryan, John Yang）
- **日期**：2026 年 10 月 7 日（Wed Oct 7）
- **课程视频**：[DSPy vs. LangGraph: AI Agent Frameworks Explained](https://youtu.be/q0Q-Hy8TTps)
- **官方讲义**：[lecture05.pdf](https://web.stanford.edu/class/cs329z/slides/lecture05.pdf)
- **随堂代码仓库**：[github.com/cs329z/lecture5-frameworks](https://github.com/cs329z/lecture5-frameworks)

---

## 5.1 为什么需要框架抽象？从手写反向传播到 Agent 工程化

今天是一堂高度贴近实战的编程课，主题是**框架与编排（Frameworks & Orchestration）**。

先做一个类比：大家都用过 PyTorch。如果只用原生 Python 和 NumPy 手写神经网络的反向传播，你必须亲自推导并编写每一层权重的梯度计算；而在 PyTorch 中，你只需写好前向传播（forward pass），最后调用一行 `loss.backward()` 即可。底层的数学依然存在、依然值得理解，但你不必每次从零手写。**框架的价值就在于把底层系统细节抽象封装起来**。在整门课的其他章节里，我们会深入拆解底层机制；而今天的目标，是掌握工业界主流的 Agent 工程框架与编排工具。

### 5.1.1 什么是“工程化构建”AI 系统？（三大支柱与自主性光谱）

“拼凑出一个能跑的 Agent”与“**工程化（Engineer）**一个 AI 系统”有本质区别。搭建一个原型可以不需要数据和评估，但真正工程化的 AI 系统必须同时立起三大支柱：
1. **系统/模型本身（System or Model）**：语言模型、复合 AI 系统或 Agent；
2. **数据（Data）**：训练数据、采样轨迹（rollouts）、示范样本（demonstrations）、人类反馈等——既用于改进系统，也由系统运行产生；
3. **评估与指标（Evaluation & Metrics）**：通过率（pass rate）、精确匹配（exact match）、LLM-as-a-Judge 等。

将各类工具放到**自主性光谱（Spectrum of Agency）**上，我们可以清晰看到整个框架生态的全景：

![Slide 16: Agent 框架生态全景——模型、工作流、Agent 与可靠性/可观测性层](./lec05/slides_png/slide_16.png)

- **最左侧：模型调用层（Model）**：模型只是更大软件系统中的一个小零件，对应 OpenAI API、Anthropic API、LiteLLM 等；
- **中间：工作流 / 复合 AI 系统（Workflow / Compound AI System）**：将多次模型调用、路由与循环串联起来，**控制流（control flow）掌握在开发者编写的程序代码手里**，代表框架如 **DSPy** 和 **LangGraph**；
- **最右侧：自主 Agent（Agent）**：**控制流交由 AI 模型本身决定**（自主决定调什么工具、何时循环），代表如 **SWE-agent**、**OpenHands** 等开源 Agent Harness（当然，DSPy 和 LangGraph 也能构建 Agent，边界存在交融）；
- **横跨顶层的两大工程保障层**：
  - **可靠性 / 持久化编排（Reliability）**：如 **Temporal**，确保长程运行任务在崩溃后自动恢复自愈；
  - **可观测性（Observability）**：如 **Langfuse**、**MLflow**、**LangSmith**，将调用链路、报错与轨迹透明地暴露给开发者排查调试。

*(课堂问答补充：有同学问可观测性与可靠性的区别？老师指出，两者在实践中常有重叠，但核心分界在于：**可观测性负责把轨迹和错误呈现给你去人工定位修复，而可靠性工具则在此基础上内置自动重试、崩溃恢复与自愈机制，让系统持续跑完**。另外，DSPy、LangGraph、Temporal 等并非冷门玩具库，而是当前 AI Agent 工程师招聘 JD 中的高频必备技能。)*

---

## 5.2 工作流与编程框架（一）：DSPy 实战详解

全堂课的代码演示围绕同一个具体场景展开：我们用 Claude 构建了一个迷你日历应用 **TinyCal**（提供添加、删除、移动日程等 API），分别用 DSPy、LangGraph 和 Temporal 实现“从邮件自动提取日程并写入日历”的工作流与 Agent。

Michael 坦承自己曾参与过 DSPy（尤其是优化器部分）的研发，因此对它很有感情。DSPy 的全部设计围绕三个核心概念展开：

![Slide 22: DSPy 三大核心抽象——Signatures、Modules 与 Optimizers](./lec05/slides_png/slide_22.png)

1. **Signatures（签名，定义 What）**：严格声明语言模型的输入与输出契约；
2. **Modules（模块，定义 How）**：将签名与程序逻辑、推理策略（如直接预测、思维链、ReAct）组合成可调用函数；
3. **Optimizers（优化器）**：基于数据和评估指标，自动优化程序中的提示词或模型权重。

### 5.2.1 Signatures：类型化的输入输出契约

最简单的字符串签名只需一行：`dspy.Predict("message -> response")`。若用于情感分类，写成 `"message -> sentiment"` 虽然能跑，但输出可能出现大小写不统一（如 `positive` vs. `Negative`）。解决方法是引入**强类型签名**（或直接升级为 `dspy.Signature` 类）：

```python
class ExtractEvent(dspy.Signature):
    """Extract event details from the email."""
    email: str = dspy.InputField()
    event_name: str | None = dspy.OutputField()
    date: datetime.date | None = dspy.OutputField()
    start_time: str | None = dspy.OutputField(desc="Use 24-hour clock")
    duration_minutes: int | None = dspy.OutputField()
```

**课堂密集问答要点**：
- *DSPy 如何强制模型遵守签名格式？* 通过内置的 **Adapters（适配器）**确定性地（非 LLM）将签名转换为结构化提示词模板并校验解析。默认先用 ChatAdapter，失败后自动回退到 JSONAdapter，开发者也可自定义适配器。
- *模型怎么知道字段的语义？* 仅靠**变量名、类型注解、字段的 `desc` 描述**以及类的 **docstring**（DSPy 将类的 docstring 直接作为该模块的 System Prompt）。
- *为什么把 System Prompt 写在 docstring 里而不是作为一个字段？* 助教与老师共同解释：因为每个 Signature 只能有一个系统提示词，写在 docstring 里从语法结构上杜绝了用户声明多个或类型写错（如标成 `float`）的可能，读起来也直观；不过同学也敏锐指出，这在某种程度上模糊了“文档注释”与“可执行代码”的边界。

### 5.2.2 Modules：推理策略与 Python 逻辑组合

同样的 `ExtractEvent` 签名，把 `dspy.Predict` 换成 `dspy.ChainOfThought(ExtractEvent)`，DSPy 就会自动在目标输出字段之前插入一个 `reasoning` 字段，强迫模型先推理再填表。

更强大的是像写 PyTorch `nn.Module` 一样继承 `dspy.Module`、实现 `forward()` 方法，将多个 LLM 模块与普通 Python 控制流无缝结合：
- 在 `UpdateCalendarFromEmail.forward(email)` 中，先调用 `self.extract(email)` 提取事件；
- 用普通 Python `if` 判断如果缺少名称/日期/开始时间就直接返回“未找到事件”；
- 否则调用另一个 `self.pick_emoji` 模块挑一个最合适的表情符号（如“牙医”匹配 🦷），再调用 `TinyCal` SDK 写入日历。

### 5.2.3 Optimizers：用数据与指标自动“编译”提示词

接下来是 DSPy 最惊艳的能力。刚才用 `GPT-5.4-nano` 在 20 封测试邮件上拿到了 **100%** 准确率；如果我们想换一个更便宜、可本地部署的小型开源模型 **Gemma 3 12B** 呢？
- 准备 50 封带真值标注的合成邮件（30 条训练集、20 条测试集）封装为 `dspy.Example`；
- 编写精确匹配评估函数 `event_metric(gold, pred)`：核对日期、开始时间和时长是否全对，若出错还可以返回**纯文本诊断反馈（feedback）**告诉优化器错在哪里；
- **优化前**：Gemma 3 12B 仅凭一句原始 docstring，在测试集上准确率只有 **55%（11/20）**；
- **运行 GEPA 优化器后**：利用教师模型（GPT-5.4-nano）在训练集上多轮 rollout、反思并自动重写出一套详尽规范的新指令，**未动一行代码也未微调权重，Gemma 3 12B 在留出测试集上的准确率直接飙升至 100%**！

**课堂问答要点**：
- *优化一次要消耗多少 token？* 通常需要跑几百次 rollout，大约在百万 token 量级，但这是**一次性离线投入**，优化完成后即可长期低成本运行小模型。
- *会不会过拟合评估集？* 会！因此完全适用经典机器学习纪律——严格划分 Train / Dev / Test，优化器只能看训练集，在留出测试集上验收。
- *优化器会不会吐出怪异的“乱码/越狱”提示词？* 早期确实出现过，例如曾有优化器为了提升数学题得分，自动写出了“你是一名星际舰队舰长（Star Trek）”的荒诞人设且确实有效。随着模型变强这类现象减少了很多，但核心教训是：**如果你的评估指标存在漏洞（hackable），优化器一定会钻空子**。
- *可复现性*：DSPy 内置本地磁盘缓存，相同输入与超参数会命中缓存；若无缓存则每次优化结果非确定性。

### 5.2.4 用 DSPy 一行构建 Agent（ReAct 与 RLM）

从工作流迈向 Agent，只需将工具函数列表传给内置模块：
- **`dspy.ReAct("request -> summary", tools=tinycal_tools)`**：输入一句复杂需求“在 10 月 7 日下午课后帮我约 John 喝 30 分钟咖啡，并给所有课程加上书本 emoji”，Agent 自主完成多步查询与修改。
- **`dspy.RLM`（Recursive Language Model，递归语言模型）**：将全部 50 封（甚至百万封）邮件作为外部变量 `inbox` 放进 REPL 代码执行环境，模型不直接硬读全部文本，而是写代码（如 `grep`）在变量中检索“Gates Building”相关活动并精准定位答辩日期。

---

## 5.3 工作流与编程框架（二）：LangGraph 实战详解

接下来切换到工业界另一大主流框架 **LangGraph**。如果说 DSPy 偏重“用 Python 写控制流 + 声明式签名与自动优化”，LangGraph 则更像**显式状态机与图编排引擎**，介于 DSPy 与底层持久化编排之间。

![Slide 57: LangGraph 工作流核心模型——共享 State、节点与条件边](./lec05/slides_png/slide_57.png)

LangGraph 的四大核心原语：
1. **State（共享状态）**：贯穿整张图的共享工作空间对象（如 `TypedDict` 定义的字段集合）；
2. **Nodes（节点）**：普通的 Python 函数，接收当前 `State` 作为输入，返回需要更新的局部字段；
3. **Edges（边）**：定义控制流转，分为确定性实线边与**条件边（Conditional Edges，虚线）**——通过一个路由函数 `route(state)` 动态返回下一个节点名称（如提取出日程就走 `pick_emoji → add_to_calendar`，否则直达 `END`）；
4. **Start & End**：显式的入口与终止节点，调用 `compile()` 后即可可视化整张状态机图并执行。

在 LangGraph 中同样支持通过 `.with_structured_output(EventDetails)` 绑定结构化输出，也支持通过 `create_agent(llm, tools)` 两行代码构建基于 `Start → Model ⇄ Tools → End` 循环的 Agent（随堂演示中成功执行了“把与 John 的咖啡推迟 30 分钟”）。

**课堂对比问答（DSPy vs. LangGraph）**：
- **核心差异与选型**：DSPy 的强项在于用自然 Python 写逻辑以及强大的**自动化提示词/权重优化**；LangGraph 的强项在于**显式状态机编排、节点级重试、可观测性以及大规模分布式并行执行**（不同节点可运行在不同机器上，不同节点也可自由指定不同 LLM）。
- **二者并非互斥**：完全可以把经过 DSPy 优化后的模块，作为单个节点嵌入到 LangGraph 的编排大图里，兼得两边所长。

---

## 5.4 开源 Agent Harness 生态：脚手架如何决定成败

进入自主性光谱的最右侧——**Agent Harness（Agent 脚手架/运行壳）**。回顾第 1 讲，除了底层 LLM 和外部环境之外，围绕模型构建的工具集、记忆管理、上下文策略、执行方式和循环控制，统称为 Agent Harness。

下面横向对比四个极具代表性的开源 Agent Harness，它们体现了截然不同的工程哲学：

| Agent Harness | 工具集与执行环境 | 上下文与历史管理 | 独特设计决策 |
| :--- | :--- | :--- | :--- |
| **Mini SWE-Agent** | 极简主义：仅暴露 **1 个 `bash` 工具**；每次用 `subprocess.run` 独立执行（无状态 shell，极大简化 Docker 评测） | 完全线性的消息列表，每步结果直接追加到末尾 | 追求极简可复现，省去维护长连接终端的复杂度 |
| **OpenHands** | 保留**持久化 `tmux` 终端**（`cd`、环境变量、虚拟环境跨命令保留） | 每一步落盘为独立 JSON 事件文件，每轮动态从事件流重建发给模型的消息 | 内置**卡死检测器**：同一动作与结果连续重复 4 次即主动终止 |
| **Pi Agent** | 仅 **4 个工具**（`read`, `write`, `edit`, `bash`），系统提示词严格控制在 1,000 tokens 以内；无权限拦截系统 | **树状历史（Tree）而非线性列表**——允许回溯到任意早期消息开启新分支 | 刻意保持简单，没有 Plan 模式也没有子 Agent 工具 |
| **OpenClaw** | 作为单一长生命周期 **Gateway 进程**接管所有聊天渠道 | 通过 Markdown 文件构建人格与记忆（`AGENTS.md`, `SOUL.md`, `IDENTITY.md`, `USER.md`, `MEMORY.md`）注入系统提示词 | 每 **30 分钟定时心跳唤醒**（无事则回复 `NO_REPLY` 保持静默）；每晚 **凌晨 3 点** 后台任务整理当日笔记归档至 `MEMORY.md` |

### 5.4.1 Harness Tax：同一个模型，换个脚手架差距有多大？

![Slide 86: Terminal-Bench 2 上同一模型在不同 Harness（Pi、Codex、Claude Code）下的成本与成功率对比](./lec05/slides_png/slide_86.png)

在 Terminal-Bench 2 基准上，即使固定底层模型，不同脚手架的成本与成功率差异依然悬殊：
- **Claude Fable 5**：Claude Code 成功率最高（**75.6%**，但单次成本 \$1.55），Codex 为 **72.2%**（\$0.98），Pi 为 **71.1%**（\$1.08）；
- **Claude Opus 4.8**：Pi 与 Codex 均达到 **72.2%**（成本仅 \$0.76 / \$0.85），反而高过 Claude Code 的 **68.9%**（\$0.90）；
- **Claude Haiku 4.5**：Pi 拿下 **47.8%**，而 Codex 跌至 **31.1%**——同一小模型相差近 **17 个百分点**！

### 5.4.2 前沿探索：Meta-Harness（让模型自己写脚手架）

![Slide 88: Meta-Harness 自动搜索进化脚手架在文本分类与 TerminalBench-2 上的表现](./lec05/slides_png/slide_88.png)

最新研究 **Meta-Harness** 尝试更进一步：给定下游评估集，让 LLM 自己编写并迭代优化自己的 Harness 代码（包括按需造工具）。如图所示，在 TerminalBench-2（基于 Claude Haiku 4.5）上，模型自动优化的 Meta-Harness 达到 **37.6%**，超过 Goose (35.5%)、Terminus-KIRA (33.7%)、Mini-SWE-Agent (29.8%) 和 Claude Code (27.5%)。*(注：老师特别提醒，这类对比存在一定不公平性——Meta-Harness 针对 TerminalBench 做了专项过拟合优化，而 Claude Code 是面向通用场景设计的，需辩证看待。)*

*(课堂顺带提示：Homework 1 的核心任务就是亲手构建一个你自己的 Agent Harness，在上下文管理、工具暴露和记忆策略上做出权衡。)*

---

## 5.5 编排、持久化执行与可观测性（Temporal & Telemetry）

为什么需要重型编排与遥测？因为 LLM 能独立解决的任务时长（按人类耗时折算）正在呈指数级拉长。当一个 Agent 需要在后台连续跑几十分钟甚至几小时，如果宿主机宕机、网络抖动或某个 API 偶发超时，没有持久化基础设施的系统注定前功尽弃。

### 5.5.1 持久化执行引擎：Temporal

**Temporal** 将经典分布式软件工程的容错理念引入了 Agent 编排：

![Slide 98: Temporal 持久化执行模型——Client/Worker 与 Server 任务队列/状态存储](./lec05/slides_png/slide_98.png)

- **Activities（活动）**：可能失败的原子功能单元（例如调一次 LLM 或写一次外部日历 API）；
- **Workflows（工作流）**：将多个 Activities 串联起来的确定性编排逻辑；
- **Workers（工作节点）**：实际执行代码的工作进程；
- **Server & Storage**：服务端维护 `Activity Queue` 与 `Workflow Queue`，并将**每一步的执行历史与状态持久化落盘**。

在随堂演示（`localhost:8233` Temporal Web UI）中，Michael 故意模拟了一个不稳定的 `pick_emoji` worker：界面清晰记录了时间轴——提取日程完成后，`pick_emoji` 连续失败并自动重试了 3 次，耗时 2 秒最终恢复成功并继续写入日历，全过程无需人工干预，且每一步输入输出与时间戳都清晰可查。

### 5.5.2 可观测性框架（Observability）

除了 Temporal 自带的执行历史外，专门面向 LLM/Agent 调试与监控的可观测性平台还包括：
- **MLflow**：完整记录每次模型调用的输入、输出与调用树；
- **LangSmith**：深度集成 LangGraph 生态，追踪每次运行的 token 消耗、延迟与评估打分；
- **Langfuse**：开源可观测性平台，持续监控生产系统的长期可靠性、成本趋势与轨迹回放。

一句话总结：**把软件工程中成熟的评估、监控与持久化执行引入进来，正是“随手搭个 Agent”与“工程化构建 Agent”的分水岭**。

---

## 5.6 最佳实践与框架的局限性

课程最后总结了四条极为务实的工程最佳实践，以及使用框架时必须警惕的陷阱：

### 5.6.1 四大工程最佳实践

1. **保持简单（Keep it Simple）**：并不是所有问题都需要全自主 Agent！如果任务边界清晰（如“把所有收到的邮件自动同步进日历”），确定性的**工作流**更可靠、更好调试；只有面对开放式需求（如“当我的私人日程管家”）才需要升级到 Agent。甚至当你拥有大量高质量标注数据时，有时最右边的 Agent 和中间的工作流都不如回到光谱最左侧——直接微调一个端到端专用模型。
2. **让失败可观测、可恢复（Make Failures Observable and Recoverable）**：全面追踪模型调用、工具调用、状态变更与错误；设置严格的超时、重试上限与执行预算；更重要的是**把报错信息直接抛回给 Agent 让它自我修正**（正如 Claude Code 的做法）。
   - 前沿案例 **Shepherd**：引入一个专门的**元 Agent（Meta-agent）**充当运行时可观测与干预层（提供 `observe`, `revert`, `fork` 原语）。一旦底层执行 Agent 的编辑导致测试挂掉，元 Agent 实时拦截、回滚（revert）并分叉（fork）重试。在 CooperBench 上，引入元 Agent 后通过率从无元 Agent 的 **28.8%** 跃升至 **45.3%（Sonnet 4.6）**与 **54.7%（Opus 4.7）**；在 LiveCodeBench 上通过率也从未优化的 **30.7%** 提升至 **51.0%**。

![Slide 126: Shepherd 元 Agent 运行时监控干预架构及多基准评测结果](./lec05/slides_png/slide_126.png)

3. **以评估驱动一切（Run Evaluations）**：评估不仅是验收工具，更是优化的前提（没有 `event_metric`，DSPy 优化器就无从谈起）。尽早为你的课程项目搭建贴合**自定义业务领域（Custom Domain Eval）**的测试集——如果你在做日程助手，就测日程评估集，不要盲目去刷 SWE-bench；同时兼顾准确率、成本与延迟，务必覆盖边缘案例与故障场景，别只测一帆风顺的 happy path。
4. **把工程化当成闭环循环**：`Build → Run → Evaluate → Improve`，永远不要指望第一版就是终版。

### 5.6.2 警惕框架的三大局限性

![Slide 129: 框架抽象的局限性与经典“Show Me The Prompt”梗图](./lec05/slides_png/slide_129.png)

- **抽象掩盖底层细节**：正如那张经典的蝙蝠侠扇巴掌梗图——“我们的库 `pip install llm-magic` 能帮你获得最佳输出！”“**把底层的 Prompt 给我看！（SHOW ME THE PROMPT）**”。永远不要盲信黑盒魔法，你必须清楚底层究竟给模型发了什么。
- **复杂系统的归因困难**：当一条流水线串联起几十上百次模型调用时，定位根因极其困难，必须依赖追踪日志（traces），必要时甚至可以借助另一个 Agent 帮你审计日志。
- **外部依赖与长期维护风险**：如果系统要运行 5 到 10 年，所依赖的第三方框架能否持续维护、是否会频繁破坏性升级，都是架构选型必须权衡的现实成本。
