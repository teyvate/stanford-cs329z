# 第 18 讲：编程与软件工程智能体（Coding & Software Agents）

> **课程**：Stanford CS329Z: Engineering AI Agents (Fall 2026)  
> **讲师**：John Yang  
> **日期**：2026 年 11 月 30 日（第 10 周）  
> **视频**：[YouTube (Lecture 15)](https://youtu.be/kx6314HoVPI)  
> **幻灯片**：[lecture18.pdf](https://web.stanford.edu/class/cs329z/slides/lecture18.pdf)

---

## [00:00:05] 引言与编程智能体（Coding Agent）的极简定义

本讲是 John Yang 在 CS329Z 中的最后一讲，将把整门课串联起来的三大主线——**智能体架构（Agents）**、**数据（Data）**与**评测（Evaluation）**——收束到最具代表性的落地领域：**编程与软件工程智能体（Coding Agents）**。重点不在于罗列大家已经在作业中熟悉的基准名称，而在于揭示背后**研究范式（Research Thesis）的演进脉络**：为什么评测从函数补全走到终端交互，为什么脚手架（Harness）从极其复杂又回归到极简，以及 2027 年之后还有哪些值得做的评测方向。

### 什么是编程智能体？ [00:03:50]

硅谷 101 高速公路两旁随处可见 Claude Code、Codex 等编程 Agent 的巨幅广告，几乎每个月都有新的编程脚手架问世。拨开产品包装，**编程智能体的最小可行定义（MVP）**其实非常纯粹：

> **Coding Agent = 实例化在终端（CLI）环境中的 ReAct 循环**

- **环境（Environment）**：命令行界面（CLI / Docker 容器）。
- **动作（Action）**：模型发出 Bash 命令（或封装后的文件编辑指令）。
- **观察（Observation）**：模型接收标准输出（`stdout`/`stderr`）或检查文件系统状态变化，并据此迭代修正。

与这套脚手架相伴演化的是**任务范围**：早期聚焦于传统软件工程（补全函数、修单元测试），如今则发现“终端 + 代码”本身是一种通用的动作空间，能够承载几乎任何数字化任务。

---

## [00:07:22] 历史溯源：会写代码的机器（Machines that Code）

让机器自动写代码并非大语言模型时代的产物，而是贯穿计算机科学 70 余年的核心梦想，大体经历了三个阶段：

1. **编译器与抽象层提升**：从汇编/指令集（ISA）到 Fortran、C 再到 Python，编程语言演进的本质就是不断向上构建对人类更友好的抽象层。
2. **传统程序合成（Program Synthesis）**：
   - **演绎合成（Deductive Synthesis）**：给定严格的形式化规约（Formal Specification，类似在 Lean 中写数学证明或定义凸优化约束），寻找并**可证明正确（Provably Correct）**的程序。在卫星发射等高容错成本领域至今不可替代。
   - **归纳合成（Inductive Synthesis）**：给定一组输入-输出示例（类似早期 LeetCode），在树/图搜索空间中通过规则或遗传编程迭代逼近满足所有示例的程序。
3. **从符号方法到早期神经代码模型（2010s–2020）**：
   - **《软件的自然性（The Naturalness of Software）》**：提出关键洞察——随着 Python/JavaScript 越来越强调可读性与文档化，编程语言正无限逼近自然语言，或许很快就能跨越“把自然语言需求翻译成可执行代码”的最后一公里。
   - **表征与 Seq2Seq 时代**：BERT/ELMo 兴起后，学界将 NLP 范式迁移至代码，代表作包括 **code2vec**（Uri Alon，将代码嵌入向量空间用于检索与分类）、**NL2Bash**（Xi Victoria Lin，2018，端到端自然语言转单条 Bash 命令，仍无环境交互）、以及 **Fill-in-the-Middle（FIM）**（Daniel Fried 等，利用前后双向上下文做代码填空）。
   - **早期评测指标 CodeBLEU（Ren et al., 2020）**：仿照机器翻译的 BLEU，将原始 n-gram 匹配与加权 n-gram、抽象语法树（AST）匹配和数据流（Data-flow）匹配加权组合。

![Slide 25: CodeBLEU 架构与公式 (Ren et al., 2020)](./lec18/slides_png/slide_25.png)

$$\text{CodeBLEU} = \alpha \cdot \text{N-Gram Match (BLEU)} + \beta \cdot \text{Weighted N-Gram Match} + \gamma \cdot \text{Syntactic AST Match} + \delta \cdot \text{Semantic Data-flow Match}$$

---

## [00:20:51] 现代编程评测的三次关键跃迁（Evaluation Pt. 1）

过去五六年里，现代 AI 编程评测通过三次核心认知跃迁完成了现代化重构：

### 跃迁一：代码相似度毫无意义，必须基于执行（Execution）验证

字面高度相似的代码（例如只少了一个分号或漏掉一个阶乘的边界条件）在 CodeBLEU 上能拿高分，但实际根本跑不通；反之，实现风格完全不同但逻辑正确的代码反而拿低分。

- **风格对齐 vs. 问题求解的永恒张力**：John 提到一个现实插曲——约一年前 Claude Code 曾因在代码中塞入过多 `try-except` 语句遭到开发者吐槽。推测原因是在 RL 后训练中，模型被强激励“不要抛出未捕获异常”，于是学会了吞掉错误而非真正修复根因。究竟更看重代码像人类一样可读，还是只看重通过测试，始终是工程中的钟摆权衡。
- **HumanEval（Chen et al., 2021，随原始 Codex 模型发布）**：正式放弃 BLEU/CodeBLEU，转向**基于输入-输出单元测试的执行评测**，并形式化提出了与顺序无关的 **$\text{pass@}k$** 指标以应对神经网络采样的方差。短短五年间，业界从在简单算法题上只有 13%–30% 的通过率，飞跃到了今天从零构建完整软件系统的能力。

### 跃迁二：编程本质上是交互式的（Coding is Interactive）

HumanEval、MBPP、APPS 等早期基准依然是静态的“单步序列转换（Seq2Seq）”——相当于不让你碰电脑，直接站在黑板上一次性写完归并排序（Merge Sort）。而真实人类写代码总是依赖**持续的执行反馈**来纠错、消除歧义和拆解问题。

![Slide 37: Coding is interactive — InterCode 核心论文摘要](./lec18/slides_png/slide_37.png)

**InterCode**（John Yang 等）率先将 ReAct 范式引入代码领域，把 NL2Bash、MBPP、HumanEval 和 BIRD-SQL 装进 **Docker 容器终端**，将交互式编程形式化为标准强化学习环境：**代码即动作（Actions），执行反馈即观察（Observations）**。

![Slide 41: InterCode-Bash 与 InterCode-SQL 成功率随交互轮数变化曲线](./lec18/slides_png/slide_41.png)

从实验曲线可以看到两个深远发现：
1. **单调收益与测试时计算（Test-Time Compute）雏形**：几乎所有模型在获得终端调试机会后表现全面提升；弱模型几轮后趋于平缓，而 **GPT-4** 在 InterCode-SQL 上随交互轮数从约 10% 一路攀升至 **74%** 以上，成为早期启发测试时扩展与 GRPO/RLVR 思路的重要信号之一。
2. **暴露了“对话模型不擅长用终端”的断层**：即便允许交互，早期模型也远未达到 100%，因为它们是按人类聊天训练的，尚未针对命令行交互做过专门优化。

> **课堂 Q&A [00:31:00]：多轮交互循环中如何设计奖励信号（过程奖励 vs. 结果奖励）？**  
> **John Yang 答**：在编程领域目前主流仍是**结果奖励（Outcome Rewards）**——不管中间怎么写，只要最终代码通过测试就给分。**过程奖励（Process Rewards）**虽然听起来很美（例如奖励写文档注释），但在强 RL 压力下极易诱发 Reward Hacking（模型狂写一大段无用注释刷分）。同理，在 $\tau$-bench 等客服交互评测中，通常也只检查数据库最终状态（结果奖励），避免对“必须在 10 轮内完成”或语气做过度指令性限制。

### 跃迁三：真实软件工程远比算法题复杂（SWE-bench）

真实开源开发不是单文件补全，而是在庞大代码库中理解自然语言 Issue、定位跨文件缺陷、编写兼容补丁并通过回归测试。**SWE-bench** 利用 GitHub 天然海量且可扩展的 Issue–PR 配对，把“代码定位（Localization）”和长上下文仓库级理解推上了历史舞台。

![Slide 45: 真实开源开发案例 — Issue #14363 与 Merged PR](./lec18/slides_png/slide_45.png)

---

## [00:43:15] 编程智能体与脚手架（Harness）的演化史

随着交互式基准确立，2024–2026 年爆发了围绕**脚手架（Harness）**的深度探索，并逐步演变为今天热议的**递归自我改进（RSI, Recursive Self-Improvement）**源头：
- **2024 年**：编程 Agent 脚手架诞生年（探索工具、界面与工作流）。
- **2025 年**：让脚手架指向自身（如 Darwin Gödel Machine、斯坦福 Meta-Harness），并大规模采集轨迹反哺后训练。
- **2026 年**：从改进脚手架一路反向推进到自动改进后训练（PostTrainBench）乃至预训练（AI 做 AI 研究）。

### 1. 从 RAG 基线到 SWE-agent：ACI（智能体-计算机接口）的精雕细琢

SWE-bench 最初的论文只跑了基于 BM25 的单步 RAG 基线，直接要求模型输出 `git diff` 补丁，解决率仅 **1.31%**。直接把模型丢进原生 Bash 也频频闹笑话：
- **静默命令的“自我怀疑”**：GPT-3.5 执行 `rm -rf` 后终端正常返回空输出，模型误以为“用户生气不理我了”，连续自我否定并重复删了 10 次文件。
- **反人类的 `sed` 语法**：纯命令行编辑极易因转义符和空格出错。

**SWE-agent** 通过脚手架级干预将同一模型的解决率从 **1.31% 跃升至 12.47%**：
- **定制行号编辑工具 + 自动 Linter 拦截**：用更贴近人类对话的行号替换接口替代 `sed`；为防止模型混淆行号闭区间/开区间引入语法错误，编辑后自动跑 Python Linter，若语法损坏直接拦截并提示重试。
- **文件查看器的“金发姑娘窗口（Goldilocks Window）”**：一次 `cat` 整个千行文件会撑爆注意力，展示太少又缺上下文，需精心设计分页窗口。
- **轨迹记忆管理与轨迹分析**：通过统计数千条轨迹的首步动作分布（搜索代码 vs. `create` 复现脚本），验证 Agent 确实在进行结构化调试而非盲目试错。

> **课堂 Q&A [00:56:20]：写 Agent 论文时如何设计主实验与消融实验（Ablations）？**  
> **John Yang 答**：先完成主结果表，对于 Agent 评测建议至少重复运行 **3–5 次**以给出置信区间，向读者展示方差；消融实验受限于算力与成本，可以在有代表性的子集（如 SWE-agent 在 300 题子集上跑 5 次）上系统性地变动单个脚手架组件，证明收益并非偶然波动。

### 2. 流派百花齐放：自由智能体 vs. 固定工作流 vs. 测试时搜索

![Slide 64: 2024–2026 脚手架创新与 SWE-bench Verified 进展曲线](./lec18/slides_png/slide_64.png)

- **工作流派（Workflow-based）**：
  - **AutoCodeRover**：用预定义阶段图谱强化上下文检索与修复循环。
  - **Agentless（UIUC, Lingming Zhang 团队）**：融入传统编程语言（PL）技术，利用 AST 和语言服务器构建仓库级调用图（Call Graph）辅助定位，曾一度是 OpenAI 早期推理模型青睐的约束式范式。
- **自由智能体与生态派（Agent-based）**：
  - **OpenHands**：在 SWE-agent 的 ReAct 循环基础上构建了完善的插件基础设施（网页浏览、图像查看等），推动了 **SWE-bench Multimodal** 等跨模态任务，并证明**编程 Agent 本质上是通用 Agent（Generalist Agents）**。
- **测试时搜索派（Inference-Time Scaling）**：
  - **SWE-Search** 与 **CodeMonkeys**（斯坦福 Azalia Mirhoseini 团队）：受 $\text{pass@}k$ 启发，在推理阶段并行生成上百条 Rollout 轨迹并筛选最优补丁，验证了测试时算力的显著收益。

### 3. 回归极简：“模型吞噬脚手架（Model Consumes the Harness）” [01:07:45]

过去一两年出现了耐人寻味的钟摆回摆——**脚手架越做越薄**：
- **跨脚手架后训练（Bring Your Own Harness）**：前沿实验室不再把模型过拟合到单一脚手架上，而是同时在 Codex、SWE-agent、OpenCode、Devin 等多种脚手架上做 RL 后训练。结果是**脚手架原本作为模型短板的“临时补丁”被反向吸收进了模型权重中**——今天的模型无需专门的文件查看器，自己就知道先跑 `wc -l` 看行数再用 `head`/`tail` 分段读取。
- **Claude Code 与 mini-swe-agent**：仔细审视现代顶尖编程 Agent 的内核（包括泄露的 Claude Code 核心循环），除了插件、回滚和上下文压缩外，核心 ReAct 循环极其精简；SWE-agent 的直系继承者 **mini-swe-agent** 更是从数十万行代码瘦身到仅 **100 行代码**（纯 Bash 交互）。
- **Live-SWE-agent（即时工具合成）**：在 mini-swe-agent 的提示词里只多加了一句话——*“如果你发现自己在重复某些操作，不妨现场写个脚本把五步合成一步”*。模型现场自造工具（On-the-fly Tool Synthesis）的表现甚至超越了固定脚本，标志着我们正在摆脱对人类先验工具设计的依赖。

---

## [01:13:55] 面向未来的下一代评测（Evaluation Pt. 2）

随着 SWE-bench Verified 逼近 90%–98%（Opus 5.5 时代几乎饱和），2027 年及以后的编程评测走向何方？John 梳理了五大前沿方向：

1. **防污染与版本化演进**：SWE-bench Live（仅取最近一个月的新 Issue 杜绝预训练污染）以及 **Terminal-Bench 1.0 → 2.1 → 4.0** 的持续版本化，像维护活软件一样不断堵住 Reward Hacking 漏洞，并转向**人机协同设计题目**。
2. **从“为代码而代码”到“代码作为生成任意数字产物的动作空间”**：Terminal-Bench 1.0 中 60% 仍是传统软件工程题；到了 4.0，重心已转向用代码构建宏大产物——用 Blender/Three.js 写一部短片、从零开发一款 Mac 应用、跑完一整套后训练实验，或根据庞大 PRD 编写游戏并组织多模型锦标赛。
3. **AI 研发自动化（RSI 基准）**：**MLE-bench**、**PaperBench**、**PostTrainBench**，直接考察 Agent 能否独立跑通预训练、修改算法/数据以降低 Loss，或在数学基准上自主提升开源模型成绩。
4. **从零构建整个仓库（Coding from Scratch）**：从 **Commit0（2024）** → **NL2Repo（2025）** → **ProgramBench（2026）**，检验 Vibe Coding 能否从零复现完整复杂系统。
5. **对抗性网络安全与主动找 Bug（Proactive Coding）**：
   - **网络安全对抗评测**：红蓝攻防（如守卫网站 vs. 发起 DDoS/渗透）具有天然的**竞争性（Competitive）**，因此极难饱和。
   - **SWE-sweep / SWEeper-Bench（Kilian Lieret 等）**：不再给 Agent 一份写好症状的 Issue，而是直接扔给它一个真实代码库（如 `pandas`），要求它**自主探索代码库、发现隐藏缺陷并输出修复补丁**——把“发现问题”的重担也交给智能体，由此自然过渡到下一讲的主题：**主动智能体（Proactive Agents）**。

![Slide 82: Evaluation Pt. 2 — SWE-sweep 与 SWEeper-Bench 架构](./lec18/slides_png/slide_82.png)
