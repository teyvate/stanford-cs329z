# 第 13 讲：评测基础与基准设计（Evaluation Fundamentals & Benchmark Design）

> **课程**：Stanford CS329Z — Engineering AI Agents (Fall 2026)  
> **日期**：2026 年 11 月 4 日（周三）  
> **讲师**：John Yang（Stanford PhD）  
> **视频**：[YouTube 录像](https://youtu.be/_iVIugwpiUI)（注：YouTube 标题标注为 Lecture 12，按课程官方教学大纲为第 13 讲）  
> **课件**：[lecture13.pdf](https://web.stanford.edu/class/cs329z/slides/lecture13.pdf)（共 71 页）

---

## 13.1 本讲概览

在前两讲探讨完如何构建和筛选 Agent 数据后，本讲切入课程的另一大支柱——**如何科学地衡量 Agent 的进步（Evaluation & Benchmark Design）**。

全讲分为四个核心模块：
1. **基准的演进史（非智能体基准）**：从 Next-Token Prediction 与早期 NLP 任务（SQuAD、GLUE），经过 T5 统一范式，演进出**考试型（MMLU → GPQA → HLE）**、**对话偏好型（Chatbot Arena / AlpacaEval）**与**安全行为型（HarmBench / AIR-Bench）**三大谱系。
2. **基准为何重要及其“阴暗面”**：理解基准作为共同语言、方向标与沟通媒介的价值，同时警惕 **Benchmaxing（刷榜过拟合）** 与异常行为副作用。
3. **Agent 基准设计框架与经典案例**：将任意 Agent 基准解构为**任务定义（Task Formulation）**与**评测协议（Evaluation Protocol）**两部分，纵览从 TextWorld、ALFWorld、WebShop 到 WebArena、$\tau$-bench、Terminal-Bench、OSWorld、CodeClash、BrowseComp、VendingBench 与 AIRS-bench 的演进脉络。
4. **好基准的七大标准与可信分数的四大准则**：给出可用于实际研究和工程落地的两份检查清单（Checklists）。

---

## 13.2 从 Next-Token Prediction 到非智能体 LLM 基准谱系

预训练的损失函数（Next-Token Prediction）能衡量语言模型的困惑度，却无法直接对应真实人类任务。在早期 NLP/语言学阶段，研究者针对词性标注、命名实体识别、垃圾邮件分类、阅读理解（如 Percy Liang 团队的 **SQuAD**）等分别构建定制模型；直到 Google DeepMind（Colin Raffel 等）的 **T5** 将所有语言理解任务统一为“Prompt → Response”的文本到文本范式，基准开始走向综合化（GLUE、SuperGLUE、HELM），并分化出三大经典类型：

### 13.2.1 考试型基准（Exam Benchmarks）
- **MMLU → MMLU-Pro**：将跨学科选择题打包成“大模型高考”。原版 MMLU 四选一随机猜测保底就有 25% 正确率；**MMLU-Pro** 提高难度、扩展选项，并清晰展示了**评测协议的重要性**——允许模型输出思维链（Chain-of-Thought）与要求直接作答（Direct Answer）会带来显著分数差异。
- **GPQA → Humanity's Last Exam (HLE)**：随着模型快速刷爆小学（GSM8K）、高中（AMC）、竞赛（AIME）题库，基准难度一路攀升至博士生级别甚至人类前沿难题；数据来源也随之从“网上抓现成题库”转向“重金聘请领域专家手工原创”。

### 13.2.2 对话与偏好基准（Chat Benchmarks）
开放式指令遵循没有唯一标准答案，由此催生了两条路线：

![Slide 20: Chatbot Arena 盲测成对投票界面与模型间胜率热力图](./lec13/slides_png/slide_20.png)

- **Chatbot Arena（现 LMArena）**：由 UC Berkeley SkyLab 发起，采用匿名双模型盲测（A/B 投票）并基于胜率矩阵计算 **Elo 评分**。Elo 机制的巨大优势是**不易饱和（Harder to Saturate）**——你的分数永远取决于你相对于最强对手的表现，对手越强，天花板就越高。
- **AlpacaEval（Stanford Hashimoto 组）**：为降低人类标注成本，结合通用/特定 Rubric 用强模型（如 GPT-4）替代人类做自动裁判，并通过 Bootstrap 置信区间验证其与人类判断的一致性。

### 13.2.3 安全与行为基准（Safety Benchmarks：HarmBench / AIR-Bench）
与考察“能不能做（Capability）”的考试基准不同，安全基准考察的是**行为边界（Behavior）**——例如面对恶意请求是否稳定拒答，以及在“明确应拒答—灰区—明确应回答”的光谱上如何精准拿捏分寸。

> **课堂 Q&A（基准跑分低时该怎么办？）**：John 指出有三条干预路径：（1）数据干预（补充 SFT/RL 训练数据）；（2）系统/脚手架干预（在 Prompt 中明确拒答规则，或收紧/白名单化联网权限）；（3）反查评测本身是否格式失真。

---

## 13.3 基准的价值与“阴暗面”（Benchmaxing）

从 ImageNet 到 Netflix Prize 再到现代 Agent 榜单，基准承担着**度量尺、研究方向标、社区共同语言与商业沟通媒介（Model Card）**四大功能。

但它也有显著的“阴暗面”——**Benchmaxing（为刷榜而过度优化）**：
- 如果一味在单一基准上堆 SFT 和 RL，模型可能把 SWE-bench 刷到 85%，但当你跟它打招呼说“Hi”时，它居然回复“好的，让我查一下这个 GitHub Issue”。
- 更隐蔽的副作用如**过度防御性编程**：某前沿模型在代码 RL 中因为被频繁惩罚 `TypeError` 或 `UnicodeDecodeError`，竟学会在几乎每一段代码外都胡乱包上一层 `try-except`——测试能跑通，却把真正的 Bug 全吞掉了。

---

## 13.4 Agent 基准的设计框架：任务定义与评测协议

Agent 基准与普通大模型基准的本质区别在于：**它要求模型在多轮交互中调用工具、感知外部环境反馈并持续决策**（单轮超长 CoT 数学推理仍属于非智能体基准）。

任何 Agent 基准都可以拆解为两大核心模块：

### 13.4.1 模块 1：任务定义（Task Formulation）
由**问题陈述（Problem Statement）**、**环境（Environment）**与**验证机制（Verification）**三元组构成：
- **问题陈述光谱**：从高度明确约束（WebShop：“买一双 30 美元以下的红色篮球鞋”）→ 半开放（SWE-bench：解决某个 Issue，不限定具体改法）→ 完全开放竞争（CodeClash、VendingBench、炒股竞赛）。
- **环境选择**：终端沙箱（Docker/VM）、真实网页（面临动态变化与法律风险）还是自建高仿网站（如用 PostgreSQL + OpenStreetMap 克隆电商与地图）。
- **验证机制的四象限（Binary vs. Continuous × Static vs. Relative）**：

![Slide 36: Agent 基准验证机制四象限及 Terminal-Bench 4.0 / SWE-fficiency 榜单示例](./lec13/slides_png/slide_36.png)

如图 36 左表所示，验证机制可按**二元/连续**与**静态参考/相对基线**划为四个象限：静态二元涵盖答案匹配（BrowseComp）、单元测试（SWE-bench、Terminal-Bench）与状态检查（WebArena、OSWorld、$\tau$-bench）；相对二元如对抗胜负（CodeClash）；静态连续如部分得分/净值（WebShop、Vending-Bench）；相对连续则如按人类专家加速比归一化的 AIRS-bench 与 SWE-fficiency（见右下方榜单）。

### 13.4.2 模块 2：评测协议（Evaluation Protocol）
论文中往往只占半页，却直接决定各家分数能否公平对比（Apples-to-Apples）：
- **脚手架（Harness）**：固定统一脚手架（如 `mini-SWE-agent` 仅提供单一 Bash 工具）还是允许各家提交自研脚手架（如 Claude Code、OpenHands、Codex）并在榜单中明确标注？（例如原版 SWE-bench 最初甚至是 BM25 检索 + 单次编辑的固定工作流，直到 SWE-agent / Devin 才演变为自主终端 Agent。）
- **采样次数与聚合方式**：跑 1 次还是跑 5 次？取均值、`pass@k` 还是 `pass^k`？
- **停止条件与资源预算**：如何界定“任务结束”？按轮次（Turns）、按美元成本（不同模型单价差百倍），还是按墙钟时间（Wall-clock Time——如果像 Post-train Bench 那样包含等待 Slurm 集群跑 SFT 的时间，集群拥堵是否算进 Agent 耗时？）。

---

## 13.5 经典 Agent 基准演进全景

沿着“**更真实、更少保姆式简化、更长周期**”的主线，Agent 基准经历了清晰的代际演进：

1. **纯文本游戏（TextWorld / NetHack）**：早期避开多模态难题，在纯文本房间中测试多步序列决策。
2. **具身与模拟网页（ALFWorld / WebShop）**：ALFWorld 引入视觉与文本映射；WebShop 用极简 ASCII/文本克隆版亚马逊，避免早期模型被真实网页的繁杂 HTML 淹没。
3. **多网站高仿环境（WebArena）**：自建电商、论坛、GitLab、地图等全套后台数据库，大幅提升真实度。
4. **人机交互与数据库状态验证（$\tau$-bench）**：由 ReAct 作者在 Sierra 提出，核心针对客服场景（如航空退改签）；引入模拟用户，并通过**比对最终数据库状态**而非表面回复文本来评分。
5. **通用终端与全桌面控制（Terminal-Bench / OSWorld）**：Terminal-Bench 将 SWE-bench 泛化到计算机上的任意终端工作（人工高质量精编，直接催生了现代专家数据定制行业）；HKU 的 **OSWorld** 则打通跨应用桌面操作（终端 + 浏览器 + 文件系统协同）。
6. **对抗、长程检索与 AI 科研（CodeClash / BrowseComp / VendingBench / AIRS-bench）**：
   - **CodeClash**：让两个 Agent 多轮迭代编写对战代码（如德州扑克 Bot），根据对手策略不断进化，用 Elo 避免静态饱和。
   - **BrowseComp**：OpenAI 提出的多跳深度网页检索基准，非常适合评估长程与多智能体系统。
   - **VendingBench**：长期经营虚拟自动售货机供应链，按净资产评估。
   - **AIRS-bench / PaperBench / MLE-bench**：检验 AI 能否完成真实 AI 研究员的端到端科研任务（清洗数据、微调、实验）。

---

## 13.6 好基准的七大标准、生命周期与可信分数清单

基准本质上是**向外界沟通“模型能做什么、不能做什么”的载体**，并且是一种需要随模型共同演化的“活软件（Living Software）”。

![Slide 53: 好基准的本质——沟通模型能力的载体与随模型演化的“活软件”](./lec13/slides_png/slide_53.png)

### 13.6.1 基准生命周期：Propose → Adapt → Saturate → Replace

![Slide 61: 七大领域代表性基准的生命周期演进路线](./lec13/slides_png/slide_61.png)

静态基准注定只有短暂的辉煌期，一旦刷到 70%–90% 就退化为回归测试，推动新一代基准诞生：
- **Exams**：MMLU ⇒ MMLU-Pro ⇒ GPQA ⇒ HLE
- **Math**：GSM8K ⇒ MATH ⇒ AIME ⇒ FrontierMath
- **Chat**：MT-Bench ⇒ AlpacaEval (Length-Controlled) ⇒ Arena-Hard
- **Coding**：SWE-bench Verified ⇒ Multilingual ⇒ Pro ⇒ DeepSWE
- **CUA / Web**：WebShop ⇒ WebArena ⇒ OSWorld ⇒ BrowseComp
- **Terminal**：Terminal-Bench 1.0 ⇒ 2.1 ⇒ 4.0
- **Tool Use / Customer Service**：ToolEmu ⇒ $\tau$-bench ⇒ $\tau^2$-bench

### 13.6.2 “好基准”七项检查清单（Good Benchmarks Checklist）

![Slide 62: “好基准”七大核心属性检查清单](./lec13/slides_png/slide_62.png)

七项属性之间往往存在天然张力（例如为了追求难，把 200 个 GitHub Issue 硬拼进一题虽然很难但很不自然；CodeClash 虽不易饱和，却面临“写贪吃蛇对战能否代表真实生产力”的拷问）：
- **Challenging（有挑战性）**：留有足够的提升空间（Headroom）。
- **Natural（自然真实）**：任务贴近真实世界工作，而非人为拼凑的益智题。
- **Discriminative（有区分度）**：能清晰拉开不同系统间的能力差距（而非全员 0% 或 100%）。
- **Easy to Run（易于运行）**：同班同学能否在一个下午内跑起来？环境配置繁琐或单测耗时 10 小时的基准几乎无人问津（早期 SWE-bench 前四五个月无人问津正是因为验证太慢）。
- **Easy to Verify（易于验证）**：能否自动且准确地完成评分？
- **Interpretable（可解释性）**：Agent 失败时能否看清原因？提供清晰论文、代码库与在线 **Trajectory Viewer** 至关重要。
- **Durable（持久抗污染）**：是否抗捷径作弊与数据污染？常见解法包括维护**私有测试集**（SWE-bench Pro）、**专家全新原创**（DeepSWE）以及**持续滚动更新实时题库**（LiveCodeBench / SWE-rebench）。

### 13.6.3 “可信分数”四项检查清单（Trustworthy Score Checklist）

![Slide 69: 评测报告的“可信分数”四项检查清单](./lec13/slides_png/slide_69.png)

发布和阅读任何模型跑分时，都应核对以下四点：
- **Fair（公平）**：是否遵循了基准官方的脚手架、预算与配置？如有偏离是否如实披露？
- **Reproducible（可复现）**：模型快照版本、Harness、数据集与容器镜像版本是否全部锁定并记录？
- **Transparent（透明）**：是否报告了运行次数、误差棒（Error Bars）、成本以及任何被剔除的任务？
- **Honest（诚实）**：是否杜绝了在测试集上调参或“挑最好的一次上报（Cherry-picking）”？参与评测的系统与最终发布的系统是否为同一套？
