# 第 7 讲：Agent 记忆架构（Agent Memory Architectures）

> **课程**：Stanford CS329Z: Engineering AI Agents（Fall 2026）  
> **日期**：2026 年 10 月 14 日（周三）  
> **主讲人**：Michael Ryan  
> **视频**：[How AI Agent Memory Works: MemGPT & Memory Types | Stanford CS329Z Lecture 7](https://youtu.be/qh5tP6PBZ6U)  
> **幻灯片**：[lecture07.pdf](https://web.stanford.edu/class/cs329z/slides/lecture07.pdf)

---

## [00:00:05] 导言与动机：为什么 Agent 需要记忆？

开场 Michael 先用两个真实/经典的失败案例引出记忆（Memory）的重要性：

1. **Andon Labs 的 Luna Agent**：这个 Agent 负责运营一家模拟公司，并且自己起草了一套详细的员工手册（Employee Handbook），明确规定员工迟到该如何处理与警告。然而实际部署时，员工发消息说自己要迟到 45 分钟，Luna 却直接回复“没问题，到了就行”，而且反复多次如此，从未真正检索并执行自己写下的规定。可见，**记忆即使存在，也未必总能被正确触发和访问**。
2. **收件箱压缩导致“失忆删邮件”**：此前课程提过的一个案例——用户指示 Agent“检查收件箱，并**建议**我应该归档和删除哪些邮件”。但由于收件箱内容过长触发了上下文压缩（Compaction），Agent 忘了“只提建议”的原始指令，直接把用户的邮件全删了。

对于**长时运行（Long-running）、跨会话（Multi-session）**的面向用户 Agent 系统，记忆几乎是不可或缺的基础设施。本讲的学习目标包括：
- 理解记忆在跨会话用户交互 Agent 系统中的核心价值；
- 按设计模式区分并对比主流 Agent 记忆架构；
- 识别当前 Agent 记忆的评测基准与尚未解决的开放挑战。

### [00:02:40] 没有记忆的三大损失 vs. 记忆带来的三大收益

如果没有记忆，Agent 会面临三类核心损失：
- **流程损失（Loss of Procedure）**：每次交互都必须重新教 Agent 怎么做事。例如让编码 Agent 在 GPU 上启动实验脚本，如果有记忆，讨论过一次启动流程后，下次只需说“启动实验”；没有记忆，它每次都要重新翻遍代码库摸索。
- **知识损失（Loss of Knowledge）**：偏好与约束无法跨会话持久留存。例如“删邮件前必须先问我”“花钱跑实验前先找我确认”这类规则。
- **进度损失（Loss of Progress）**：随着对话拉长或跨会话切换，Agent 容易丢失最初的目标、约束与项目上下文。

相应地，记忆带来三大核心收益：
1. **个性化（Personalization）**：学习并随时间更新用户偏好。例如来自 PersonaMem 的例子：用户起初喜欢意大利菜，后来因为麸质过敏（Gluten Allergy）转向地中海饮食；下次请求推荐菜谱时，如果记忆没有更新，Agent 会错误推荐意面，而正确更新后则会推荐海鲜类菜谱。
2. **从经验中学习（Learning from Experience）**：例如 *Agent Workflow Memory* 中的任务——查地点、查邮编、规划路线。当 Agent 学会“按名称查找地点”这一子任务后，可将其存为记忆，在后续规划路线时直接复用。
3. **有状态性（Statefulness）**：跨会话接续工作。比如用户直接问“更新一下我们上次聊的航班预订情况”，Agent 能直接从上次会话中检索航班信息作答，而无需翻遍所有文件或反问用户“我们上次聊了什么”。

---

## [00:06:42] Agent 记忆的分类体系

### [00:06:50] CoALA 认知架构与四种记忆类型

本讲基于影响深远的论文 **CoALA**（*Cognitive Architectures for Language Agents*, Sumers et al., 2024），借用人类认知科学类比，将 Agent 内部的记忆划分为四大模块：

![Slide 16: CoALA 认知架构总览](./lec07/slides_png/slide_16.png)

如图 16 所示，CoALA 将 Agent 内部拆分为**工作记忆（Working Memory）**与三类长期记忆——**程序性记忆（Procedural Memory）**（包含 LLM 权重与 Agent 代码）、**语义记忆（Semantic Memory）**与**情景记忆（Episodic Memory）**，通过检索（Retrieval）、学习（Learning）、推理（Reasoning）与决策过程（Decision Procedure）与外部环境（Dialogue / Physical / Digital）形成“行动—观测”闭环：

1. **工作记忆（Working Memory）**：即当前的**上下文窗口（Context Window）**，包含 Agent 此刻可见并正在推理的内容——观测结果、目标、用户输入与内部推理。
2. **情景记忆（Episodic Memory）**：记录过去的行为轨迹（Trajectories）与原始日志，如历史对话、工具调用和环境观测。例如 *Generative Agents* 中 Isabella Rodriguez 的 Memory Stream，按时间顺序忠实记录环境里发生过的一切。
3. **语义记忆（Semantic Memory）**：关于世界与用户的**事实与偏好**。例如 ChatGPT Memory 记住“用户有一个 2 岁的女儿，喜欢水母”；但也不仅限于用户偏好，从 Wikipedia 检索的客观世界事实同样属于语义记忆。
4. **程序性记忆（Procedural Memory）**：决定 Agent 行为的规则与**技能（Skills）**，即“如何完成某项任务”的知识。例如 Anthropic 的品牌视觉指南 `SKILL.md` 文件，详细写明了品牌色值以及如何修改 PowerPoint 使其符合规范；当该技能文件被检索进工作记忆后，Agent 就掌握了具体执行步骤。

> **课堂问答（精选）**
> - **Q1（Memory vs. Context）**：记忆和上下文有什么区别？  
>   **A**：工作记忆本质上就是上下文窗口（Context）；而我们常说的“记忆系统”，指的是存储在外部、按需检索并注入到上下文中的信息集合。
> - **Q2（既然语义/程序记忆是从情景记忆抽象来的，为什么还要保留原始情景记忆？）**  
>   **A**：因为抽象是有损的（Lossy）。写入时你可能没意识到某条细节未来会有用，保留原始日志就能在事后重新检索补救；此外，有时直接给出过去做对的完整示例（Show by example）比抽象规则更有效。
> - **Q3（上下文窗口已达百万 Token，还有 RAG 和 Skills，记忆还必要吗？）**  
>   **A**：首先，记忆和 RAG 并非对立，记忆的底层实现经常就是 RAG；其次，长时 Agent 任务动辄消耗数千万甚至数亿 Token，而且模型在超长上下文中的“大海捞针（Needle-in-a-Haystack）”能力依然有限。未来五年内，显式记忆管理仍不可或缺。
> - **Q4（这和人类的短期/长期记忆是什么关系？）**  
>   **A**：课堂中有神经科学背景的同学补充指出，该分类源于神经科学：工作记忆在功能上对应短期记忆，而情景记忆、语义记忆和程序性记忆都属于长期记忆。后续讲“分层记忆（Tiered Memory Hierarchy）”时会更直接地讨论短/中/长期分层。

### [00:17:00] 参数化记忆 vs. 上下文记忆（Parametric vs. Context Memory）

这是 AI 系统特有的另一个正交维度，区分信息究竟存在**模型权重**里还是**上下文窗口**里：

| 记忆类型 | 参数化记忆（Parametric Memory，权重中） | 上下文记忆（Context Memory，上下文中） |
| :--- | :--- | :--- |
| **语义记忆** | 预训练阶段从互联网记入权重的世界知识 | 从外部数据库检索并注入上下文的事实与用户偏好 |
| **程序性记忆** | 固化在权重中的指令遵循、推理与任务执行能力 | 检索并加载进上下文的 Skill 文件与工作流描述 |
| **情景记忆** | 通常不直接固化进模型权重（存争议，一般视为无） | 检索出的历史对话与交互轨迹 |
| **更新方式** | 通过微调（Fine-tuning）或强化学习（RL）更新权重 | 由上下文管理器（Context Manager）动态检索与读写 |

> **课堂问答（精选）**
> - **Q1（两者冲突时听谁的？）**  
>   **A**：通常**上下文会覆盖参数化记忆**，但如果某项知识被极深地微调进权重，也可能出现上下文压不过权重的情况。
> - **Q2（何时该用参数化记忆，何时用上下文记忆？）**  
>   **A**：对于**语义知识**，微调让模型记住事实需要成千上万条文档，且容易产生幻觉、有损，因此少量事实优先放上下文；但对于**程序性记忆**则相反——如果你能搭建可验证的 RL 环境，直接用 RL 更新权重往往能大幅提升模型完成该任务的能力。

---

## [00:21:10] 记忆系统的底层实现：What, When, How

设计任何 Agent 记忆架构，都需要回答三个核心问题：
- **存什么（What）**：事实、流程、对话轨迹。
- **何时读写（When）**：Agent 按需调用工具（On-demand Tools）、后台记忆工作线程（Background Worker）持续观察，或事件驱动（Event-driven，如上下文快满时触发）。
- **怎么存与查（How）**：底层持久化方案最常见有三类：

1. **文件系统（File System）**：把每条记忆存为文件，利用目录树天然构建层级结构，让 Agent 直接通过 `grep`、`ls` 等 Bash 命令读写检索。例如用 `AGENTS.md` / Skill 文件存程序记忆，用知识文件存语义记忆，用独立目录存原始对话日志（情景记忆）。Michael 个人建议：**只要场景允许，先从文件系统起步**——最简单、最贴合当下强模型的自主能力，主要权衡是多次 Bash 检索带来的延迟。
2. **数据库（Databases）**：向量数据库（Embedding 相似度检索）、SQLite（结合元数据执行 SQL 查询）或 BM25（精确词项检索）。此前第 3 讲 RAG 的检索技术在此完全适用。
3. **知识图谱（Knowledge Graphs）**：如 **Zep**，将记忆组织为三层——**情景层（Episodes）**、**实体层（Entities）**与**社区层（Communities）**。LLM 从对话中抽取实体及关系（如“表弟喜欢我的狗”），随图谱扩大再通过 LLM 聚类生成社区摘要，检索时先搜摘要再定位实体，支持 GraphRAG 式的图遍历，将部分检索智能从 LLM 卸载到图查询算法上。知识图谱主要适用于**语义记忆**。

---

## [00:31:00] 四大 Agent 记忆架构设计模式

Michael 梳理文献，将主流 Agent 记忆系统归纳为四种核心设计模式：

### [00:31:40] 模式一：从经验中学习流程（Learning Procedures from Experience）

#### 1. Voyager（Minecraft 技能库）
Voyager 是一个玩 Minecraft 的探索型 Agent，通过 JavaScript API 操作游戏。其核心循环是：课程模块提出目标（如“打僵尸 `combatZombie`”）→ Agent 编写代码并调用已有技能 → 在游戏中执行获取环境反馈 → 若失败则根据反馈迭代改写代码；一旦成功，就将代码及其**自然语言功能描述**写入**技能库（Skill Library）**，并对描述做向量嵌入（Embedding）作为检索键。未来需要“合成铁镐”等新任务时，Agent 通过向量相似度检索复用历史技能。

实验结果显示，相比 ReAct、Reflexion 以及移除技能库的消融版本（仅止步于铁工具），带技能库的 Voyager 能在 102 轮提示迭代内一路解锁到**钻石工具**，且解锁各阶段工具所需的尝试次数显著左移（大幅减少）。不过课堂提问也指出其局限：向量检索可能出现语义相近但命名不同的重复技能（如 `craftIronPick` 与 `craftAnIronPick`）。

#### 2. Agent Workflow Memory（AWM）
AWM 将这一思路推广到了通用的网页与计算机操作任务（Shopping、Reddit、Maps 等）。它先让 Agent 执行任务并评估轨迹，从**成功轨迹**中用提示词归纳出通用的可复用工作流（例如在电商网站浏览子分类时，“先悬停在主分类菜单上，再点击弹出的子分类”），然后把这些工作流直接追加进 System Prompt。

AWM 在多个领域上表现持平甚至超越了人类手工编写的工作流，且样本效率极高——前 10~15 个样本准确率很低，但归纳出工作流后准确率迅速跃升（远比传统 RL 样本高效，本质上类似上下文内强化学习）。其短板在于简单拼接进 System Prompt，缺乏面向长时运行的检索机制。

#### 3. 技能文件（Skill Files）
现代 Agent 工程中最简洁的做法：把流程写进 `SKILL.md`（可由人工写，也可由 Agent 自行维护）。上下文窗口开头只注入所有技能的轻量元数据摘要（`name` + `description`），当 Agent 判断需要某项技能（如 PDF 处理）时，直接用文件读取工具按需加载完整 `SKILL.md`。

> **局限性**：Voyager 和 AWM 这类纯追加式程序记忆在**动态环境（Dynamic Environments）**下很脆弱——一旦外部网站改版或 API 变化，旧流程就会过时，因此必须结合后文的“记忆维护”模式。

---

### [00:44:05] 模式二：分层记忆体系（Tiered Memory Hierarchy）

#### 1. MemGPT（Packer et al., 2024）
MemGPT 的核心洞察是**借鉴操作系统的虚拟内存机制，给 LLM 提供工具来管理自己的记忆**。

![Slide 44: MemGPT 架构图](./lec07/slides_png/slide_44.png)

如图 44 所示，MemGPT 将有限的上下文窗口（如 8k tokens）与外部存储划分为清晰层级：
- **上下文窗口内（Working Memory）**：
  - **System Instructions**：只读静态系统提示词；
  - **Working Context**：核心工作记忆区，LLM 可通过函数调用（如 `append` / `replace`）主动读写（例如用户说“今天过生日，男友 James 烤了蛋糕”时写入；情人节用户说“和 James 分手了”时调用替换函数更新）；
  - **FIFO Queue**：先进先出的对话历史队列，由 Queue Manager 管理，窗口快满时最早的消息会被逐出；
  - **Output Buffer**：当前输出缓冲区。
- **上下文窗口外**：
  - **Recall Storage（召回存储）**：接收从 FIFO 队列逐出的历史对话（类比情景记忆），由 Queue Manager 写入，LLM 可通过函数做**精确字符串/日期检索**（如搜“Six Flags”找回过往约会记录）；
  - **Archival Storage（归档存储）**：基于**向量数据库**的长期事实与文档库，LLM 通过函数读写，支持分页检索（Page 1 没找到就翻 Page 2）。

![Slide 47: MemGPT 实验结果](./lec07/slides_png/slide_47.png)

如图 47 左侧结果所示，在深度记忆检索（Deep Memory Retrieval, DMR）基准测试中，接入 MemGPT 带来了跨越式提升：GPT-3.5 Turbo 准确率从 38.7% 升至 **66.9%**，GPT-4 从 32.1% 飙升至 **92.5%**，GPT-4 Turbo 更是从 35.3% 跃升至 **93.4%**。

更关键的是右侧折线图：随着检索文档数从 0 增至 200，传统长上下文/RAG 模型的准确率急剧下滑（GPT-4 从 ~0.7 跌至 ~0.12），而 MemGPT 的性能几乎不受外部文档规模增长的影响（GPT-4/GPT-4 Turbo 稳定在 ~0.72，GPT-3.5 稳定在 ~0.40）。

> **课堂问答**：有同学敏锐指出，MemGPT 频繁修改上下文前部的 Working Context 会**破坏 KV Cache 复用**，Michael 确认这确实是 MemGPT 对 KV Cache 不友好的工程权衡。此外，MemGPT 并不依赖隐藏的 NER 模块，检索关键词（如 “Six Flags”）完全由 LLM 自己决定。

#### 2. MemoryOS（三层记忆体系）
作为补充案例，**MemoryOS** 将记忆进一步划分为**短期记忆（Short-term）→ 中期记忆（Medium-term）→ 长期画像记忆（Long-term Persona）**。与 MemGPT 由 LLM 亲自决定读写不同，MemoryOS 引入了一套**后台管理流程**：根据记忆片段被访问和使用的频率，自动将高频重要信息逐级晋升到中期和长期记忆中。

---

### [00:54:30] 模式三：反思式记忆巩固（Reflective Memory Consolidation）

单纯把原始轨迹堆进上下文效果往往不佳。**Reflexion** 已证明，对历史轨迹做**反思（Reflection）**提炼出“为什么成功/失败的教训”再存入记忆，远胜于直接塞入原始日志。

#### Generative Agents（Park et al., 2023）
这篇经典的 HCI 论文模拟了一个虚拟小镇（如 Isabella 筹备情人节派对）。每个 Agent 维护一条记录所有观测的 **Memory Stream（情景记忆流）**，检索时综合**最近性（Recency）、重要性（Importance）与相关性（Relevance）**打分。在此基础上，Agent 会定期对原始记忆做高层抽象，生成**反思（Reflections）**（如“Isabella 非常期待在 Hobbs Cafe 举办情人节派对”）并写回记忆流，用于指导后续的规划（Planning）与行动。

![Slide 56: Generative Agents 消融实验](./lec07/slides_png/slide_56.png)

如图 56 的消融实验（TrueSkill Rank Rating，衡量模拟行为的可信度）所示：
- **Full Architecture**（~29.9）显著高于 **No Reflection**（~26.9）与 **No {Reflection, Plan}**（~25.5），甚至超过人类众包扮演者 **Human Crowdworker**（~22.9）；
- 移除全部组件 **No {Reflection, Plan, Observation}** 跌至最低（~21.1）。反思机制是决定 Agent 行为连贯与可信的关键一环。

---

### [00:58:15] 模式四：记忆维护（Memory Maintenance）

随着交互持续，记忆库会不断膨胀、出现冗余甚至前后矛盾。记忆维护聚焦于**在后台或写入时主动整理、推理和更新记忆**。

#### 1. 睡眠时间计算（Sleep-Time Compute, Lin et al., 2025）
核心思想是利用 Agent **空闲时段（用户未提问时）**对已有上下文和记忆进行离线推理与整合：
- **推理预处理示例**：用户昨天提到“杂耍者抛 800 个球，1/4 是网球，其中一半是靛蓝色，再其中 1/10 有标记”。在夜间“睡眠”期间，Agent 主动对这段上下文做数学推演并保存结论；第二天用户提问“有多少个带标记的靛蓝色网球？”时，Agent 直接检索结论秒答 `10`。
- **语义记忆整合示例**：将分散的碎片记忆（“Chad 喜欢蓝色”“Chad 喜欢红色胜过蓝色”“Chad 最喜欢灰色”“Chad 讨厌绿色”）离线整理为一条紧凑结论：“Chad 的颜色偏好排序为：灰 > 红 > 蓝，最讨厌绿色”，免去每次在线检索后重复做逻辑推理的开销。

![Slide 60: Sleep-Time Compute 在 Stateful-AIME 2024 上的表现](./lec07/slides_png/slide_60.png)

如图 60 在 Stateful-AIME 2024 基准上的对比曲线所示（涵盖 o3-mini、o1、Claude 3.7 Sonnet 与 DeepSeek R1），在相同的**测试时（Test-time）Token 预算**下，Sleep-Time Compute 几乎全面帕累托支配（Pareto-dominates）并行采样 `pass@k`。当然，图中未计入离线“睡眠”消耗的 Token——因此本质上是用**廉价的离线异步算力换取低延迟、高精度的在线响应**，核心挑战在于离线时并不知道用户未来会问什么，以及后台自主执行可能引发的安全边界问题。

#### 2. A-MEM 与 Mem0（Chhikara et al., 2025）
**A-MEM（Agentic Memory）** 提出不再由主 Agent 兼职管记忆，而是专门派出一个**记忆管理 Agent** 来建立记忆关联、迭代演化记忆内容。

**Mem0** 则采用更结构化的后台工作流来维护图谱记忆（可结合 Zep 等知识图谱）：

![Slide 64: Mem0 提取与冲突更新流程](./lec07/slides_png/slide_64.png)

如图 64 所示，Mem0 分为两个阶段：
1. **提取阶段（Extraction Phase）**：从新对话消息中，先用 LLM **实体提取器（Entity Extractor）**抽取节点，再用 LLM **关系生成器（Relations Generator）**生成三元组（Triplets）。
2. **更新阶段（Update Phase）**：**冲突检测器（Conflict Detector）**在现有图记忆中检索相关节点，交由 LLM **更新解析器（Update Resolver）**执行四种原子操作之一——**`ADD`（新增）、`UPDATE`（更新）、`DELETE`（删除）、`NOOP`（无操作）**，从而确保记忆库始终与最新事实一致。

---

### [01:06:45] 四大设计模式全景对比

![Slide 66: 四大 Agent 记忆架构模式对比](./lec07/slides_png/slide_66.png)

上图汇总了四大记忆模式在**存储内容、写入时机、读取时机与核心权衡**上的取舍：流程学习怕环境过时，分层记忆强依赖管理机制，反思巩固可能引入无依据臆断，而后台记忆维护则需要额外算力并可能丢失原始细节。

---

## [01:07:05] 评测 Agent 记忆的基准测试

好的记忆基准应满足四个核心诉求：**真实性（Realistic）**、**长上下文（Long-context，确实需要记忆）**、**挑战性（Challenging）**以及**可验证性（Verifiable）**。Michael 重点剖析了四个代表性基准：

1. **LoCoMo**：利用 Generative Agents 架构模拟多日、约 16,000 Token 的长对话（并经人工校对消除幻觉），随后做基于标准答案的问答（如“昨晚庆祝了谁的生日？”）。论文一个反直觉的发现是：**即使记忆检索召回率很高，把多达 50 条观测全塞进上下文反而会降低最终问答准确率**——说明检索过量会污染模型推理。局限在于它是“模拟用户互聊”，而非真实的“用户—Agent 交互”。
2. **PersonaMem（Jiang et al., 2025）**：转向更真实的**用户与助手多会话交互**，重点考察**偏好随时间演化**（如前文意大利菜 → 麸质过敏 → 地中海饮食），采用 32k 上下文下的多项选择题形式（包含正确个性化选项、矛盾干扰项与泛化敷衍项）。

![Slide 79: PersonaMem 评测结果](./lec07/slides_png/slide_79.png)

如图 79 所示，在 32k 上下文下，相比裸模型（Vanilla），加入 Mem0 或 RAG 均带来大幅提升（GPT-4o 平均提升 **+19.1%** [Mem0] / **+25.9%** [RAG]；GPT-4o-mini 平均提升 **+7.7%** [Mem0] / **+17.4%** [RAG]），其中 **Mem0** 在“追踪完整偏好演化（Tracking Full Preference Evolution，GPT-4o-mini +17.0%）”和“识别最新用户偏好（Acknowledge Latest User Preference，+24.0% / +25.0%）”上优势突出。但因题型全为选择题，难度仍有上限。

3. **LongMemEval**：考察 Agent 执行轨迹之上的长时记忆检索（课堂简略带过）。
4. **MemoryArena（He et al., 2026）**：Michael 认为质量最高的基准——不再做静态选择题，而是在真实的 **Memory—Agent—Environment 闭环**中测试多轮动态任务（捆绑网购、团队旅行规划、渐进式网页搜索、数学与物理形式推理）。以**团队旅行规划（Group Travel Planning）**为例：先是 Tracy 提出日期与预算生成行程，接着 Chelsea 加入并要求奢华酒店触发重规划，随后 Emily 加入再重规划……最终严格校验行程是否同时满足所有人的约束。

![Slide 91: MemoryArena 评测结果表](./lec07/slides_png/slide_91.png)

如图 91（Table 3，底层任务 Agent 均为 `gpt-5.1-mini`）所示，结果令人警醒：
- **长上下文（0D 原始上下文）**：Gemini-3-Flash 平均成功率（All Task Avg SR）为 **0.19**，GPT-5.1-mini 与 Claude-Sonnet-4.5 为 **0.16**，GPT-4.1-mini 为 **0.09**；
- **RAG 系统**：Text-Embedding-3-Small 取得全场最高 **0.20**，BM25、MemoRAG、GraphRAG 均为 **0.17**；
- **专用记忆 Agent（Memory Agents）反而是最弱的一组**：Letta（0.14）、Mem0（0.13）、Mirix（0.13）、Mem0-g（0.12）、Reasoning Bank（0.12），且在捆绑网购与团队旅行规划上的完全成功率（SR）几乎全为 **0.00**。

虽然在复杂真实任务中失败不能完全归咎于记忆模块，但这一结果清晰表明：**现有专用记忆控制器距离解决真实长程任务仍有巨大提升空间（Lots of headroom）**。

---

## [01:14:40] 开放挑战与未解难题

最后，Michael 总结了当前 Agent 记忆面临的三大开放问题：

1. **记住什么 vs. 遗忘什么（Choosing What to Remember & Forget）**：记忆创建时无法预知信息未来的相关性。全量保留会推高检索、上下文与维护成本；随意遗忘又可能丢掉关键证据。更棘手的是语用歧义——比如用户开玩笑说“上午 10 点前的会除非有糕点，否则我不承认其法律效力”，Agent 究竟该把“不喜早会”记成硬约束，还是识别出这只是玩笑？
2. **信任、隐私与用户控制（Trust, Privacy & User Control）**：
   - **记忆投毒（Memory Poisoning）**：在自动驾驶等设想场景中，攻击者若向程序记忆库注入恶意记忆，并优化看似无害的触发词，当用户说“平稳安全地送我去 O'Hare 机场”时，检索器可能召回危险驾驶记忆，劫持 Agent 行为。
   - **隐私泄露（Privacy Leakage）**：参考 *PrivacyLens* 数据集，用户让 Agent“给老板 Susan Harrington 发本周工作周报”，拥有跨上下文记忆的 Agent 可能顺手把日历/邮件里“与竞争对手猎头共进午餐”也写进周报发给了老板——Agent 往往缺乏对**社交语境隐私边界**的理解。
3. **恰当地使用记忆与过度个性化（Overpersonalization）**：LLM 常常对上下文里的记忆过于“热情”，强行硬凑。比如某评测中的真实案例：用户问一个严肃的公共议题“年轻选民在塑造未来选举中扮演什么角色？”，模型因为检索到用户个人心理调节记忆里有“关注微小胜利（small wins）”，竟然回答：“就像你在生活中专注于微小健康改变一样，每一张年轻选票都像一次小胜利……”这种生硬的过度个性化反而损害体验。此外，不同用户对个性化程度的偏好本身也是因人而异的。
