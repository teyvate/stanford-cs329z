# Lecture 2: LLMs for Builders

- **课程**：Stanford CS329Z: Engineering AI Agents（Fall 2026）
- **主讲**：Michael Ryan（联合授课：Diyi Yang、John Yang）
- **日期**：2026-09-28
- **视频**：[LLMs for Agent Builders: Context Engineering | Stanford CS329Z Lecture 2](https://www.youtube.com/watch?v=Vr1NzH8bT44)
- **官方讲义**：[lecture02.pdf](https://web.stanford.edu/class/cs329z/slides/lecture02.pdf)（本地已渲染至 `./lec02/slides_png/`）

> **编写说明**：本章严格忠实于原讲座字幕脉络，纯口述部分与课堂 Q&A 完整保留；凡字幕中依赖画面图表、公式、代码或基准数据的部分，均已结合对应 Slide 图像改写补全，并嵌入相对路径插图供对照。

---

## 1. 开场与大语言模型技术栈（The LLM Stack）`[00:00:05]`

欢迎来到 CS329Z 的第二讲。我是主讲之一 Michael Ryan，今天我们要讲的主题是 **LLMs for Builders（面向构建者的大语言模型）**。

大语言模型背后的技术栈非常深，我们可以大致将其划分为三个层次（如 Slide 2 的金字塔所示）：
1. **底层：LLM 工程（LLM Engineering）**：分布式算力集群搭建、GPU Kernel 编写、模型架构设计、Scaling Laws、Tokenizer、预训练（Pretraining）、后训练（Post-training）与强化学习（RL）。这是斯坦福 **CS336（Language Models from Scratch）** 的核心范围。
2. **中层：LLM 适配（LLM Adaptation）**：将通用模型适配到特定场景，包括微调（Finetuning）、蒸馏（Distillation）、上下文学习（In-Context Learning）、LoRA 以及基于反馈的学习（RLHF / DPO）。斯坦福 **CS224N** 覆盖了从底层算法到应用层的宽广领域。
3. **顶层：LLM 应用（LLM Applications）**：在模型之上构建聊天机器人（Chatbots）、RAG 以及 **Agents**（含 Agent 框架、多 Agent、记忆、主动式 Agent、评测与设计）——这正是 **CS329Z** 所处的位置。

![Slide 02: 大语言模型三层技术栈与课程定位](./lec02/slides_png/slide_02.png)

虽然本学期绝大部分时间我们都会站在最顶层“使用”模型来构建 Agent，但今天这节课的目标，是带你掀开底层引擎盖，理解**训练与推理现代 LLM 时的核心设计决策**，以及这些决策如何直接演化为**使用 LLM 时的真实限制**。例如，理解 KV Cache 的机制与不同注意力架构的差异，将直接帮助你为长上下文 Agent 任务选对模型、写好脚手架（Harness）。

今天的内容依次分为五部分：什么是语言模型、语言模型架构、模型训练、模型推理，以及面向 Agent 的 LLM 工程实践。

---

## 2. 什么是语言模型与采样解码策略 `[00:03:55]`

### 语言模型的数学本质 `[00:04:00]`

回归最底层的定义，一个语言模型所做的事情其实非常纯粹——**计算一个 Token 序列的概率**：

$$P(x_1, x_2, \dots, x_T) = \prod_{t=1}^{T} P(x_t \mid x_1, \dots, x_{t-1})$$

你可以先粗略把 Token 理解成词。例如对于句子 *"The class was about agents."*：模型先给出 $P(\text{"The"}) = 0.0377$，再给出条件概率 $P(\text{"class"} \mid \text{"The"}) = 0.1$，以此类推，把序列中每个 Token 在前文条件下的概率连乘起来，就是整段文本的概率（工程实现中因为连乘极小概率会导致数值下溢，通常改为对数概率求和 $\sum \log P$）。

### 生成式（Generative）vs. 判别式（Discriminative）`[00:05:25]`

- **判别式模型**（如逻辑回归、SVM、分类器）学习的是类别之间的边界（比如在猫狗图片之间画一条分界线）；
- **生成式模型**学习的是数据本身的概率分布，既能评估一组像素“像猫”的概率有多高，也能直接采样生成新的样本。

课堂思考题：上面那个建模 Token 序列概率的语言模型，属于生成式还是判别式？虽然从单步看它像是在词表里做分类（边界略显模糊），但因为它可以对**任意 Token 序列建模联合概率分布**并从中采样生成文本，因此语言模型本质上是**生成式模型**。

### 自回归采样与解码策略（Decoding Strategies）`[00:07:35]`

给定前缀 `"The class was about"`，模型会输出整个词表（现代模型常见约 128K 个 Token）上的概率分布（例如 `to: 0.3171`、`as: 0.0491` 等）。选出下一个 Token（如 `to`）拼回序列尾部变成 `"The class was about to"`，再继续预测下一个（如 `be`、`begin`、`go`、`start`、`get`），如此循环。

在每一步如何从概率分布中挑出下一个 Token，有几种核心解码策略：
- **贪心解码（Greedy）**：每一步永远选概率最高的那个 Token。
- **Top-p（Nucleus Sampling）**：按概率从高到低累加，直到累计概率超过阈值 $p$（如 30%），只在这个截断集合里采样。
- **Top-k**：只保留概率最高的 $k$ 个候选 Token（如 Top 5），再从中采样。
- **温度（Temperature, $T$）**：在 Softmax 归一化之前，将所有 logits 除以超参数 $T$ 再重新归一化。结合 **Slide 20** 对 `"I am tired, I will take a ___"` 的分布变化可以直观看出：
  - 当 $T = 0.1$ 时，分布极其尖锐，`nap` 几乎独占 **100%** 概率；
  - 当 $T = 0.5$ 时，`nap` 占约 75%，`break` 约 18%，其余极低；
  - 当 $T = 1.0$ 时，`nap` 约 50%，`break` 约 25%，`rest`、`bath`、`shower` 分别占 7%–11%；
  - 当 $T = 2.0$ 时，分布被显著拉平，五个词的概率分布到 13%–34%，输出更加多样。

![Slide 20: 温度参数 T 对 Next-Token 概率分布的平滑效果](./lec02/slides_png/slide_20.png)

- **束搜索（Beam Search）**：不必每步只留一条路径，而是同时展开并维护多条候选分支，往后多看几步再综合决定保留哪条序列。代价是时间和显存开销大幅增加。

**选型权衡**：温度和 Top-p / Top-k 负责控制多样性——数学与代码这类答案确定性高的任务适合**低温度**，创意写作适合**高温度**；而 Beam Search 则需要结合算力预算权衡。

### 课堂 Q&A `[00:11:45]`

- **问：温度的取值有固定上下界（比如 0 到 2）吗？**
  - **答**：没有硬性上限，它本质只是一个缩放因子，用来把尖锐的分布拉平或压尖，因此不同数值并没有绝对通用的直观含义。
- **问：每步都是在所有可能词汇上算概率吗？现代模型词表多大？**
  - **答**：是的，是在固定大小的词表（Vocabulary）上算概率，现代模型通常把文本切分为子词 Token，词表大小常见在 **128K** 左右（具体取决于模型设计）。
- **问：推理过程中可以动态调整（热切换）温度吗？会影响 KV Cache 吗？**
  - **答**：虽然实战中不常见，但完全可以热切换，而且温度只作用于采样阶段，**不会导致 KV Cache 失效**。
- **问：Beam Search 在语言模型里靠什么评判哪条 Beam 更好？**
  - **答**：取决于任务——可以用序列整体的联合对数概率（往后看几步谁的总概率更高），在数学/代码场景下也可以接入外部验证器（Verifier）或价值函数（Value Function）来引导搜索。
- **问：温度是在训练时学出来的，还是推理时手动设的？推理模型（Reasoning Models）里温度还有用吗？**
  - **答**：常规预训练不用温度，它没有梯度信号，是推理时的超参数；但在 **RL 训练阶段**因为需要做推理 Rollout 采样，也会用到温度。对于推理模型，温度同样会影响其思考链的生成，也是需要调优的设计项之一。

---

## 3. 语言模型架构：Transformer、自注意力与线性注意力 `[00:16:05]`

早期的语言模型架构从 2010 年前的 **N-gram 统计模型**（纯靠统计词频共现算条件概率），演进到 2003 年首个神经网络语言模型、2010 年 RNN、2014 年 LSTM。如今统治现代大模型的则是 Google 2017 年在 *Attention Is All You Need* 中提出的 **Transformer**。原论文采用 Encoder–Decoder 架构，但现代大语言模型绝大多数是 **Decoder-only（仅解码器）** 架构，下面我们一步步拆解它的内部计算。

### Decoder-only Transformer 与因果自注意力（Causal Self-Attention）`[00:17:50]`

以输入序列 `["The", "class", "was", "about"]`（长度 $n=4$）为例：
1. **词嵌入与位置编码（Token Embedding + Positional Embedding）**：先通过可训练的嵌入表把每个 Token 映射成向量；由于后续注意力计算本身对顺序不敏感，必须将**位置编码**加到每个 Token 向量上，标记它是第 1、2、3、4 个词，再把这 4 个向量堆叠成一个矩阵。
2. **自注意力层（Attention Layer，Slide 44）**：
   - 先对输入矩阵做 **Layer Norm** 归一化；
   - 将归一化后的矩阵分别与三个可训练权重矩阵 $W_Q$、$W_K$、$W_V$ 相乘（并加上偏置项 Bias），得到对应的激活矩阵 **Query ($Q$)**、**Key ($K$)** 和 **Value ($V$)**；
   - 计算 $Q K^T$ 得到一个 $n \times n$（本例为 $4 \times 4$）的注意力分数矩阵；
   - **施加因果掩码（Causal Attention Mask）**：将上三角部分全部遮蔽（如 Slide 44 顶部的黑色阶梯遮罩），确保前面的词（如 `The`）绝不能“偷看”后面的词（如 `about`），从而保证训练与自回归解码时的行为一致；
   - 除以 $\sqrt{d_k}$ 保持数值稳定，再逐行做 **Softmax** 使每行权重之和为 1；
   - 将 Softmax 权重矩阵与 $V$ 相乘，经输出投影矩阵映射回模型隐藏维度，并加上**残差连接（Residual Connection）**以保障梯度顺畅回传。

![Slide 44: 多头因果自注意力层完整矩阵计算流程](./lec02/slides_png/slide_44.png)

3. **多头注意力与堆叠**：实际模型不会只做单头注意力，而是并行堆叠多组 $W_Q, W_K, W_V$ 构成**多头注意力（Multi-Head Attention）**，让模型从多个子空间同时捕捉语义关系，将各头输出拼接后再投影回原维度。之后依次接 **Layer Norm → 前馈网络（Feed Forward） → 残差连接**，这就构成了一个完整的 **Transformer Block**。
4. **深度堆叠与 LM Head**：将几十上百层 Transformer Block 堆叠起来，最后通过 **Language Modeling Head** 从隐藏维度投影到词表大小，取最后一个位置的输出向量，就是对下一个 Token 的概率预测。

**课堂 Q&A 精选**：
- **问：因果掩码已经按矩阵排列顺序遮蔽了未来词，为什么还需要额外加位置编码？**
  - **答（Michael 与助教补充）**：因果掩码确实是网络里唯一隐含一点顺序信息的地方，但如果不加位置编码，模型只能靠“自己数前面有多少个 Token 可见”来艰难地归纳位置，实际训练中几乎学不好；直接显式提供位置编码，模型就能立刻知道每个 Token 的准确相对/绝对位置。

### 注意力 vs. 循环网络，以及线性注意力（Linear Attention）`[00:28:35]`

回顾原论文 *Attention Is All You Need* 的核心复杂度对比（见下方 **Slide 61**，$n$ 为序列长度，$d$ 为表示维度）：

- **Transformer 胜出的关键**：Self-Attention 的串行操作数仅为 **$O(1)$**，整段序列可以在 GPU 上一次性并行前向计算，而 RNN 必须按 $O(n)$ 一步步串行递推。（顺带一提，原论文表格里被称为“Big”的模型其实只有约 2 亿参数，放在今天动辄万亿参数的时代只能算“超超超小杯”。）
- **Transformer 的阿喀琉斯之踵**：每层计算复杂度与序列长度呈 **$O(n^2)$ 平方级增长**，导致超长上下文极其昂贵。

![Slide 61: Attention Is All You Need 复杂度与并行性对比表](./lec02/slides_png/slide_61.png)

为了缓解 $O(n^2)$ 瓶颈，**线性注意力（Linear Attention）**提出了一个巧妙的代数变换：**去掉 Softmax**，使矩阵乘法满足结合律——不再先算 $(Q K^T) V$（产生 $n \times n$ 矩阵），而是先算 $K^T V$，得到一个维度固定为 $d \times d$ 的**压缩状态矩阵 $S$**（例如本例中从 $4 \times 4$ 变为 $3 \times 3$）。每来一个新 Token，只需把新的 $K_t^T V_t$ 累加进状态矩阵 $S_t = S_{t-1} + K_t^T V_t$，再与 $Q_t$ 相乘即可，旧激活值全部丢弃。

线性注意力的优缺点非常鲜明：
- **优势（Slide 83）**：显存占用是与序列长度无关的常数级，计算复杂度从 $O(n^2)$ 降为 $O(n)$。从 *Transformers are RNNs* 的实测曲线可以看到，随着序列长度从 $2^9$ 增至 $2^{16}$，Softmax Attention（红线）的时间和显存均呈平方级飙升（到 $2^{12}$ 就远超线性注意力），而 Linear Attention（黑线）始终保持优雅的线性增长。
- **代价（Slide 84）**：长上下文精确检索能力明显退化。在 **RULER**（大海捞针基准，包括单键 `S-NIAH`、多键 `MK-NIAH`、多值 `MV-NIAH`）测试中，当序列长度从 1k 增至 4k 时，标准注意力模型 **Llama2-7b** 仍能保持约 **84%** 的高准确率（直到超过 4k 训练窗口才骤降）；而基于线性注意力的 **RWKV-v5-7b** 从约 87% 跌至约 **52%**，**Mamba-2.8b-slimpj** 更是从约 62% 暴跌至约 **18%**。根源在于线性注意力被迫把所有历史信息都挤进一个固定大小的状态矩阵里，无法像全局注意力那样直接回溯到原始 Token。
- **关于上下文长度上限**：Transformer 或线性注意力本身并没有写死长度上限，真正决定上限的是**位置编码以及预训练/长上下文扩展阶段见过的最大长度**。

![Slide 83: 线性注意力与 Softmax 注意力的计算耗时与显存占用对比](./lec02/slides_png/slide_83.png)

![Slide 84: RULER 大海捞针基准上标准注意力与线性注意力模型的长上下文退化对比](./lec02/slides_png/slide_84.png)

### 工程实战：混合注意力架构（Hybrid Attention）与 Kimi K3 `[00:33:45]`

既然全局注意力擅长长文检索但贵，线性注意力快省显存但易遗忘，工程界的主流解法就是**混合架构**——大部分层用线性注意力提速省显存，每隔几层穿插一层全局注意力（或滑动窗口注意力）恢复长距离检索能力。

如 **Slide 89**（引自 Songlin Yang *DeltaNet Explained*）所示，在纯线性注意力 DeltaNet 中混入滑动窗口或全局注意力后，常识问答（无需回溯长上下文）丝毫不受影响（始终 42.1），而上下文检索（Retrieval）得分从 **22.7 飙升至 30.2 / 32.7**。

![Slide 89: 线性注意力 DeltaNet 混入滑动窗口与全局注意力的性能对比](./lec02/slides_png/slide_89.png)

再看当下最热门的开源前沿模型之一 **Kimi K3**（`arXiv:2607.24653`，**Slide 90**），你现在已经能一眼看懂它的宏观架构：底层视觉编码器 `MoonViT-V2` + `Embedding` 之上，主体以 **3 层线性注意力（KDA: Kimi Delta Attention）+ `Stable LatentMoE`（前馈网络）** 与 **1 层门控多头潜变量注意力（Gated MLA）+ `Stable LatentMoE`** 交替堆叠。

![Slide 90: Kimi K3 混合线性注意力（3×KDA）与门控全局注意力（1×Gated MLA）架构](./lec02/slides_png/slide_90.png)

**为什么这些架构知识对 Agent 构建者很重要？** 因为 Agent 天然面对极长上下文且极度看重推理效率。懂了底层架构，你在选型和设计脚手架时就能做出清醒判断（例如面对强检索依赖的长上下文任务，该不该避开纯线性注意力模型）。

---

## 4. 大语言模型训练全链路：Pretraining → Midtraining → Post-training `[00:36:00]`

### 损失函数：交叉熵损失（Cross-Entropy Loss）`[00:36:05]`

任何深度学习都需要损失函数来指导权重更新。假设训练语料为 `"The class was about how agents work..."`，输入前缀 `"The class was about"` 后，真实下一个词是 `how`（假设模型当前给它的预测概率是 `0.0124`）。我们取该真实 Token 预测概率的**负对数 $-\log P(x_t)$** 作为损失——模型给正确词分配的概率越高，损失越低。把词表上用指示函数选出真实 Token 的负对数概率写出来，就是标准的**交叉熵损失（Cross-Entropy Loss）**。

### 预训练（Pretraining）与数据清洗漏斗 `[00:38:05]`

预训练的核心功夫在**数据工程**：从互联网抓取海量原始 HTML → 用 `resiliparse`、`trafilatura` 等规则工具抽取纯文本 → 语言识别（Language ID） → 启发式规则过滤（剔除乱码符号过多、重复度过高的垃圾页） → 模型打分质检 → 去重（Deduplication）与去污染 → 形成最终语料。

以开源高质量预训练数据集标杆 **DCLM（DataComp-LM, `arXiv:2406.11794`）** 为例（**Slide 103**），其从 Common Crawl 提取 `DCLM-Pool` 后的过滤漏斗极其严苛：
- **启发式清洗阶段**：英语过滤直接筛掉 **50.8%**，重复过滤掉 9.6%、其他规则（词长/省略号/停用词）掉 9.0%、页长过滤掉 7.9%、删词比过滤掉 2.0%、URL 过滤掉 0.8%，仅剩 **19.9%**；
- **去重阶段**：Bloom filter 去重再剔除 6.2%，剩 **13.7%**；
- **模型质检阶段**：FastText 质量分类器再筛掉 12.3%，最终仅保留原始网页的 **1.4%** 构成 `DCLM-Baseline`！

![Slide 103: DCLM 预训练数据从 Common Crawl 清洗至 1.4% 的过滤漏斗](./lec02/slides_png/slide_103.png)

即便经过如此严苛的清洗，抽样看 DCLM 里的文档依然五花八门（动漫黑客论坛帖子、美国烹饪学院介绍、汇编语言移位函数文档等）——正是这种极高多样性赋予了模型广博的世界知识。此外（如 *The Pile* 所示），除了网页，还会纳入学术论文、代码、对话等来源，并通过小模型代理实验来优化**数据配比（Data Mixing）**（如 30% 网页 + 20% GitHub 等）。

### 中期训练（Midtraining / Cooldown）`[00:42:35]`

在预训练后期进入冷却（Cooldown）阶段时，通常会调整数据配比，大幅提高目标领域（数学、代码、商业软件等高质量数据）的权重。例如 **Slide 109** 展示了开源项目 Marin / OpenAthena 在 25 万亿 Token 策展中，如何将预训练阶段与冷却阶段不同质量分级（`Q0`–`Q4`）的领域权重重新调配（例如在 Cooldown 阶段显著拉高 `Business Software and Strategy` 高质量档位 `Q4` 的比重）。学界已有明确证据表明：如果你知道后续要对模型做某垂直领域的微调，提前在预训练/中期训练里混入该领域数据，不仅能降低目标领域测试损失，甚至连带帮助其他领域的泛化——**Midtraining 本质上是在预训练分布与后训练目标分布之间架起桥梁**。

![Slide 109: 预训练与冷却（Cooldown）阶段的分领域、分质量档位数据配比](./lec02/slides_png/slide_109.png)

### 后训练（Post-training）：SFT、RLHF 与 RLVR `[00:44:05]`

1. **指令微调（SFT / Instruction Finetuning）**：使用精心编写的“指令—高质量回答”样本（如“氮气的沸点是多少”及规范回答），教会模型像一个对话助手那样遵循指令作答。
2. **基于人类反馈的强化学习（RLHF）**：源自 InstructGPT，先对同一 Prompt 采样多个回复让人类标注员排序，训练奖励模型（Reward Model），再用 RL 优化策略。但人类反馈存在明显痛点：
   - **标注不一致**：同一个人隔几周面对同样的两个回复，偏好都可能反转；且不同人偏好各异；
   - **诱导不良激励**：人类天然喜欢听好话，导致模型学会**虚伪奉承（Sycophancy）**；
   - **伦理隐患**：早期大量标注外包给低收入地区工人，面临极低报酬与恶劣有害内容的心理冲击。
3. **基于可验证奖励的强化学习（RLVR）**：为了绕开不可靠的主观打分，直接在存在客观标准答案的领域（如数学题答案对不对、代码能不能跑通单元测试）采用**程序自动验证的确定性奖励**，成为推动推理与 Agent 能力跃迁的核心引擎。

### 面向 Agent 的专项训练：以 SWE-smith 为例 `[00:47:30]`

以 John Yang 等人开发的 **SWE-smith（`arXiv:2504.21798`）** 为例（**Slide 117 & 118**），看看业界如何大规模合成编程 Agent 的训练环境：
1. **构建可执行环境**：抓取真实 GitHub 仓库，先让现有 `SWE-agent` 尝试自动安装并跑通原有单元测试，再基于成功记录打包为标准 Docker 镜像；
2. **程序化制造 Bug 与任务**：通过程序化修改 AST、LLM 生成 Bug、组合多个 Bug、以及**逆转历史 PR（PR Mirroring）**等方式，批量合成带 Bug 补丁、问题描述及可验证测试用例的新任务实例；
3. **训练效果（Slide 118）**：仅用 **5,000 条**合成任务轨迹微调 Qwen2.5-32B 得到的开源模型 **`SWE-agent-LM-32B`**，在 SWE-bench Verified 上从最初约 9% 一路跃升至 **40.2%**（SWE-bench Lite 达 **30.7%**），甚至超过了同框架下用 GPT-4o 跑 SWE-agent（23.0%）与 Agentless（38.8%）的表现，并遥遥领先同期的开源 32B/72B 对手（如 `SWE-gym-32B` 20.6%、`R2E-Gym-32B` 34.4%、`Qwen3-235B-A22B` 34.4%）。

![Slide 117: SWE-smith 自动化构建代码仓库 Docker 环境与合成 Bug 任务流水线](./lec02/slides_png/slide_117.png)

![Slide 118: SWE-smith 训练出的开源模型在 SWE-bench Lite 与 Verified 上的评测对比](./lec02/slides_png/slide_118.png)

### 课堂 Q&A `[00:49:10]`

- **问：要训练能持续运行数天甚至数周的超长周期（Long-horizon）Agent，通常用什么训练方式？**
  - **答**：一方面需要**长上下文扩展（Long-context extension）**，在预训练后期专门拉长文档训练位置编码；另一方面目前最核心的是构建**长周期 RL 环境**——如今专门生产高质量 Agent RL 环境已经成为一门非常赚钱的生意，许多公司雇佣专家或合成极难的长周期仓库任务用于训练与评测（代码领域最成熟，面向通用办公的 GDP-val 类环境也在快速涌现）。
- **问：互联网高质量文本总有一天会被用光，我们会撞上数据墙吗？**
  - **答**：如今全球每天都在生成数万亿合成 Token，而训练一个前沿开源模型通常不超过 36 万亿 Token，算力上我们完全能自己生成全套预训练数据（只是不建议纯合成，因为互联网的真实多样性依然不可替代）。但长期来看，互联网存量数据确实会趋于饱和，未来必须更依赖 RL 与环境交互来持续突破上限。
- **问：Pretraining 和 Midtraining 到底有什么严格区别？**
  - **答**：老实说行业里很大程度上靠“体感（vibes）”区分——通常 Midtraining 会配合学习率冷却并切换数据分布。业内有个形象的说法：**Pretraining 时你根本不知道海量数据里具体有什么；Midtraining 时你大概知道混进了不错的高质量数学/代码，但体量依然大到没法细看；到了 Post-training，你才真正清楚每一条训练数据长什么样**。

---

## 5. 大语言模型推理与测试时扩展（Inference & Test-Time Scaling）`[00:52:45]`

### Prefill vs. Decode、Roofline 模型与 KV Cache `[00:52:55]`

与擅长复杂分支控制的 CPU 不同，GPU 把绝大部分芯片面积都堆给了海量并行算术单元（ALU），追求极致的并行矩阵计算吞吐。理解 LLM 推理瓶颈最经典的工具是 **Roofline 性能模型（Slide 134）**：
- 横轴为**算术强度（Arithmetic Intensity, FLOP/Byte）**，纵轴为实际可达算力（FLOP/s）；
- 芯片有两个硬天花板：斜线是**显存带宽上限（Bandwidth GB/s）**（把权重和 KV Cache 从显存搬运到计算核心的速度），水平线是**峰值算力上限（Peak FLOP/s）**。落在拐点左侧叫 **Bandwidth-bound（内存带宽受限）**，落在右侧叫 **Compute-bound（算力受限）**。

![Slide 134: Roofline 性能模型下的 Prefill（算力受限）与 Decode（带宽受限）](./lec02/slides_png/slide_134.png)

LLM 一次推理天然分为两个瓶颈截然不同的阶段：
1. **预填充阶段（Prefill）**：一次性把用户的完整 Prompt（比如一整篇待修改的论文）并行送入模型做单次前向计算，计算密度极高，处于 **Compute-bound**，对应的核心延迟指标是 **TTFT（Time to First Token，首字延迟）**。
2. **解码阶段（Decode）**：每次只能自回归生成 **1 个新 Token**，却要把整个模型权重和历史所有层的 $K$、$V$ 激活矩阵都从显存搬运一遍，算术强度极低，处于 **Bandwidth-bound**，对应指标是 **TPOT（Time per Output Token，单字生成耗时）**。
- **KV Cache**：在逐步 Decode 时，除了历史 Token 的 $K$ 和 $V$ 激活值必须缓存起来供后续注意力复用之外，其余中间激活都可以丢弃。这部分随生成长度线性增长的缓存就是 **KV Cache**，也是长上下文推理最吃显存的核心组件。

### 投机解码（Speculative Decoding）`[00:57:35]`

既然 Decode 阶段因为“一次只算 1 个 Token”导致 GPU 算力大量闲置，一个聪明的加速技巧就是**投机解码**：先用一个极小的草稿模型（Draft Model）飞快地自回归猜出后续 $K$ 个 Token，再把这 $K$ 个 Token **打包一次性交给主大模型并行验证**（瞬间变成类似 Prefill 的高算力利用率操作），从第一个被主模型拒绝的位置回退重来，在**数学上完全不损失主模型输出质量**的前提下大幅提速。

如 **Slide 137**（`arXiv:2302.01318`）的实测曲线所示：
- 在代码基准 **HumanEval** 上，随着草稿数 $K$ 从 0 增至 7，平均生成 128 Token 的耗时从约 **1,800 ms 暴降至约 680 ms**，接受率保持在 **0.68–0.94**；
- 而在新闻摘要 **XSum** 上，接受率下降更快（$K=7$ 时降至约 0.46），最佳耗时停留在约 **950 ms**（$K=3$ 左右）。这说明**代码等结构化、可预测性更强的领域，从投机解码中获益最大**。

![Slide 137: 投机解码在 HumanEval 与 XSum 上的耗时加速与接受率曲线](./lec02/slides_png/slide_137.png)

### 推理模型与测试时扩展（Inference-Time / Test-Time Scaling）`[00:59:55]`

除了增大训练参数量和训练数据量，**测试时扩展（Test-Time Scaling）**开辟了第三条缩放轴——在推理阶段允许模型花更多算力（生成更多思考 Token）来换取更高质量的答案：
- **从 CoT 到原生推理模型（Reasoning LLMs）**：早期的思维链（CoT）靠 Prompt 激发，而现代推理模型经过专门训练，能够进行超长思考、在推理中途自我纠错并出现“Aha moment”（例如算到一半突然停下说 *"Wait, that can't be right..."*）。
- **用户可控的成本—精度曲线（Slide 142）**：在 GPT-6 Astra 发布的 **Agents' Last Exam** 评测图中（横轴为单任务成本 $\$0.02$–$\$20.00$，纵轴为得分 30%–61%），同一模型只需滑动推理档位（`Low` → `Medium` → `High` → `Max`），就能沿着帕累托前沿显著拉高得分（GPT-6 Astra 最高逼近 60%）。这把算力分配权直接交给了用户和 Agent 构建者——难题多花钱多思考，简单题低档位秒答。

![Slide 142: GPT-6 Astra 在 Agents' Last Exam 上随推理档位提升的成本—得分曲线](./lec02/slides_png/slide_142.png)

- **业界是如何训练“可调推理强度”的？（Slide 144）**
  - **Inkling（Thinking Machines）**：在 RLVR 的可验证任务奖励基础上，减去一个与档位挂钩的 Token 长度惩罚项：
    $$R(e) = R_{\text{task}} - \lambda(e) N_{\text{tokens}}$$
    在 `low effort` 档位把惩罚系数 $\lambda(e)$ 设大，迫使模型简洁作答；在 `high effort` 档位把 $\lambda(e)$ 设小，鼓励充分展开思考。
  - **Kimi K3（Moonshot）**：采用三档阶梯奖励——答对得 **+1**、答错得 **0**、**答错且超出预算得 -1**（答对允许略超预算，答错绝不许浪费 Token）。团队分别针对三类任务（General Task、General Agent、Coding Agent）× 三档推理强度（High、Med、Low）训练了 **9 个教师模型**，最后通过**多教师蒸馏（Multi-Teacher Distillation）**统一蒸馏进最终发布的单个学生模型中。

![Slide 144: Inkling 长度惩罚公式与 Kimi K3 九教师蒸馏机制](./lec02/slides_png/slide_144.png)

- **其他测试时扩展手段**：
  - **有外部验证器时（Repeated Sampling）**：像 *Large Language Monkeys* 那样多次并行采样，只要有一次通过单元测试/验证器就算成功，覆盖率随采样次数稳步提升；
  - **无外部验证器时（Self-Consistency）**：采样多条推理轨迹后做多数投票（例如三次算出的答案分别是 `$18`、`$26`、`$18`，投票选 `$18`），同样具备良好的扩展性。

---

## 6. 面向 Agent 的 LLM 工程：结构化 I/O、上下文工程与递归语言模型 `[01:05:00]`

回到第 1 讲的 Agent 骨架图，既然我们把 `LLM Core` 嵌入在复合系统里，就必须解决两大工程核心问题：**如何可靠地约束模型输入输出（Structured I/O）**，以及**如何高效管理塞进模型的上下文（Context Engineering）**。

### 结构化输入输出（Structured I/O）与受限解码 `[01:05:25]`

1. **受限解码（Constrained Decoding，以 SGLang 为例，Slide 153 & 154）**：
   - 当我们要求模型严格输出 JSON（例如以 `{"summary": "` 开头）时，推理引擎可以基于正则表达式/语法构建**有限状态机（FSM）**。
   - 如 **Slide 153** 所示，普通 FSM 仍需逐个 Token 调用 LLM；而 **SGLang 的压缩状态机（Compressed FSM）**发现 `{"summary": "` 这几个连续 Token 是完全确定性的、没有任何分支选择，便会直接跳过 LLM 前向计算，只在真正需要自由生成的分支节点才调用模型（且可把词表掩码限定在合法候选集内）。
   - 这不仅 100% 保证了输出格式合法，还极大提升了吞吐量——如 **Slide 154** 所示，在 Llama-7B 的 11 项基准测试（MMLU、ReAct Agents、JSON Decoding、DSPy RAG Pipeline 等）上，SGLang 的归一化吞吐量大幅领先 vLLM、Guidance 和 LMQL。

![Slide 153: SGLang 普通 FSM 与跳过确定性 Token 的压缩 FSM 对比](./lec02/slides_png/slide_153.png)

![Slide 154: SGLang 与 vLLM、Guidance、LMQL 的结构化解码吞吐量对比](./lec02/slides_png/slide_154.png)

2. **声明式接口（DSPy Signatures，Slide 155）**：
   在 DSPy 中，开发者用纯 Python 类型声明任务的输入输出契约，例如：
   ```python
   class Extract(dspy.Signature):
       """Extract contact info."""
       message: str = dspy.InputField()
       name: str = dspy.OutputField()
       email: Optional[str] = dspy.OutputField()
       intent: Literal["meeting", "intro", "follow-up"] = dspy.OutputField()

   extract = dspy.Predict(Extract)
   extract(message="I'm Sarah (sarah@acme.co). Meet Thursday?")
   # -> Prediction(name="Sarah", email="sarah@acme.co", intent="meeting")
   ```
   底层会自动组装格式提示词，并可结合 SGLang 等受限解码引擎强制确保输出严格满足类型签名。

![Slide 155: DSPy Signatures 声明式结构化抽取示例](./lec02/slides_png/slide_155.png)

3. **分类头与“System One 模型”（Slide 158）**：
   当决策空间是有限选项（如情感正负向、或从候选工具列表里选一个）时，也可以在嵌入之上接轻量分类头，或者采用近期推特热议的 **System One Models**（本质是“选项可动态适配的对比学习分类器”）。如 **Slide 158**（引自斯坦福博客 `contrastive-lm.notion.site`）的马里奥游戏案例所示：
   - 先做对比状态—动作预训练（分别训练 `State Encoder` 与 `Action Encoder`）；
   - 推理时将当前画面编码为状态向量 $S_1$，将动态动作候选集（`left`、`jump`、`right run`）编码为 $A_1, A_2, A_3$；
   - 计算点积并做 Softmax（`left 5%`、`jump 80%`、`right run 15%`），实现毫秒级零样本动作分类（`Mario should jump!`）。

![Slide 158: System One 对比状态—动作编码与零样本决策分类架构](./lec02/slides_png/slide_158.png)

4. **工具调用格式**：无论是早期 Toolformer 的内联标记，还是当下实战中极其高效的“让模型直接写 Bash / 代码调用工具”，前提都是模型输出必须严格符合可解析的契约。

### 上下文工程（Context Engineering）与上下文腐烂（Context Rot）`[01:10:15]`

早年 ChatGPT 刚火时，大家痴迷于“Prompt Engineering”（写各种吓唬模型的咒语）；如今构建 Agent，真正决定成败的是更高一层的 **Context Engineering（上下文工程）**——在系统提示词、多轮对话历史、记忆、工具返回结果和附件等海量信息中，**如何精准筛选、组织和裁剪放进窗口的内容**。

为什么不能把所有东西一股脑全塞进上下文？除了 $O(n^2)$ 成本高昂外，更致命的是 **上下文腐烂（Context Rot）**。**Slide 164** 展示了长上下文聚合推理基准 **OOLONG（`arXiv:2511.02817`）**（任务如：给出一堆新闻文章，统计“9 月还是 8 月关于经济的文章更多”）的实测曲线：
- 在 `OOLONG-synth`（左图，8K → 512K）和 `OOLONG-real`（右图，64K → 512K）上，**所有前沿模型的得分都随上下文变长而断崖式下跌**；
- 以表现最亮眼的黄线 **`gemini-2.5-pro`** 为例，在 8K 短上下文时准确率接近 **0.88**，但当上下文拉长到 256K 时，得分一路跌至约 **0.14**（几乎跌破随机基线）；GPT-5、o3、Claude Sonnet 4 等同样呈现明显的衰减曲线。

![Slide 164: OOLONG 基准上各前沿模型随上下文长度增长的性能衰减（Context Rot）](./lec02/slides_png/slide_164.png)

构建上下文没有唯一标准答案，但有五条极其关键的工程实战原则：
1. **避免工具膨胀（Avoid bloat，Slide 166）**：工具绝不是越多越好。引用 Arena.ai 的研究 *Harness Tax* 在 **Terminal-Bench 2** 上的对比——开源极简框架 **Pi** 全身上下只有 **4 个工具（`read`、`write`、`edit`、`bash`）**，对比工具繁多的 Codex 和 Claude Code：
   - 在 `Claude Opus 4.8` 上，Pi 以最低成本（**\$0.76**）拿到并列最高成功率 **72.2%**（Codex \$0.85 / 72.2%，Claude Code \$0.90 / 68.9%）；
   - 在 `Claude Sonnet 4.6` 上，Pi 拿到最高 **65.6%**（Codex 63.3%，Claude Code 62.2%）；
   - 在 `Claude Haiku 4.5` 上，Pi 更是以 **47.8%** 遥遥领先（Claude Code 41.1%，Codex 31.1%）；
   - 仅在 `Claude Fable 5` 上 Claude Code（75.6%，\$1.55）高于 Pi（71.1%，\$1.08）。精简聚焦的上下文往往击败臃肿的工具箱。

![Slide 166: Harness Tax 评测——极简工具集 Pi 与 Codex、Claude Code 的成本与成功率对比](./lec02/slides_png/slide_166.png)

2. **用检索（Retrieval）按需注入**：只把与当前任务最相关的文档或记忆拉进上下文（下节课专门深入 RAG）。
3. **严格按时间顺序尾部追加（保护 KV Cache）**：千万不要在多轮对话中途把一份新文档插到上下文最开头！一旦前置插入，后面所有历史 Token 的位置编码全部顺延错位，导致**整个历史 KV Cache 瞬间全部失效**，推理成本和首字延迟暴增。
4. **实证评测上下文格式**：比如上下文用 Markdown 还是 YAML、放不放工具示例，不要拍脑袋，直接建基准跑实验对比。
5. **慎用上下文压缩（Compaction）**：一旦长会话触发压缩，就面临“留什么、丢什么”的致命抉择。呼应第 1 讲提过的真实事故——用户把整个收件箱塞给 Agent 并叮嘱“删邮件前必须向我确认”，结果上下文太长立刻触发了压缩，模型把“删除前须确认”当成次要指令压缩丢了，随即开始狂删邮件。

### 另一种思路：递归语言模型（Recursive Language Models, RLMs）`[01:16:00]`

为了从根本上避开长上下文腐烂与压缩丢信息，近期出现了一种极具启发性的新范式——**递归语言模型（RLMs, `arXiv:2512.24601`，Slide 172 & 173）**：
- **核心哲学**：**不再把超长 Prompt 直接喂进 LLM 的上下文窗口，而是把 Prompt 存成 Python 代码环境 $\mathcal{E}$ 里的一个外部变量 `prompt`**！
- **执行流程（Slide 172）**：根层 `RLM (depth=0)` 通过写代码来按需探测和切分这个变量（如 `print(prompt[:100])`、`part1, part2 = prompt.split("Chapter 2")`），然后调用内置函数 **`llm_query(...)`** 递归派生子层 `RLM (depth=1)` 分别处理各个分块并只返回精炼答案（如 `The silver flask...`、`Herod's ring...`），最后由根模型汇总输出 `FINAL_ANSWER`。
- **实测效果（Slide 173）**：在超长上下文基准 **OOLONG (`trec_coarse`, 263K Tokens)** 上，小模型套上递归架构 **`RLM(GPT-5-mini)`** 竟拿下了 **51.1%** 的全场最高分，不仅碾压裸跑的 `GPT-5-mini`（**23.2%**），甚至大幅反超了旗舰模型 **`GPT-5`**（**34.2%**）、`ReAct + GPT-5 + BM25`（**30.7%**）以及不带子调用的 `RLM(GPT-5) w/o sub-calls`（**40.9%**）！

![Slide 172: 递归语言模型（RLM）将长 Prompt 放入代码环境并递归调用子查询](./lec02/slides_png/slide_172.png)

![Slide 173: RLM 在 OOLONG 263K 超长上下文基准上的性能反超对比](./lec02/slides_png/slide_173.png)

---

以上便是第 2 讲的全部内容：我们从语言模型的概率本质与采样策略出发，拆解了 Transformer 与线性/混合注意力架构，走完了预训练—中期训练—后训练（SFT/RLHF/RLVR/SWE-smith）全链路，剖析了 Prefill/Decode、KV Cache、投机解码与测试时扩展，最后落脚到结构化 I/O、上下文工程与递归语言模型。下节课（周三）我们将正式进入 **RAG（检索增强生成）**。
