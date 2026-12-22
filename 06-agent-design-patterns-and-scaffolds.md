# 第 6 讲：Agent 设计模式与脚手架（Agent Design Patterns & Scaffolds）

- **课程**：Stanford CS329Z: Engineering AI Agents (Fall 2026)
- **主讲**：Michael Ryan（讲义合著：Diyi Yang, Michael Ryan, John Yang）
- **日期**：2026 年 10 月 12 日（Mon Oct 12）
- **课程视频**：[AI Agent Design Patterns: ReAct, CodeAct & More](https://youtu.be/JC_pLC5EX_w)
- **官方讲义**：[lecture06.pdf](https://web.stanford.edu/class/cs329z/slides/lecture06.pdf)

---

## [00:00:05] 引言：从软件工程设计模式到 Agent 设计模式

“设计模式（Design Patterns）”并非 Agent 领域的新发明。传统软件工程的经典教材（如 GoF《设计模式》）总结了 23 种可复用模式（如单例模式 Singleton），帮助工程师写出可扩展、易理解的代码。构建 Agent 系统同样需要面对大量架构决策。

但开篇要记住 Martin Fowler 的一句名言：
> **“模式都是半成品——这意味着你必须自己把它补全，并适配到你自己的环境中。”（Patterns are half-baked—meaning you always have to finish them yourself and adapt them to your own environment.）**

本讲将按五个模块展开：快速回顾工作流与 Agent 的分野、工作流五大经典设计模式及组合实战（STORM、Archon）、Agent 推理与行动模式（ReAct、Reflexion、CRITIC、CodeAct、ReWOO/LLMCompiler）、核心的上下文工程（Context Engineering）模式，最后通过极简开源脚手架 **Pi** 做完整的生产级案例剖析。

*(课堂小问：既然每次都要定制，有哪些部分是当下相对稳定、不需要推倒重来的？老师回答：由于 Agent 领域仍处于早期演进阶段，整体变化很快，但目前最持久的两个共识是 **ReAct 式的推理-行动循环** 以及 **MCP 标准化工具接口**。)*

---

## [00:03:29] 回顾：工作流（Workflows）vs. Agent

![Slide 10: 可预测性（Predictability）与自主性（Agency）的权衡曲线](./lec06/slides_png/slide_10.png)

决定架构选型的核心问题是：**控制流（Control Flow）掌握在谁手里？**

| 对比维度 | 工作流（Workflows） | 智能体（Agents） |
| :--- | :--- | :--- |
| **控制流归属** | 开发者编写的确定性代码（Code） | 大语言模型（LLM）自主决策 |
| **适应能力** | 固定的分支、路由与循环逻辑 | 根据实时环境观测（observations）动态选择下一步动作，每次执行的控制流图都可能不同 |
| **可预测性** | 高（更易复现、调试和优化） | 低（更灵活，但更难评估与收敛） |
| **最佳适用场景** | 结构清晰、可重复执行的流程 | 需要探索环境、灵活应对开放式问题的任务 |
| **客服工单示例** | 分类工单 → 检索政策 → 自动草拟回复 | 自主调查故障根因、调用工具排查并真正解决工单 |

---

## [00:06:45] 工作流五大设计模式与实战组合

Anthropic 在《Building Effective Agents》一文中总结了五种最基础的工作流模式：

1. **提示词链（Prompt Chaining）**：把大任务拆解为串联的多个 LLM 调用步骤（中间可穿插 `if/else` 门控校验）。例如拆成“先提取日程 → 再选 emoji”，本质上是**用增加延迟换取更高的准确率**，适合可自然分解的复杂任务。
2. **路由（Routing）**：前置一个分类器 LLM 充当 `switch` 语句，将输入分发给不同提示词、不同专长或不同尺寸的模型。这既能针对多类别任务做差异化处理，也能显著**降本提速**（简单数学题路由给 3B 小模型，前沿难题再交给 GPT-5.4 等旗舰模型）。
3. **并行化（Parallelization）**：在代码控制流中预先编排多路并行，分两种子模式：
   - **分段并行（Sectioning）**：将独立子任务拆开同步执行，例如聊天机器人一边生成回答、一边并行跑安全审核分类器；又如 LLM-as-a-Judge 含 10 条评分细则时并行打分，既聚焦又不增加端到端延迟；
   - **投票并行（Voting）**：对同一输入多次采样（如解数学题跑 5 次），通过聚合器取多数派结果提升可靠性。
4. **编排者-执行者（Orchestrator-Workers）**：与静态并行不同，这里由一个中心 LLM **动态决定需要拆出多少个子任务**，再分别派发给多个 Worker LLM 执行。适合事先无法预知子任务数量与形态的开放性拆解（如“从零写一个 Photoshop”，动态拆出 UI、取色器等模块）。
5. **评估者-优化者（Evaluator-Optimizer）**：一个 LLM 生成初稿，另一个 LLM（或外部验证器）审查打分并给出修改意见，反馈回生成器循环迭代直至达标。生效需满足两个前提：① **反馈必须能清晰表述（articulable）**；② **LLM 自身确实具备给出有效反馈的能力**（若涉及 LLM 摸不准的主观人类偏好，则应引入人类在环）。

### 组合案例一：STORM（多视角维基百科长文生成）

真实系统往往是上述基本模式的复合体。以 Stanford 提出的 **STORM** 为例，其目标是输入一个主题（如“2024 年花莲地震”），自动调研互联网并撰写一篇带完整引用的维基百科级长文。它的大纲生成流程巧妙融合了四种工作流模式：
- **Orchestrator-Workers**：先调研相关资料，由 LLM 动态生成若干不同领域的专家视角（如地震学家、地质学家、政客、当地居民），数量不写死；
- **Evaluator-Optimizer 风格对话循环**：每个视角各自展开多轮模拟访谈——不断提问、联网检索、由专家角色作答（通过提示词约定问完即说“Thank you for answering my questions”跳出循环，并设最大轮数上限）；
- **Prompt Chaining**：`主题 → 初步调研 → 多视角访谈 → 综合大纲 → 撰写正文`；
- **Parallelization**：同时并行运行一条“直接由主题生成初稿大纲”的分支与“多视角深度访谈”分支，最后融合生成最终大纲。

![Slide 25: STORM 与 Direct Gen、RAG、oRAG 及消融基线的自动评测结果对比](./lec06/slides_png/slide_25.png)

如图 25 数据所示，多视角调研与大纲阶段（去掉大纲后 ROUGE-1 从 **45.82** 骤降至 **26.77**）大幅提升了文章的实体召回（14.10）、视角多样性与覆盖广度（4.88/5），甚至全面超越了给定人类参考源的 oRAG。

### 组合案例二：Archon（推理时工作流架构自动搜索）

既然工作流可以由基础组件拼装，能不能**自动化搜索出最优工作流**？**Archon** 输入目标评测集、推理 Token 预算与一组现成 LLM，利用贝叶斯搜索在六类推理时模块（**Generator 生成、Fuser 融合、Critic 批判、Ranker 重排、Verifier 校验修正、Unit Test Generator/Evaluator 单元测试生成与评估**）上自动搜寻最优流水线。

例如在数学解题任务上，Archon 自动搜出的架构是：同时用 GPT-4o、Llama 3.1、Qwen 2.5、Wizard 各采样 5 个解（共 20 个多样候选）→ Claude 逐一写优缺点评论 → Claude 3.5 Sonnet 重排 → 分组 Fuser 融合 → GPT-4o Verifier 校验修正 → 终极 Fuser 输出唯一答案。

![Slide 29: Archon 在 ArenaHardAuto、MATH、CodeContests 上随推理 Token 预算扩展的性能曲线](./lec06/slides_png/slide_29.png)

随着推理 Token 预算从 10K 扩展到 100K，Archon（蓝线）的性能持续攀升至 **75%+**，不仅显著超过 AFlow、ADAS 和 MoA，在预算超过 50K 后甚至反超了当时的旗舰推理模型 **o1**（紫色虚线）。

---

## [00:33:40] Agent 推理与行动设计模式

进入真正由 LLM 掌控控制流的 Agent 领域，核心问题是：**如何设计模型的推理、反思、行动形态与规划机制？**

### 1. ReAct（2023）：行动之前先推理

**ReAct（Reason + Act）**本质上是 Agent 版的思维链（Chain-of-Thought）——强制模型在每次调用工具前先输出 `Thought`，拿到 `Observation` 后再思考下一步。
- 经典例子：“除了 Apple Remote，还有什么设备能控制它原本设计的软件？”直接答会错答 iPod，纯 CoT 会瞎猜，纯 Action 搜完 `Front Row` 容易迷失在同名词条里；而 ReAct 通过 `Thought → Search(Apple Remote) → 发现 Front Row → Thought 意识到需区分同名软件 → Search(Front Row software)` 精准得出答案“键盘功能键（keyboard function keys）”。
- 一个常被遗忘的历史细节：原始论文发现，仅靠提示词（ICL）做 ReAct，在 540B 超大模型上有时反而不如直接依赖参数知识；但**一旦在 ReAct 轨迹上做微调（fine-tuning）**，效果便大幅跃升。今天所有前沿模型在后训练（post-training）阶段都深度融入了 Agentic 推理-行动训练，因此“先思考再行动”已成为现代 Agent 的底层标配。

### 2. Reflexion（2023）、自我纠错的局限与 CRITIC（2024）

![Slide 38: Reflexion 通过自反思将评估反馈转化为长期语言记忆的算法架构](./lec06/slides_png/slide_38.png)

**Reflexion** 的核心思想是把每次试错的评估与自我反思写成**语言形式的长期记忆（Experience）**存下来，供 Actor LLM 在后续尝试中参考：
- 例如写括号匹配代码，初版只统计了左右括号总数导致单元测试失败；Self-reflection LLM 总结出“只数总数没检查配对顺序”并存入记忆；下一轮 Actor 读到反思后立刻写出正确代码。
- 消融实验证明：**真正起作用的是 LLM 提炼出的“反思文本”**，而不仅仅是把冗长的原始失败轨迹塞回上下文。

但千万不要迷信纯提示词驱动的自我反思！经典论文 *Large Language Models Cannot Self-Correct Reasoning Yet* 发现：在 GSM8K 和 CommonsenseQA 上，如果**没有外部反馈信号**、只靠提示词让模型“仔细检查自己的答案并纠错”，反而会导致准确率下降！
- **Reflexion 之所以有效，是因为它依赖单元测试等外部环境反馈**；
- 后续的 **CRITIC (2024)** 进一步证实：给验证器（Verifier）配上外部搜索、代码执行等工具（使其变成 Agentic Verifier），效果远超无工具的纯自反思。
- **当代视角**：今天的推理模型（Reasoning Models）已在内部思维链中深度内化了自我纠错能力，很多时候无需再外挂一层独立的自反思循环——最佳做法依然是用你的评估集做消融验证。

### 3. CodeAct（2024）：用可执行代码作为统一行动格式

传统 ReAct 用纯文本或 JSON 一次只调一个工具。例如“比较美国、日本、德国、印度买某款手机的最终含税含运费到手价，找出最划算的国家”，用 JSON 工具调用需要逐个国家来回交互十几个轮次（查汇率 → 查售价 → 算税 → 查运费 → 换下一个国家）。

**CodeAct** 的洞见极其优雅：**把所有工具暴露为 Python 函数，直接让 Agent 写一段可执行代码作为行动！** 模型只需一个 `for` 循环遍历四国、调用工具函数并用 `min()` 算出最优解（日本，\$94），一轮就能完成原本需要十几轮的繁琐交互。

![Slide 46: CodeAct 与 JSON、纯文本行动模式在多模型上的成功率与平均交互轮次对比](./lec06/slides_png/slide_46.png)

跨 8 个主流模型的评测结果显示：**Code as Action（青绿色）在所有模型上都取得了最高的任务成功率，且几乎在所有模型上都显著减少了平均交互轮次**（例如 `gpt-4-1106-preview` 成功率超 70%，交互轮次从近 8 轮降至约 5.5 轮）。

### 4. 先规划后执行（Plan-then-Execute）：ReWOO 与 LLMCompiler

另一类优化思路是**通过前置规划，把串行慢速的 Agent 循环重新编译回高效的工作流**：
- **ReWOO（Reasoning WithOut Observation, 2023）**：不等工具返回结果，先一次性生成完整的计划图并用变量占位符（如 `#E1`, `#E2`）串联上下游依赖，随后交由无 LLM 参与的 Worker 按依赖注入真实结果执行，最后统一汇总作答。

![Slide 49: ReWOO 相比 ReAct 在更少 Token 消耗下取得更高准确率](./lec06/slides_png/slide_49.png)

- **LLMCompiler（2024）**：在 ReWOO 基础上把计划编译为**有向无环图（DAG）**，无依赖的工具调用（如同时查询微软和苹果市值）全部**并行执行**；若外部验证器判定失败，则触发**动态重规划（Dynamic Replanning）**。

在今天的现代 Agent 中，ReWOO 和 LLMCompiler 的思想很大程度上已被**代码生成（CodeAct）+ 原生并行工具调用（Parallel Tool Calling）**吸收替代，但“显式规划”依然是复杂任务编排的重要基石。

---

## [00:55:45] Agent 上下文工程（Context Engineering）五大模式

从 2022–2023 年的“提示词工程（Prompt Engineering）”演进到今天，构建强 Agent 的核心壁垒已经变成了**上下文工程（Context Engineering）**——面对海量文档、工具定义、领域知识与长对话历史，如何裁剪、组织并动态拼装送入有限上下文窗口的信息？结合前两讲的 *Needle in a Haystack* 教训，即使最前沿的大模型，上下文一长一杂也会严重退化。

### 上下文工程的两条黄金法则
1. **保持聚焦（Focus the Context）**：窗口里只放当前这一步真正需要的信息，剔除无关的历史噪音；
2. **维持连续性（Preserve Continuity）**：裁剪上下文时绝不能丢掉核心需求、目标、约束条件与当前进度；同时在系统工程层面要尽可能**保护 KV Cache 命中率**（频繁改写前文历史会让 KV Cache 失效，大幅拖慢推理速度并推高成本）。

### 五大上下文管理设计模式

1. **持久化事件流（Persistent Event Log，代表：OpenHands）**：将用户输入、Agent 动作、工具观测全部作为不可变（append-only）的带标签事件对象写入磁盘事件流；**每次调用 LLM 前，再通过转换管线动态将事件流渲染为模型输入**。好处是：无论你怎么裁剪、压缩发给模型的视图，完整的真实执行历史永远原封不动保存，且极易挂载外部监控与 Hook 钩子。
2. **记忆卸载（Memory Offloading，代表：MemGPT）**：把长期事实（如用户生日、人际关系）主动写入外部文件或记忆库，需要时再通过检索工具召回，从而释放宝贵的上下文窗口。（详见第 7 讲。）
3. **上下文压缩（Compaction）**：当 ReAct 循环轨迹逼近窗口阈值时，调用 LLM 将早期历史总结成一段精炼摘要。也可做成带工具的 Agentic Compaction，但代价是压缩期间用户需要等待额外延迟。
4. **观测遮蔽（Observation Masking，论文 *The Complexity Trap*）**：在编程等 Agent 任务中，真正撑爆上下文预算的往往不是模型自己的思考和动作，而是**动辄几千行的工具返回输出（Observations，如读大文件、搜网页）**！与其花额外延迟和费用让 LLM 写摘要，不如直接**用确定性程序把若干轮之前的旧 Observation 截断或替换为简短占位符**。
   - 为兼顾 KV Cache，实践上不要每轮都裁剪，而是每隔 5 轮或 10 轮批量清理一次。

![Slide 68: Observation Masking 与 LLM-Summary（Compaction）在求解率与单实例成本上的对比](./lec06/slides_png/slide_68.png)

实验表明（横轴为单实例美元成本，纵轴为求解率），在 Gemini 2.5 Flash、Gemini 2.5 Flash (Thinking) 和 Qwen3-Coder 480B 上，**程序化的 Observation Masking（紫三角）与昂贵的 LLM 摘要压缩（粉方块）求解率几乎持平甚至略高，且成本更低、实现更简单、零额外摘要延迟**（两者也可叠加使用）。

5. **上下文隔离（Context Isolation）**：
   - **子 Agent（Subagents）**：遇到需要大面积检索、阅读海量文档的子任务，派发独立上下文窗口的子 Agent 去“消化噪音”，只把精炼结论汇报给主 Agent；
   - **渐进式披露（Progressive Disclosure / Skill Files）**：不要把几十个领域的详尽操作手册全塞进系统提示词。只在常驻系统提示词（压缩时保留）里列出**技能名称目录**，等 Agent 真正需要处理 PDF 或某类专有任务时，再按需加载对应的 `SKILL.md` 文件进入工作记忆。*(课堂答疑明确区分：**Tools** 是对外部环境执行动作的接口；**Skills** 是按需加载进模型上下文的操作知识与指令规范，加载后仍由 Agent 调用 Tools 去执行。)*

### 上下文管理全景分类（LangChain Taxonomy）

![Slide 74: 上下文管理四大象限——Write、Select、Compress、Isolate Context](./lec06/slides_png/slide_74.png)

真实生产系统几乎总是将上述模式组合使用：用事件流记录真相、把长期知识卸载到记忆（Write / Select）、用观测遮蔽与摘要控制长度（Compress）、用子 Agent 与 Skill 文件隔离噪音（Isolate）。

---

## [01:12:05] 案例剖析：极简生产级脚手架 Pi

最后用开源极简 Agent Harness **Pi** 来串联整节课的设计模式。Pi 的核心哲学极具反叛精神：
> **“Pi 是一个极简 Agent 脚手架。让 Pi 适配你的工作流，而不是让你的工作流去迁就 Pi。”**

它刻意**剔除**了子 Agent、权限弹窗、Plan 模式、待办清单和后台 Bash——社区基于这个极简内核构建了大量扩展插件：
- **极简工具集**：内置工具虽有 `read, write, bash, powershell, edit, grep, find, ls`，但**默认只启用 4 个**（`read`, `bash`, `edit`, `write`），把工具膨胀压到最低——因为本质上几乎所有其他操作都是 `bash` 的子集，在 `bash` 里写脚本也天然具备了 CodeAct 的威力。
- **循环与树状历史**：采用标准的 ReAct（推理 + JSON 工具调用）循环；但上下文存储为**树状结构（Tree）而非线性列表**，允许随时回溯到任意早期节点开启新分支。
- **上下文管理三板斧**：① 事件流转 LLM 输入；② 通过 Skill 文件实现渐进式披露；③ 基于锚点 `first_kept_entry_id` 的标准压缩——锚点之后的近期轮次原样保留，锚点之前的早期历史交由 LLM 摘要压缩，重组成 `System Prompt + Summary + 近期原文`。
- **安全模型（争议点）**：Pi 没有任何权限确认弹窗，直接以当前进程权限全自动执行（Always Auto Mode）。

**课堂收尾问答**：
- **Q1：Pi 没有任何安全护栏，设计也这么简陋，为什么评测表现反而那么好？**
  - **A**：一方面底层前沿模型如今已经非常强，过去为了弥补模型缺陷而堆砌的复杂脚手架正逐渐变得多余，极简内核+按需扩展反而少了干扰；但 Michael 也直言，缺乏安全防护在很多场景下风险极高，这是 Pi 明确薄弱的一面。
- **Q2：如果我想省钱，能不能用便宜的开源弱模型搭配一个非常精良的复杂 Harness，而不用 Pi 这种极简脚手架？**
  - **A**：完全正确！这正是工程上的核心权衡：**顶级强模型适合极简脚手架，而较弱的小模型往往需要更精细的脚手架来兜底和引导**，具体最优解值得通过评估集实测验证。
