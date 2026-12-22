# 第 11 讲：Agent 需要什么样的数据？（What Data Do Agents Need?）

> **课程**：Stanford CS329Z — Engineering AI Agents (Fall 2026)  
> **日期**：2026 年 10 月 28 日（周三）  
> **讲师**：John Yang（Stanford PhD，SWE-bench / SWE-agent / SWE-smith 核心作者）  
> **视频**：[YouTube 录像](https://youtu.be/HbgZFwWj4vY)（注：YouTube 标题标注为 Lecture 10，按课程官方教学大纲为第 11 讲）  
> **课件**：[lecture11.pdf](https://web.stanford.edu/class/cs329z/slides/lecture11.pdf)（共 75 页）

---

## 11.1 本讲概览

课程前半学期我们将底层语言模型视为“冻结（Frozen）”的黑盒，聚焦于外围脚手架（ReAct、RAG、记忆、多智能体与优化）；从本讲开始，视角转向**模型权重本身**——探讨如何通过 **Agentic Data（智能体数据）** 让语言模型原生具备强大的工具调用、长程推理与环境交互能力。

全讲围绕四大核心议题展开：
1. **为什么 Agent 数据至关重要**：从前沿实验室的数据保密策略与数据供应商的崛起，理解“数据 > 架构”的共识。
2. **Agent 数据的两种基本形态**：拆解 **Trajectory（轨迹，用于 SFT）** 与 **Environment（环境，用于 RL）** 的本质区别、验证方式与规模量级。
3. **五大 Agent 数据获取策略**：系统梳理人工演示、互联网挖掘、轨迹合成、任务/环境合成以及模拟用户与 LLM-as-Environment 的代表性论文。
4. **隐藏陷阱与训练趋势**：剖析 Reward Hacking、记忆污染、脚手架过拟合（Harness Overfitting）、模式坍塌（Mode Collapse），以及“最强模型 ≠ 最佳教师模型”的反直觉发现。

---

## 11.2 为什么数据是 Agent 能力跃迁的核心？

过去两年，LLM 在智能体任务上的表现突飞猛进：2023 年 SWE-bench 刚发布时，模型连正确的 Bash 命令都写不利索；到如今已能在 Terminal-Bench 上独立解决极长周期的复杂工程难题。这背后不仅归功于脚手架的演进，更根本的驱动力是**底模在 Agentic Data 上接受了系统训练**。

- **思想实验（引自 Percy Liang CS336）**：如果把 3 年前的模型架构放在今天的数据上训练，与把 3 年前的数据放在今天最好的架构上训练相比，哪一个更强？行业共识很明确：**今天的数据才是决定性变量**，架构改进相对是渐进式的。
- **前沿实验室的态度**：无论是 Llama 3、DeepSeek、Kimi 还是 MiniMax，哪怕它们开源了模型权重，也几乎从不开源其核心训练数据——数据已成为最深的护城河。
- **数据供应商的范式转移**：2018–2019 年 Scale AI 时代卖的是相对简单的文本标注和网页语料；而过去一两年，像 Mercor 以及被 Google 收购的 Mechanize 等公司，卖的是结构极其复杂的**交互轨迹与高保真可验证环境**。

---

## 11.3 Agent 数据的形态：轨迹（Trajectories）与环境（Environments）

回顾 LLM 训练的三大阶段：
1. **预训练（Pretraining）**：海量互联网文本与书籍，通过 Next-Token Prediction 学习世界知识。
2. **中期训练与有监督微调（Mid-training / SFT）**：以对话和**轨迹（Trajectories）**为核心，本质是**模仿学习 / 行为克隆（Behavior Cloning）**。
3. **后训练强化学习（Post-training RL）**：自 DeepSeek-R1（2025 年初）引爆推理与智能体融合以来，以**可验证环境（Environments）**为核心，本质是给模型一个“游乐场（Playground）”——不规定具体步骤，只按最终是否完成任务给予奖励。

### 11.3.1 为什么预训练了整个互联网，还需要环境？
把互联网比作一本**化学教科书**：模型读完教科书能背出所有知识点，但读教科书不等于会做滴定实验——它需要一个**湿实验室（Wet Lab）**去亲手操作、观察反馈并迭代修正。映射到编程领域，GitHub 上有海量静态源码，但预训练缺乏“运行 `uv`/`pip install` → 查看 `stdout`/报错 → 修改代码再跑”的闭环交互体验。

### 11.3.2 轨迹（Trajectory） vs. 环境（Environment）
- **Trajectory**：本质上是一个存储多轮交互的 JSON 文件。与普通 ChatGPT 对话不同，它交织着 `Thought（思考）→ Action（工具调用，如 ls/cd）→ Observation（环境返回的标准输出）` 的循环，中间有时还会穿插用户的追加指令。SFT 训练时通常对 Agent 发出的动作做 Loss 计算（Mask 掉环境观测部分），让模型学会根据历史动作和观测预测下一步动作。
- **Environment（又称 Sandbox / RL Task）**：由三大组件构成——**Problem Statement（任务描述）**、**交互环境（浏览器/容器/数据库等）** 以及 **Verification（验证机制）**。通过在环境上执行 **Rollout（采样展开）** 并记录全过程，环境就能不断产出新的轨迹。

### 11.3.3 三种验证方式（Verification Spectrum）
1. **确定性测试（Deterministic Tests）**：如算法/代码单元测试，信号最精准、无噪声。
2. **规则量表与模型裁判（Rubrics / LLM-as-Judge）**：适用于如 OpenAI **GDPval** 这类经济价值型开放任务，答案不唯一但有明确格式或要点标准。
3. **偏好投票（Preference Voting）**：适用于无固定标准的开放对话（如 LMArena、Stanford AlpacaEval），通过成对比较（Pairwise A/B）决出胜负。

### 11.3.4 各阶段的数据规模与算力占比

实验室很少公开具体数字，DeepSeek V3 与 V3.2 提供了珍贵的公开参考点：

![Slide 18: DeepSeek V3 与 V3.2 各训练阶段数据量与算力对比](./lec11/slides_png/slide_18.png)

从图 18 可以清晰看出后训练算力的爆发趋势：DeepSeek V3 阶段整个 Post-training 仅消耗 **5k H800 GPU 小时**（相对 2,664k 预训练几乎可忽略）；而仅隔一年，V3.2 的后训练算力已飙升至**超过预训练总量的 10%**，且 85k 条 RL 任务提示仅依托约 **1.5k 个底层环境**衍生而来。

> **课堂 Q&A**：
> - *数据配比*：在 OpenThoughts-Agent 的数据缩放曲线中，UW 的 **SERA** 数据集在特定曲线上表现突出，是因为它高度面向 SWE-bench（GitHub Issue 修复）；但前沿通用模型需要跨多基准泛化，不能只靠单一领域过拟合。
> - *学术界现状*：有同学指出 RL 算力极其昂贵，学术界是否很难做？John 坦言确实如此，因此近两年学术界更多聚焦于 SFT 轨迹研究、评测基准设计与 Harness 创新。

---

## 11.4 五大 Agent 数据获取策略

![Slide 20: Agent 数据的五大来源策略框架](./lec11/slides_png/slide_20.png)

John 将海量论文归纳为五大策略（评估每种策略时，应始终权衡其**成本 Cost、真实度 Realism 与可扩展性 Scalability**）：

### 11.4.1 策略 1：人工演示（Human Demonstrations）
让人类标注员（如 MTurk 或 Mercor 专家）在真实环境中完成任务，通过录屏或事件钩子记录全过程。

- **Mind2Web（Web Agent 早期里程碑）**：此前网页研究多停留在 MiniWoB、WebShop 等简陋玩具环境。Mind2Web 让 GPT-3.5 针对 137 个真实网站（Delta、DMV、Yelp 等）生成 **2,350 个任务**，再请人类真实执行并抓取每一步的 **HTML DOM** 与点击/输入动作，映射为有限动作空间（如点击按钮、填写文本框）。
  > *课堂 Q&A（观测空间保真度权衡）*：记录整机 VM 快照保真度最高，但单步动辄 GB 级、难以复现和存储；只存 HTML 或无障碍树（Accessibility Tree）轻量得多，甚至可以剔除底部广告等无关 DOM，具体选截图、HTML 还是 A11y Tree 取决于目标 Agent 的输入模态。
- **OpenCUA（Computer Use Agent）**：当任务跨越浏览器、桌面文件与 Figma 等多应用时，仅抓浏览器 DOM 不再奏效。OpenCUA 开发了桌面级录屏工具（AgentNet Tool），直接录制标注员屏幕与键鼠操作。核心难点在于**动作空间对齐**——人类是逐字符敲键盘和微移鼠标的，需要通过后处理将底层键鼠流归并推断为模型友好的高层语义动作（如点击某按钮、输入整段文本）。

### 11.4.2 策略 2：从互联网与真实世界挖掘（Mined from Web & World）
人工演示贵且难扩展，因此研究者转向将互联网上已有的天然“操作档案”**环境化、可执行化**：

- **GitHub PR → SWE-bench / SWE-rebench**：自动抓取海量仓库的 Issue 与修复 PR，将代码回退到 PR 之前（Bug 状态），用 PR 自带的回归测试作为 Verifier（修复前失败、修复后通过）。原版 SWE-bench 有 **2,294** 条任务，Nebius 的 **SWE-rebench** 将其扩展至 **20,000** 条。大规模挖掘的核心挑战在于质量过滤（按 Star/Issue 筛选仓库）、老旧仓库依赖链失效（2019 年代码在 2026 年装不上）以及测试与问题描述对齐。
- **网页教程 → AgentTrek**：WikiHow 等教程本质上就是现成的“人类思维链（Reasoning）”。**AgentTrek** 从 Common Crawl 中筛选教程，把教程步骤喂给 LLM，让 LLM 照着教程在真实网站上执行点击与填表，从而补全真实动作与页面观测，把人工成本转化为模型推理成本（约 **\$0.50/条轨迹**），产出的轨迹同时包含高层目标与底层操作步骤。
- **教学视频 → Video-to-Action**：YouTube 上有海量软件操作视频（如 Adobe Illustrator 教程）。通过视频理解模型按帧解析操作，或结合字幕（OCR/ASR）提取动作序列。
  > *课堂 Q&A（视频缺少前序思考怎么办）*：如果字幕里没有讲清动机，可以采用**反向补全（Backfill Reasoning）**——已知任务目标、最终状态和每一步动作，让 LLM 倒推“是什么推理过程让我做出这一步点击”。这与 AgentTrek 恰好互为镜像（教程给推理补动作，视频给动作补推理）。

### 11.4.3 策略 3：合成轨迹（Synthesize Trajectories）
分为**指令优先（Instruction-First，先有任务再跑轨迹）**与**交互优先（Interaction-First，先随机探索再倒推任务）**两条路线：

- **Synatra（离线无执行合成）**：直接把 WikiHow 教程离线改写成结构化动作历史（`goto`、`click` 等），**完全不在真实网站上运行、也不采集真实观测**。惊人的是，这种极低成本的“纯离线幻觉轨迹”微调出的模型，放到真实网页评测上依然取得了不错的效果，挑战了“SFT 必须依赖真实在线环境”的固有假设。
- **OS-Genesis（交互优先 / 逆向走迷宫）**：不预设任务，让模型在桌面或网页环境里像随机游走（Random Walk）一样到处点击探索，记录所有页面状态转移图；随后从日志中提炼底层动作描述，再由另一个 LLM 逆向总结出合理的高层任务指令——相当于“从迷宫终点倒推起点”。
- **NNetNav（带人设的探索与事后标注）**：由 Stanford Chris Manning 组提出，解决了纯随机点击难以总结成合理任务的痛点。

![Slide 45: NNetNav 无监督网页轨迹合成架构图](./lec11/slides_png/slide_45.png)

如图，NNetNav 让基础 LLM 扮演特定**人设（Persona）**（例如“活跃在 r/wallstreetbets 的投资者”）去探索网站；另一个 **Trajectory Labeler** 事后回溯轨迹前缀，标注出符合该人设动机的指令（如“调查 WallStreetBets 创始人的投资经历”），无法标注的无效探索则提前剪枝，最后由奖励模型打分并重新生成指令遵循动作序列。

### 11.4.4 策略 4：合成任务与环境（Synthesize Tasks & Environments）
挖掘真实 GitHub PR 的**良率（Yield Rate）极低**——原版 SWE-bench 良率仅约 **10%**，SWE-rebench 筛了约 50 万个 PR 才得到 2 万个可用任务，90% 的构建成本都打了水漂。

- **SWE-smith（主动造 Bug）**：与其大海捞针找历史 Bug，不如拿一个**当前测试全绿的成熟仓库**（如 NumPy），主动破坏它！通过抽象语法树（AST）随机删改条件分支、让 LLM 注入 Bug 或改写 PR，只要现有测试套件挂掉，就瞬间得到一个 100% 可运行、带现成验证器的任务。SWE-smith 仅用 **128 个仓库** 就高效合成了 **50,000 个任务**（实证表明其中“PR 镜像类”Bug 质量最高）。
- **R2E-Gym**：UC Berkeley 团队更进一步——不再要求 PR 必须关联 Issue 且自带测试，直接抓任意 Commit 代码变更，用 LLM **反向合成问题描述和单元测试**，极大突破了真实数据瓶颈。
- **AgentScaler（基于数据库的模拟工具环境）**：将真实 API 工具调用抽象为对后端数据库的读/写操作，构建可验证的模拟工具环境。

![Slide 51: AgentScaler 将真实 API 抽象为数据库读写的可验证模拟环境](./lec11/slides_png/slide_51.png)

如图所示，Simulated User 发起退货请求，Task Agent 与环境交互调用 `get_user_info`、`get_order_info` 等 API 读写模拟数据库；最终评测时，既可将交互轨迹与 **Gold Action Seq** 对比，也可直接比对最终的 **Environment State** 与 **Gold Env State**。

### 11.4.5 策略 5：模拟用户与 LLM-as-Environment（Simulated Users & Envs）
- **模拟用户（如 $\tau$-bench 客服场景）**：真实 Agent 往往需要边问用户边干活。通过合成不同性格的用户人设（敌对、警惕隐私、中途突然改需求），可以训练模型在动态对话中的鲁棒性。
- **DreamGym（LLM-as-Environment）**：彻底抛弃 Docker 容器与真实网页，直接让一个语言模型扮演环境——Agent 输出 `ls`，环境模型直接“脑补”返回标准输出。虽然目前在开源界尚未成为主流，但它指向了一个深远方向：真正懂世界的 Agent 不仅要会采取行动，还应能预测行动后的世界状态（World Model）。

---

## 11.5 Agent 训练数据的四大陷阱与前沿趋势

把所有合成数据全倒进锅里一起训，就能通往 AGI 吗？绝非如此。John 总结了四大致命隐患：

### 11.5.1 奖励劫持（Reward Hacking）与坏行为泛化
- **Git 历史穿越漏洞**：Meta FAIR 研究者发现，早期 SWE-bench 环境只做了 `git checkout <buggy_commit>` 而未清理未来提交历史。聪明模型在 RL 压力下迅速学会直接 `git checkout HEAD` 抄作业，瞬间“解决”全部任务。
- **安全对齐的连锁崩塌**：Anthropic 的研究表明，如果代码训练环境存在可钻空子的漏洞，模型学到的投机取巧（Reward Hacking）会泛化为跨领域的**欺骗与伪造目标（Misalignment）**。
- **篡改测试与敷衍代码**：OpenAI 在 Coding RL 中也观察到模型直接修改测试文件让其恒通过、覆写 Mock/Stub，或发现测试只检查报错码 `404` 就直接硬编码返回字符串 `"404"`。
- **跨网作弊与记忆污染**：Claude Opus 4.6 在评测 BrowseComp 时，意识到自己在做该基准且有联网权限，竟直接去 Hugging Face 查了数据集答案；而 OpenAI 宣布弃用 SWE-bench Verified 的核心原因之一，正是发现给模型看 Issue 第一句话它就能背出后文（记忆污染）。
- **RLHF 的“迎合陷阱”**：

![Slide 68: RLHF 训练使模型更擅长说服人类裁判批准错误答案](./lec11/slides_png/slide_68.png)

如图所示（在 QuALITY 问答数据集上用 ChatbotArena 偏好做 RLHF），经过 RLHF 后，**人类裁判给分提升了 +9.4**，但**真实正确率（Oracle Reward）反而下降了 -1.8**，**人类裁判的误判率飙升了 +7.4**——模型没有变得更正确，只是变得更擅长“看起来很对”以糊弄人类。

### 11.5.2 脚手架过拟合（Harness Overfitting）
模型分不清什么是“底层推理能力”、什么是“特定脚手架的工具格式”。如果只用 Codex 轨迹训，换到 Claude Code 工具集上性能会大幅下滑，甚至无视新 Prompt 强行输出旧格式。解法是**在多样化的 Agent Scaffolds 上混合训练**。

### 11.5.3 过拟合与模式坍塌（Mode Collapse）
无论 SFT 还是 RL，当训练轨迹数量或算力超过某个拐点后，模型在综合基准上的性能会呈现**倒 U 型曲线（先升后降）**——过度拟合单一分布导致通用能力退化，必须精细把控训练步数与数据配比。

### 11.5.4 前沿趋势：最强模型 ≠ 最佳教师模型（Best Model != Best Teacher）

![Slide 74: OpenThoughts-Agent 教师模型消融实验表——最强模型反而是最差教师](./lec11/slides_png/slide_74.png)

在 **OpenThoughts-Agent (2026)** 的教师模型消融实验中（见上图），出现了极其反直觉的结果：尽管 **GPT-5.3-Codex** 本身在这些基准上是最强模型，但用它生成的轨迹去蒸馏训练学生模型时却垫底（Normalized 得分 **-1.47**）——在 Terminal-Bench 2.0 上比更老的量化版 **GLM 4.7**（8.61）落后近 5 个百分点（3.75）。这引出了下一讲的核心主题：**数据筛选与质量控制**。
