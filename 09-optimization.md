# 第 9 讲：AI Agent 优化（Optimization: Prompts vs. Weights）

> **课程**：Stanford CS329Z: Engineering AI Agents（Fall 2026）  
> **日期**：2026 年 10 月 21 日（周三）  
> **主讲人**：Michael Ryan  
> **视频**：[Optimizing AI Agents: Prompts vs. Weights (GEPA, GRPO) | Stanford CS329Z Lecture 9](https://youtu.be/e_m99aR7_3Q)  
> **幻灯片**：[lecture09.pdf](https://web.stanford.edu/class/cs329z/slides/lecture09.pdf)

---

## [00:00:05] 导言与课堂投票：为什么要做自动优化？

Michael 曾在 DSPy 团队深度负责优化模块，本讲是他最拿手的领域之一。开场他先讲了个“感受到 AGI”的小插曲：他原本做另一场报告的 Keynote 幻灯片格式和本课程不统一，于是直接丢给 Codex，结果 Codex 逆向工程了 Apple Keynote 的底层文件结构并写脚本完成了格式转换。

接着，Michael 发起了一个课堂投票：对于指令微调模型 **PaLM 2-L-IT**，下面哪一条数学题后缀提示词准确率最高？
- A. `Let's think step by step.`
- B. `Take a deep breath and work on this problem step-by-step.`
- C. `Let's combine our numerical command and clear thinking to quickly and accurately decipher the answer.`

全班同学几乎均匀各投了 1/3，而正确答案是直觉上最反常识的 **B（“深呼吸，一步步解这道题”）**。这引出了本讲的核心理念：**你无法靠先验直觉猜出最优配置；优化（Optimization）让我们通过“数据（Data）+ 评测（Eval）”来声明意图，由算法自动改进系统**，而不是纯靠人肉反复调教提示词。

---

## [00:04:30] 优化的前提条件与核心价值

### AI 系统的三大支柱
要对 AI 系统做自动优化，必须同时具备三大要素：
1. **数据（Data）**：Rollouts、示范轨迹、人类反馈；
2. **系统（System）**：LLM、工作流或完整 Agent；
3. **指标与评测（Metric / Eval）**：通过率、精确匹配、LLM-as-Judge，或成本与延迟。

### [00:05:20] 模型越来越强，上下文优化还有必要吗？
面对“现在还需要折腾 Prompt 吗？”的常见质疑，Michael 给出清晰回答：**“微调措辞（让模型深呼吸）”确实越来越不必要，但上下文优化（Context Optimization）的核心价值在于“最后一公里适配（Last-Mile Adaptation）”**。

前沿实验室会让模型在通用任务上尽可能强，但落地到你的具体业务（比如从邮件提取日程写入日历，必须严格遵守 ISO 8601 日期格式、处理单封邮件多事件等隐性需求）时，很多隐含意图很难一次性用自然语言写进 Prompt，却极容易通过 **Eval 测试集**准确表达。自动优化的五大收益包括：**更高可靠性、领域适配、更低成本与延迟（大模型蒸馏到小模型）、从经验持续演化，以及跨代模型迁移的适应性**（当 GPT-5.4 升级到下一代模型时，基于同一套 Eval 一键重新优化即可）。

---

## [00:10:25] 上下文优化（Context Optimization）

### [00:10:30] 少样本优化（Few-shot Optimization）

#### 1. 少样本排序优化（*Fantastically Ordered Prompts*, Lu et al., 2022）
早期研究发现，LLM 对 Few-shot 示例的**排列顺序**极其敏感。该论文提出在无标签的探测集（Probing Set / Dev Set）上，通过最大化预测分布的**全局熵（Global Entropy）**（防止模型坍缩为永远只输出同一类别）与**局部熵（Local Entropy）**来筛选最佳示例排列，在 GPT-3 上相对随机排序最高带来约 8% 的准确率提升。虽然现代模型对顺序已不再如此敏感，但它奠定了“在验证集上系统性搜索 Prompt 组合”的范式。

#### 2. 自举推理（Bootstrap Reasoning）：STaR 与 DSPy BootstrapRandomSearch
现实中，带标签的数据往往只有 `(问题, 答案)`，缺乏**思维链（Chain-of-Thought）推理过程**。
- **STaR（Zelikman et al., 2022）**：通过拒绝采样（Rejection Sampling）挖掘推理轨迹——让模型自己生成 `(推理, 答案)`，答对则保留用于微调；答错则给出“正确答案提示（Hint）”反推合理推理过程再微调。
- **DSPy BootstrapRandomSearch（Khattab et al., 2023）**：无需微调权重，直接将自举机制用于上下文优化——用模型在训练集上跑出带推理的轨迹，经评测指标过滤掉答错的，保留答对的作为候选示范池（如 30 条），再随机采样不同子集组合（如每次抽 6 条）在验证集上择优。实验表明，这种自举推理的 Few-shot 效果显著优于无推理的普通 Few-shot 甚至人工撰写的思维链。

---

### [00:21:50] 反思式优化（Reflective Optimization）

核心思想是：**运行系统 → 观察得分与错误 → 让 LLM 反思“哪里能改得更好” → 生成新提示词迭代**。

#### 1. OPRO（*Large Language Models as Optimizers*, Yang et al., 2024）
Google DeepMind 提出的极简元提示（Meta-Prompt）框架：将历史上尝试过的所有提示词及其得分按升序排好喂给优化器 LLM，让它“写一条不同于历史且得分尽可能高的新提示词”。

![Slide 25: OPRO 在 GSM8K 上的实验结果表](./lec09/slides_png/slide_25.png)

如图 25（Table 1，均以预训练 PaLM 2-L 打分）所示，OPRO 自动演化出的指令全部击败了人工基线（`Let's think step by step.` 71.8%），其中 PaLM 2-L-IT 发现的 `Take a deep breath and work on this problem step-by-step.` 将 GSM8K 准确率推高至 **80.2%**。

> **课堂问答**：为什么让模型自己改写 Prompt 往往更有效？  
> **A**：早期模型对措辞敏感，模型自己写的 Prompt 更贴近其训练分布；而在现代强模型上，反思式优化的真正威力是**补齐隐性规范**（例如从报错中发现必须输出 ISO 日期格式，主动把规则写进 Prompt）。

#### 2. MIPROv2（Opsahl-Ong et al., 2024）
Michael 亲自牵头的 DSPy 核心优化器，以经典的鸢尾花分类（`classify_iris`）为例，完整流程分三步：
1. **自举 Few-shot 生成**：在训练集上跑多轮拒绝采样，收集高分成功轨迹作为候选示范集；
2. **有据可依的指令提议（Grounded Instruction Proposal）**：把**程序代码摘要（Program-aware）**、**训练数据分布摘要（Data-aware）**、**成功轨迹示例**以及**提示工程技巧**（如高风险场景设定，早期很有效）一并喂给提议 LLM，生成一批候选指令；
3. **贝叶斯代理模型联合搜索（Bayesian Surrogate Search）**：本质上是一个**多臂老虎机（Multi-Armed Bandit）**问题，利用 Optuna 的树结构帕森估计器（TPE）对候选 `(指令, 示范集)` 组合迭代采样：在小批量（Mini-batch）上评估并更新信念分布，每隔若干轮做一次全量验证防噪声，最终选出最优组合。

#### 3. 文本梯度（TextGrad, Yuksekgonul et al., 2024）
模仿 PyTorch 的反向传播，但全程在**自然语言空间**进行（并非真正的数值求导）：在多模块调用链末端拿到评测损失后，让 LLM 反思“这段输出该如何改进”，然后将自然语言反馈逐层反向传播给上游模块，指导各模块改写提示词。

#### 4. GEPA（*Genetic Pareto Prompt Evolution*, Agrawal et al., 2026）
目前上下文优化领域最前沿、仍在生产中高频使用的算法（已内置进 DSPy）。

![Slide 65: GEPA 遗传帕累托提示演化流程图](./lec09/slides_png/slide_65.png)

如图 65 所示，GEPA 的完整闭环包含两大创新：
1. **基于帕累托前沿的候选池过滤（Pareto Frontier Filtering）**：维护候选 Prompt 池 $P$ 及其在验证集每个子任务上的得分矩阵。若候选 $P_2$ 在任务 2 和任务 3 上都成功，而 $P_1$ 只解出任务 2，则 $P_2$ 帕累托支配 $P_1$，过滤后仅保留帕累托最优子集，避免过早收敛到单一平庸解。
2. **两种候选生成策略**：
   - **反思式提示变异（Reflective Prompt Mutation）**：从帕累托池抽 1 个候选在 Mini-batch 上跑 Rollout，根据文本反馈 $\mu_f$ 反思改写；
   - **系统感知合并（System-Aware Merge）**：针对多模块程序（如“提取邮件 + 选择表情”），从帕累托池抽 2 个候选（$P_2, P_3$），各取其演化得更好的模块提示词杂交合并为 $P_{\text{new}}$。

若 $P_{\text{new}}$ 在 Mini-batch 上性能提升，则在全量任务评估并加入候选池；否则丢弃，循环直至耗尽预算。以隐私保护推理系统 **PAPILLON** 为例，GEPA 从一句极简基线 Prompt 出发，经多代演化自动衍生出 PII 识别准则、结构化输出约束与详尽转换协议，单步即带来 8% 提升。

![Slide 68: GEPA 在多基准上的实验结果](./lec09/slides_png/slide_68.png)

如图 68（GPT-4.1 Mini 评测）所示，GEPA 与 GEPA+Merge 在六大基准上全面超越 MIPROv2（+5.64）、TextGrad（+6.11）等基线，综合均分从 53.03 跃升至 **66.36（+13.33）**；即便用开源小模型 Qwen3-8B 充当优化器也能取得 **+9.00** 的显著迁移增益。

---

## [00:51:25] 权重优化（Weight Optimization）

当我们可以访问模型权重时，主要有三大主流算法：**监督微调（SFT）**、**强化学习（RL：PPO 与 GRPO）**以及**同策略蒸馏（On-Policy Distillation）**。

### [00:51:35] 1. 监督微调（SFT / 离线硬蒸馏）
回顾第 2 讲的交叉熵损失（Cross-Entropy Loss），SFT 在 Agent 上的标准做法是：**让强教师模型（Teacher）在多样化 Agent 任务上生成轨迹 → 过滤（或直接信任强教师）→ 对学生模型（Student）做最大似然监督训练**。
- **OpenThoughts-Agent（Raoof et al., 2026）**：从大量论文与 Hugging Face 仓库汇集并筛选终端任务，选择教师生成 Rollout 并做长度/质量过滤。一个反直觉的发现是：**并非越强的教师越好**——用顶尖超大模型直接 SFT 3B 小模型，学生可能根本学不会其跳跃式推理，选择能力更接近学生的教师反而更佳。实验表明随着数据规模扩大，SFT 准确率稳步提升。
- **FireAct（Chen et al., 2023）**：用 GPT-4 在 CoT、ReAct、Reflexion 等多模式下生成正确轨迹，统一格式化后微调 Llama-2 13B，使其在 Agent 基准上达到 34% 准确率，反超 Prompt 驱动的 GPT-3.5（31%）。

### [00:58:15] 2. 强化学习（RL）：从 PPO 到 GRPO
与 SFT 不同，RL 是**同策略（On-Policy）**的——由学生模型亲自在环境中探索并获取**可验证奖励**（如代码单元测试通过率，或退而求其次用 LLM-as-Judge）。

- **PPO 的工程痛点**：需要同时在显存驻留 **4 个模型**（Policy、Reference、Value、Reward），每步需同时训练 **2 个模型**（Policy 与 Value 及其优化器状态），且计算广义优势估计（GAE）涉及昂贵的逐 Token 前向传播。
- **GRPO（Group Relative Policy Optimization, DeepSeekMath）**：彻底砍掉了 Value Model！仅需驻留 Policy 与 Reference（若用规则验证器则无需 Reward 模型），每步只需训练 **1 个模型**。其核心巧思是对同一提示词 $q$ 采样一组（$G$ 条）输出 $\{o_1, \dots, o_G\}$，直接用组内奖励的 **Z-score** 计算优势（Advantage）：

![Slide 92: GRPO 组内相对优势计算公式](./lec09/slides_png/slide_92.png)

$$\hat{A}_{i,t} = \frac{R_i - \text{mean}(\{R_1, \dots, R_G\})}{\text{std}(\{R_1, \dots, R_G\})}$$

其完整优化目标函数如下（包含新旧策略概率比、防止过度更新的 Clip 截断项以及防止偏离参考模型的 KL 散度正则项）：

![Slide 93: GRPO 完整目标函数与逐项拆解](./lec09/slides_png/slide_93.png)

$$\mathcal{J}_{\text{GRPO}}(\theta) = \mathbb{E}\left[q \sim P(Q), \{o_i\}_{i=1}^G \sim \pi_{\theta_{\text{old}}}(O|q)\right] \left[ \frac{1}{G} \sum_{i=1}^G \frac{1}{|o_i|} \sum_{t=1}^{|o_i|} \left\{ \min\left[ \frac{\pi_\theta(o_{i,t}|q, o_{i,<t})}{\pi_{\theta_{\text{old}}}(o_{i,t}|q, o_{i,<t})} \hat{A}_{i,t},\ \text{clip}\left(\frac{\pi_\theta(o_{i,t}|q, o_{i,<t})}{\pi_{\theta_{\text{old}}}(o_{i,t}|q, o_{i,<t})}, 1-\varepsilon, 1+\varepsilon\right) \hat{A}_{i,t} \right] - \beta \mathbb{D}_{\text{KL}}[\pi_\theta \| \pi_{\text{ref}}] \right\} \right]$$

在 **DeepSeek-R1** 的实践中，先纯 RL 得到 R1-Zero，再交替进行冷启动 SFT 与 GRPO 迭代得到最终的 R1；对比实验显示 GRPO 不仅更省显存、更简单，在数学推理上表现也优于 PPO。

### [01:09:40] 3. 同策略蒸馏（On-Policy Distillation）
Michael 用学国际象棋做了一个绝妙类比：
- **SFT（离线蒸馏）**：像在 YouTube 看世界冠军 Magnus Carlsen（ELO 2800+）下棋——你永远下不到他的那种局面，光看录像很难变强；
- **RL**：像自己下棋，输了只被告知“你输了（奖励 0）”，信号太稀疏，不知道具体哪一步走坏了；
- **On-Policy Distillation**：像**自己亲自下棋，同时旁边坐着一位大师教练，每走一步立刻告诉你这步棋在大师眼里的好坏**！

具体而言，学生模型自己采样生成轨迹（**On-Policy**），然后由白盒教师模型对学生轨迹的**每一个 Token** 计算条件对数概率，通过最小化**反向 KL 散度（Reverse KL Divergence）**提供**逐 Token 密集信号**。例如经典的物理常识题“把冰块放进开火的煎锅里加倍再减半，一小时后剩几块？”：学生算出 20 块时，教师会在学生说出“冰块不会融化”的精准 Token 位置给予严厉惩罚。

![Slide 103: Qwen3 同策略蒸馏与 RL 性能及算力对比](./lec09/slides_png/slide_103.png)

如图 103（Qwen3 技术报告 Table 21）所示，用大教师对 32B 以下小模型做同策略蒸馏，仅消耗 **1,800 GPU 小时**（比 RL 的 17,920 小时节省近 **10 倍**算力），却在 AIME '24（**74.4%** vs. 67.6%）与 GPQA-Diamond（**63.3%** vs. 61.3%）上全面反超强化学习。

![Slide 104: 权重优化三大方法对比总结](./lec09/slides_png/slide_104.png)

图 104 一目了然地总结了 SFT、RL 与 On-Policy Distillation 在轨迹来源、学习信号密度与训练目标上的核心差异：同策略蒸馏恰恰兼具了 RL 的 On-Policy 轨迹与 SFT 的逐 Token 密集信号。

---

## [01:15:40] 用 Agent 做优化（Optimization with Agents）

既然 Agent 已经能读代码、跑实验、看日志，为什么不直接让 Agent 优化系统本身？
1. **自我改进的 Harness（Darwin Gödel Machine & Meta-Harness）**：
   - **Darwin Gödel Machine（Zhang et al., 2026）**：维护一棵 Git 提交历史档案树，按“评测得分正比、子节点数反比”采样父节点，让 Agent **直接修改自己的 Harness 代码**（如自主演化出上下文压缩、历史感知补丁生成、细粒度文件查看等特性）。消融实验证明“自身修改”与“开放式探索历史分支（而非只改最新版）”缺一不可。
   - **Meta-Harness**：类似思路，让 Agent 持续迭代 Harness 代码，在 Terminal-Bench 上击败其他演化策略拿下最高分。
2. **Auto-Research（Karpathy 推广的自主科研循环）**：
   Agent 在代码库中自主循环：`读取上下文 → 提出改动假设并 Commit → 运行实验 → 若指标提升则保留，否则 Revert 并记入日志`。Karpathy 将其用于 NanoGPT / NanoChat Speedrun，Agent 自主尝试调整 Batch Size、Warmdown 策略甚至随机种子。在这种范式下，**评测指标与 Eval 的设计成了最核心的人类控制点**。

---

## [01:18:55] 实战选型：上下文优化 vs. 权重优化？

- **两者并非互斥（BetterTogether, Soylu et al., 2024）**：实验证明“先优化 Prompt → 再优化权重 → 再优化 Prompt”的交替策略往往效果最佳。
- **样本效率 vs. 数据吞吐**：

![Slide 119: GEPA 与 GRPO 的样本效率对比曲线](./lec09/slides_png/slide_119.png)

如图 119（Qwen3 8B 在 HotpotQA 与 IFBench 上的对比）所示，**上下文优化（GEPA）的样本效率远高于 RL（GRPO）**——GEPA 仅用不到 5,000 次 Rollout 就迅速拉高至最高分，而 GRPO 跑完 24,000 次 Rollout 仍明显落后；但当拥有海量数据时，权重优化（如 OpenThoughts-Agent）能持续吸收大数据红利。

**工程决策清单**：
- **优先用上下文优化**：① 依赖闭源 API 强模型（无微调权限）；② 系统变化快，需要按天高频重优化；③ 环境交互（Rollout）成本极高，要求极高样本效率。
- **优先用权重优化**：① 小模型对 Prompt 不敏感，上下文优化见顶；② 已有强教师模型，希望蒸馏出低成本、低延迟的小模型；③ 上下文优化不断往 Prompt 里堆规则，导致上下文过长、推理变慢或超限。
