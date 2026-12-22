# 第 3 讲：检索增强生成（Retrieval-Augmented Generation, RAG）

- **课程**：Stanford CS329Z: Engineering AI Agents (Fall 2026)
- **主讲**：Diyi Yang
- **日期**：2026 年 9 月 30 日（Wed Sep 30）
- **课程视频**：[RAG Explained: From BM25 to Agentic RAG](https://youtu.be/psLc-46GqY0)
- **官方讲义**：[lecture03.pdf](https://web.stanford.edu/class/cs329z/slides/lecture03.pdf)

---

## 3.1 课程项目指南与开场介绍

欢迎来到第 3 讲，今天的主题是 **RAG 与 Agent（RAG + Agents）**。在进入正题之前，先简要说明一下课程项目的指导原则（针对大家近期高频提问的几个问题）。

选择课程项目时，首要原则是挑选一个**你自己真正感到兴奋的课题**。你可以围绕以下几个核心问题来构思：
- 你的 Agent 要完成什么任务？
- 背后驱动它的研究问题（research question）是什么？
- 需要哪些数据或 API 来支撑？
- 打算采用哪种 Agent 框架？
- 更重要的是，**你打算如何评估它？**

本课程项目的核心目标是让你能够独立设计、构建并评估一个属于自己的 Agent 系统。研究方向可以聚焦于检索、工具使用、记忆、多 Agent 系统、优化与脚手架（harness）、Agent 数据、评估体系或安全性等。这里要特别强调**评估的严谨性**：期末大家会做 Demo 展示，但如果一个 Demo 只是在展示现场“刚好跑通了一次”，是不可能拿高分的。我们需要看到系统背后的工程与科学严谨性：明确数据来源与成功标准，结合 LLM-as-a-Judge、评分标准（rubrics）、人工评估或可行性检查等多种手段；汇报结果时不能只测单一用户或单条样本，需要覆盖不同任务类型、引入基线（baselines），并重点剖析**你的 Agent 在哪里失败了**。

课程网站列出了一系列示例课题，涵盖：
- 超越任务成功率的成本、延迟与安全评估；
- Agent 对新环境、新工具、新 API 或新 UI 的自适应；
- 面向提示词注入（prompt injection）与对抗攻击的鲁棒性、工具误用原因；
- 从有限数据中学习 Agent 能力、解释 Agent 行为、长尾与长程（long-horizon）边缘案例；
- 人机协作（human-agent teaming）与多 Agent 协作，以及记忆、规划、监督与奖励劫持（reward hacking）等安全问题。

在校园生活应用方面，我们也鼓励大家构建能切实提升 Stanford 校园体验的 Agent，例如自动读取课程大纲并将截止日期写入日历、下学期排课优化器、学术论文发现与总结、校园活动聚合推荐，或面向特定代码库/框架的专用编程 Agent。

最后有几条务实建议：第一，务必提前确认**数据、Agent 框架、算力（compute）与评估方案**四者的可用性，缺一不可；第二，尽早启动、每周推进，切忌期末突击，**先把数据拿到手**；第三，提出清晰且有创意的研究问题，并时刻以一条原则自检——**“结果应当能教会我们一些东西（Results should teach us something）”**，做好结果可视化，多来 Office Hours 与助教和老师交流。

---

## 3.2 为什么需要 RAG？用证据锚定回答

今天的内容分为五个部分：RAG 的动机、RAG 流水线（pipeline）、索引构建（chunking 与上下文检索等）、检索方法（从 BM25 到 ColBERT），以及 Agentic RAG 与典型失败模式。本讲内容与 Homework 1 直接相关。学习目标是：在课后你能清楚这套流水线是如何搭建的、会在哪里失效、该索引什么、怎么索引以及怎么搜索。

先看一个大家很熟悉的例子。如果你直接问一个大语言模型：“这周哪场 Office Hours 人最少？”
- **仅靠 LLM（LLMs Alone）** 会回答：“试试周三下午场——周中的 Office Hours 通常比较清静。”这段话看起来流畅自然，但完全是基于先验知识的猜测，背后没有任何依据。
- **结合检索（LLM + Retrieval）**：如果我们把历史排队记录（queue log）提供给同一个模型，模型读到“周二下午 4 点有 14 人排队，周四上午 9 点只有 3 人”，就会明确建议你去周四上午场，并附上具体人数。

两者的差别不在于语言流畅度，而在于**证据（evidence）**。第二个回答附带了真实数据，让人类可以核实答案的真伪。

这正是 RAG 背后的核心设计原则：**我们不指望模型把所有知识都死记硬背进参数里，而是希望它在需要的那一刻，即时（just in time）找到相关信息**。检索机制带来了两大关键优势：
1. **动态更新（Dynamic）**：当现实世界的事实发生变化时，你只需要更新索引（index），而不需要重新训练模型权重；
2. **可解释与可验证（Interpretable）**：模型可以指明信息来自哪份文档并给出引用（citations），人类可以随时溯源核查。

---

## 3.3 从 Retriever-Reader 问答到经典 RAG 流水线

在现代 RAG 出现之前，开放域问答（Open-Domain QA，如 Facebook Research 的 DrQA）就已经采用过非常相似的两阶段架构——**检索器-阅读器框架（Retriever-Reader Framework）**。

当一个问题 $Q$ 进入系统时，背后是一个规模庞大的文档集合 $\mathcal{D} = \{D_1, D_2, \dots, D_N\}$（例如数十万乃至数百万篇维基百科文章）。系统通过明确的分工完成任务：
1. **文档检索器（Document Retriever）**：从海量文档中粗筛出排名前 $K$ 的相关段落（$K$ 通常很小，如 10、50 或 100）。早期系统多采用固定规则的 TF-IDF 模块实现。
2. **文档阅读器（Document Reader）**：只对这 $K$ 篇候选段落进行细粒度阅读并抽取最终答案 $A$。早期大量神经网络研究都集中在阅读器上，例如在 SQuAD（Stanford Question Answering Dataset）上训练的神经阅读理解模型；而在今天，也可以直接用零样本 LLM 来充当阅读器。

这种分工的精髓在于：检索器负责把百万级语料缩小到寥寥数篇，阅读器则把算力集中在少数候选上做精细处理，二者缺一不可。

### 3.3.1 经典 RAG 架构（Lewis et al., 2021）

接下来进入本讲主角——**检索增强生成（Retrieval-Augmented Generation, RAG）**。先结合讲义中的经典架构图，从左到右走一遍数据流：

![Slide 14: Retrieval Augmented Generation (RAG) 端到端架构](./lec03/slides_png/slide_14.png)

如图所示，左侧输入查询 $x$（可适用于问答如 `Define "middle ear"`、事实验证如 `Barack Obama was born in Hawaii.`，甚至 Jeopardy 反向问题生成如 `The Divine Comedy`）：
1. 查询 $x$ 先送入**查询编码器（Query Encoder）**得到向量 $q(x)$；
2. 在**非参数化检索器（Retriever $p_\eta$）**中，将 $q(x)$ 与**文档索引（Document Index）**里的文档向量 $d(z)$ 做**最大内积搜索（Maximum Inner Product Search, MIPS）**，取回 top-$K$ 篇文档 $z_1, z_2, \dots, z_K$；
3. 将原查询 $x$ 与检索到的文档 $z$ 一同送入**参数化生成器（Generator $p_\theta$）**，对文档隐变量做边缘化（marginalize）后生成最终输出 $y$。

一个非常重要的细节是：Lewis et al. (2021) 提出的原始 RAG 是一个**端到端联合训练**流程——梯度会从生成器 $p_\theta$ 反向传播回查询编码器 $q$（图顶部的虚线箭头）；而文档索引因为规模过于庞大，在训练过程中保持**冻结（frozen）**，不会频繁重新编码。

从概率公式上看，RAG 将生成目标 $p(y \mid x)$ 分解为检索分布 $p(z \mid x)$ 与条件生成分布 $p(y \mid x, z)$ 的加权和：

$$p(y \mid x) \approx \sum_{z \in \text{top-}K} p(z \mid x)\, p(y \mid x, z)$$

这里有两种解码变体：
- **RAG-Sequence**：先选定同一篇检索段落 $z$，用它生成整条完整答案，再对不同段落生成的序列概率加权求和；
- **RAG-Token**：在生成答案的**每一个 token** 位置，都重新依据检索权重对不同段落的下一个 token 概率进行加权组合（即生成一句话的不同词时可以参考不同段落）。

在训练目标上，系统联合优化检索器与生成器，最小化负边缘对数似然（negative marginal log-likelihood）：

$$\mathcal{L} = \sum_j -\log p(y_j \mid x_j)$$

在具体组件选择上：
- **检索器（DPR）**：采用双 BERT 编码器分别编码文档和查询，即 $\mathbf{d}(z) = \text{BERT}_d(z)$、$\mathbf{q}(x) = \text{BERT}_q(x)$，检索概率正比于内积的指数：$p(z \mid x) \propto \exp(\mathbf{d}(z)^\top \mathbf{q}(x))$。文档向量 $\mathbf{d}(z)$ 可以完全离线预计算并存入索引，在线查询时只需编码问题 $x$ 并执行 MIPS 搜索即可。
- **生成器（BART）**：原始论文使用 BART（编码器-解码器架构），但原则上任何 seq2seq 模型都适用。输入方式极其简洁：直接将查询 $x$ 与检索段落 $z$ 拼接送入编码器，由解码器逐 token 生成答案。正是因为检索结果只是以**纯文本上下文**的形式拼进输入、不需要修改模型底层结构，RAG 才能无缝迁移到现代大语言模型中——今天我们只需通过提示词拼接即可完成同样的事。

### 3.3.2 原始 RAG 的实验表现

下图展示了原始 RAG 论文在四个经典开放域问答基准——Natural Questions (NQ)、TriviaQA (TQA)、WebQuestions (WQ) 和 CuratedTrec (CT)——上的精确匹配（Exact Match）得分，以及在 Jeopardy 问题生成任务上的人工评估结果：

![Slide 20: RAG 在开放域问答与人工事实性评估上的表现](./lec03/slides_png/slide_20.png)

从图中对比可见，RAG-Seq. 与 RAG-Token 全面超越了纯参数化闭卷模型（T5-11B / T5-11B+SSM）及早期开卷模型（REALM、DPR），在 NQ（44.5）、TQA（68.0）、WQ（45.5）和 CT（52.2）上均刷新了当时纪录。

在人工评测（Jeopardy 问题生成）中，评审员对比了纯参数化模型 BART 与 RAG 的输出：
- **事实性（Factuality）**：RAG 胜出 **42.7%**，BART 仅胜出 **7.1%**（两者皆佳 11.7%、两者皆差 17.7%、无多数意见 20.8%）；
- **具体性（Specificity）**：RAG 胜出 **37.4%**，BART 为 **16.8%**（两者皆佳 11.8%、两者皆差 6.9%、无多数意见 20.1%）。

尽管今天的模型在这些基准上的绝对分数已大幅提升，但这些数据清晰揭示了 RAG 的核心贡献：凭借检索到的外部证据，它能显著提升回答的事实依据与具体程度。

### 3.3.3 RAG 范式的演进：Naive → Advanced → Modular

过去几年间，RAG 已从最初的简单流水线演进出多种形态（Gao et al., 2024）：

![Slide 21: RAG 的三大演进范式（Naive、Advanced、Modular）](./lec03/slides_png/slide_21.png)

1. **Naive RAG（朴素 RAG）**：最左侧的线性流程——文档切分索引，用户提问直接检索，把结果塞进 Prompt 交给冻结的 LLM 生成输出。
2. **Advanced RAG（进阶 RAG）**：在检索前后引入专项优化：
   - **检索前（Pre-Retrieval）**：查询路由（Query Routing）、查询改写（Query Rewriting）、查询扩展（Query Expansion），把模糊的用户问题转化为更适合检索的表述；
   - **检索后（Post-Retrieval）**：多路结果重排（Rerank）、摘要压缩（Summary）与结果融合（Fusion）。
3. **Modular RAG（模块化 RAG）**：进一步将整个系统解耦为可自由编排的独立模块（Search、Routing、Rewrite、Retrieve、Rerank、Read、Predict、Demonstrate、Memory、Fusion），可以灵活组合成不同工作模式，例如经典的 `Retrieve → Read`、DSP 的 `Demonstrate → Search → Predict`，以及 ITER-RETGEN 的**迭代检索-阅读循环（Retrieve → Read → Retrieve → Read）**。

---

## 3.4 课堂问答：延迟成本与前沿模型是否还需要 RAG？

**Q1：刚才展示 RAG 效果优于基线时，我们是否也考虑了它的速度、内存和计算成本？**
- **A**：非常好的问题。后面讲不同检索器与编码器时我们会详细对比延迟和算力开销。这也是为什么我们在讲义里强调**文档索引要离线预计算**——有些双编码器可以提前把所有文档算好，但像交叉编码器（Cross-Encoder）必须把查询和文档拼进同一个注意力矩阵里现场计算，无法预计算，这在工程选型中是决定性考量。

**Q2：如果我们用的是 GPT 等前沿 API 模型，RAG 是已经内置在里面了，还是需要在 Agent 里额外构建？**
- **A**：RAG 作为一项设计原则，即使面对最前沿的大模型依然不可或缺。举个例子：假设你在一家金融服务公司工作，公司内部的专有数据库根本不在公网上，前沿模型再强也不可能知道里面的数据。此时你必须把本地/私有数据库通过 RAG 接入模型。至于公开互联网信息，自 GPT-4 以来很多模型确实内置了联网搜索，比如问“今天 Palo Alto 天气如何”可以直接查到，但这并不能替代私有知识库上的 RAG。

**Q3：现在 RAG 背后的检索器还在用 BERT 作为默认编码器吗，还是有更好的选择？**
- **A**：我刚才用 BERT 是出于历史脉络的举例，如今这个领域变化极大，BERT 已经属于偏早期的方法了。接下来几页我们会马上进入现代嵌入与检索方案。

---

## 3.5 索引构建（Indexing）：嵌入、分块与结构化表示

现在我们下沉一层，来看 RAG 的核心基建——**索引（Indexing）**。核心问题是：检索的基本单元应该如何切分、如何做向量表示，才能保证每个分块（chunk）携带足够的上下文信息被准确找到？

### 3.5.1 嵌入表示的多样性

不同类型的检索任务对应不同粒度的嵌入（Embeddings）：

| 嵌入类型 | 代表模型/方法 | 单个向量覆盖的单元 |
| :--- | :--- | :--- |
| 静态词向量（Static word） | word2vec, GloVe | 单个词型（word type） |
| 上下文词向量（Contextual） | BERT, RoBERTa | 语境中的单个 token（如区分金融“bank”与河岸“bank”） |
| 段落向量（Passage） | Sentence-BERT, DPR, E5 | 一个文本分块（chunk） |
| 多模态（Multimodal） | CLIP | 共享向量空间中的文本或图像 |
| 图嵌入（Graph） | node2vec, GNN 编码器 | 图中的节点或关系 |

无论采用哪种表示，检索系统都需要两个要素：**每个分块的定长向量**，以及一个**相似度度量**（实践中通常使用余弦相似度或内积，简单且效果极佳）。这也说明 RAG 的设计原则具有极强的通用性，不仅限于纯文本。

### 3.5.2 分块策略（Chunking）

分块是检索的基本单元。面对一篇极长的文档，常见切分策略包括：
1. **固定长度分块（Fixed-size chunking）**：按 token 数切分（例如 100–500 tokens）。切得太小，向量缺乏上下文；切得太大，向量会平均掉多个不相关的主题，语义变得模糊，因此需要在中间找到恰当的平衡点。
2. **滑动窗口重叠（Overlap）**：通常让相邻分块保留 **10%–20%** 的 token 重叠，防止关键句子或上下文在分块边界被拦腰截断。
3. **语义/结构分块（Semantic / Structure-based）**：按自然句、自然段或文档标题层级（headings）切分。
4. **上下文增强分块（Context-enriched chunking）**：为每个分块附加元数据或文档级摘要。
5. **AI 驱动的动态分块（AI-driven dynamic chunking）**：让 LLM 自动识别文本中的自然语义断点。

以课程大纲中的一段话为例（注：幻灯片上仅为示例文本，实际截止日期以课程官网为准）——*“Grading. The project milestone is due Week 6, Thursday 11:59pm. Late days may not be applied to the milestone. The final report is due Week 10.”*
- **固定长度（50 tokens）** 会生硬地从句子中间截断；
- **固定长度 + 重叠** 会把截止时间“due Week 6, Thursday 11:59pm”在前后两个块里各保留一份；
- **按标题结构切分** 则直接把整个 `Grading` 区块完整保留为一个语义单元。

可见，底层切分方式直接决定了检索单元的语义完整性。

---

## 3.6 上下文检索（Contextual Retrieval）与延迟分块（Late Chunking）

### 3.6.1 上下文检索（Contextual Retrieval, Anthropic）

如今业界广泛采用的一项实战技术是 Anthropic 提出的**上下文检索（Contextual Retrieval）**。

看一个典型痛点：用户查询“ACME Corp 在 2023 年 Q2 的营收增长是多少？”。语料库里恰好有这样一段切好的分块：
> “The company's revenue grew by 3% over the previous quarter.”（该公司营收环比增长了 3%。）

问题在于，这段孤立的分块里既没写**哪家公司**，也没写**哪个季度和年份**！无论是向量检索还是关键词检索，都很难把它和查询精确匹配上。

Anthropic 的解法直观而有效：在离线索引阶段，把**整篇文档**和**当前分块**一起喂给一个 LLM，让它生成 50–100 tokens 的简短定位上下文，并**拼接在原分块前面**（Contextualized Chunk）：
> **“From ACME Corp's Q2 2023 SEC filing; Q1 2023 revenue was \$314M.”** + “The company's revenue grew by 3% over the previous quarter.”

其提示词模板也非常朴素：
```text
{{WHOLE_DOCUMENT}}
Here is the chunk we want to situate within the whole document:
{{CHUNK_CONTENT}}
Please give a short succinct context to situate this chunk within the overall
document for the purposes of improving search retrieval of the chunk.
Answer only with the succinct context and nothing else.
```

接着，对增强后的分块**同时建立两套索引**：一套通过嵌入模型生成**稠密向量索引（Contextual Embedding）**，另一套送入 **BM25 建立稀疏关键词索引（Contextual BM25）**。为什么要同时做两套？因为嵌入擅长捕捉语义，而 BM25 极其擅长精确数字、专有名词和代码标识，两者结合能取长补短。当然，代价是离线索引时需要对每个分块调用一次 LLM，会带来额外的构建成本。

从 Anthropic 的实验数据来看，效果非常显著（指标为 Top-20 平均检索失败率 `Failed Retrievals @20`，越低越好）：

![Slide 29: Contextual Embeddings 显著降低 Top-20 检索失败率](./lec03/slides_png/slide_29.png)

- 纯标准 Embedding：**5.7%**
- 标准 Embedding + BM25：**5.0%**
- 上下文 Embedding（Contextual Embedding）：降至 **3.7%**
- 上下文 Embedding + 上下文 BM25（混合检索）：进一步降至 **2.9%**（相比基线失败率几乎腰斩）。

### 3.6.2 延迟分块（Late Chunking）

另一种解决分块丢失全局语境的思路是**延迟分块（Late Chunking）**。
- **朴素分块（Naive Chunking）**：先切块，再把每个块分别送入嵌入模型——每个块的向量完全看不到文档其他部分。
- **延迟分块（Late Chunking）**：把切块动作**往后推**——先把整篇长文档完整输入一个支持长上下文的嵌入模型，在 Transformer 编码阶段让所有 token 充分做全局注意力交互，获得富含文档级语境的 token 向量；**最后**再按分块边界对内部的 token 向量做均值池化（mean-pooling），得到各个分块的向量。

![Slide 31: 不同分块大小下 Late Chunking 与 Naive Chunking 的检索对比](./lec03/slides_png/slide_31.png)

从评测表格与柱状图可以看出：
- 在 SciFact、NFCorpus、FiQA、TRECCOVID 四个基准上（跨 Jina v2-small、Jina v3、Nomic 三个模型），无论采用固定 256 tokens 切分（平均分 **54.0 vs. 52.2**）还是按 5 句切分（平均分 **54.3 vs. 52.4**），Late Chunking 均稳定超越 Naive Chunking；
- 更具工程启发的是下方的柱状图（WikiMultiHopQA、SummScreenFD、QMSum，横轴为 Chunk Size 8 到 512，纵轴为 nDCG@10）：**分块尺寸越小（如 8、16、32 tokens），Late Chunking 带来的增益越大**。原因很直观——分块本身已经很大（如 512 tokens）时自带上下文就够丰富；而分块很小时，借由全局编码注入的文档级语义价值最大。

---

## 3.7 层次化与图结构索引：RAPTOR 与 GraphRAG

前面讨论的都是把文档看作线性序列来切分。但我们学过数据结构与算法——如果把索引组织成**树（Tree）**或**图（Graph）**，就能解决跨段落、跨文档的高层综合问题。

### 3.7.1 层次树索引：RAPTOR

Stanford 提出的 **RAPTOR** 针对的是“答案分散在整篇文档多处、单个分块无法回答”的问题。它采用**自底向上（bottom-up）**的方式构建摘要树：
1. 先对底层叶子分块做嵌入；
2. 对语义相近的分块进行聚类（clustering），并用 LLM 为每个簇生成摘要；
3. 再对这些摘要做嵌入、继续聚类、继续摘要，循环往复直到形成树根；
4. 查询时，**同时跨所有层级检索**：细节类问题会命中底层叶子节点，而主题/宏观类问题则会命中高层的摘要节点。

![Slide 33: RAPTOR 在《灰姑娘》故事上的跨层级检索示例](./lec03/slides_png/slide_33.png)

以《灰姑娘（Cinderella）》为例，针对两个问题——Q1“故事的核心主题是什么？”和 Q2“她是如何获得幸福结局的？”：
- 传统 **DPR**（图中底部箭头）只能命中最底层的零散叶子片段（如节点 2、3、4、5、7、8、9、11）；
- **RAPTOR**（图中彩色边框高亮）则直接检索到了中高层摘要节点（如 Q1 选中 18、25 以及叶子 11、15；Q2 选中 16、17、19、25），其上下文既涵盖了 DPR 找到的细节，又整合了跨情节的宏观脉络。

### 3.7.2 知识图谱索引：GraphRAG（Edge et al., 2024）

当问题不仅跨越单个段落，甚至跨越**整个文档集合**（例如“公众对某个议题的整体看法有哪些核心分歧？”）时，没有任何一个局部块能给出答案。微软提出的 **GraphRAG** 将索引推进到了图结构层面：

![Slide 34: GraphRAG 索引与查询阶段流水线及社区检测示意图](./lec03/slides_png/slide_34.png)

- **索引阶段（Indexing Time）**：源文档切分后，用 LLM 抽取其中的**实体与关系（Entities & Relationships）**构建知识图谱，再运行**社区检测（Community Detection）**算法将图划分为若干主题社区，为每个社区生成结构化摘要（Community Summaries）。
- **查询阶段（Query Time）**：不再逐块搜索，而是让各个社区摘要分别针对问题生成**局部社区回答（Community Answers）**，最后再做一轮面向查询的摘要归并，合成最终的**全局回答（Global Answer）**。

更广泛地说，图结构 RAG（如 Han et al., 2025 综述的各类变体）不仅限于文本，还能推广到分子结构、生物网络、社交网络、引文网络和知识图谱等丰富模态。

---

## 3.8 课堂问答：复杂索引的代价、社区选择与级联误差

**Q1：采用树或图这类更复杂的索引结构后，因为不再和每个原始分块逐一比对，回答非常具体细节的问题会不会反而变难？**
- **A**：这类越来越复杂的索引结构，初衷确实是为了解决**更高层次的跨段落/跨文档综合问题**，而非简单的字面精确匹配。但同时也要意识到，越复杂的索引构建与查询成本越高。因此在现实的商业大规模问答系统中，大多数场景依然优先采用前面介绍的轻量级分块与检索方案——速度快，且足以覆盖绝大多数日常查询。

**Q2：GraphRAG 在查询阶段是如何决定用哪些社区来回答问题的？**
- **A**：这是一个具体的工程设计选择。通常会定义一个**相关性打分机制**（例如问“这周末该看哪场体育比赛”，就优先召回与体育、赛事相关的社区簇），然后聚合多个高相关社区的局部答案，而不是只依赖单一社区。

**Q3：在 Contextual Retrieval 中需要用 LLM 给每个分块生成前置上下文，这里对 LLM 本身的能力敏感吗？如果用很便宜的小模型，质量会大幅下降吗？**
- **A**：模型需要具备基本的阅读理解能力，但**完全不需要用最顶级的旗舰模型**。实际工程中通常做帕累托权衡（Pareto analysis）——在检索准确率、模型调用成本和速度之间找平衡，一般选用能力不错、性价比高的小型模型即可，而不是昂贵的顶级商业 API 模型。

**Q4：在经过切分、摘要、检索、生成这一长串流水线后，早期步骤的错误会不会不断放大（compounding errors）？有没有回溯原文的机制？**
- **A**：非常深刻的问题！**级联误差（compounding errors）**正是经典 RAG 流水线的核心痛点之一——如果第一步检索就找错了文档，后面生成器再强也无力回天。这也是为什么我们要在后半节课引入 **Agentic RAG**，通过自我反思（self-reflection）、评判器（critique）和重试机制来缓解这一问题，但在工程实践中它依然需要高度警惕。

---

## 3.9 向量检索：近似最近邻（ANN）与 HNSW

完成分块和嵌入后，在线查询面临的核心算法问题是：给定一个查询向量，如何从 $N$ 个分块向量中快速找出 Top-$k$？

- **精确暴力搜索（Exact search）**：逐一计算查询向量与库里每个向量的相似度，单次查询复杂度为 $O(N \cdot d)$。当 $N$ 达到百万甚至十亿级时，计算开销完全不可接受。
- **近似最近邻搜索（Approximate Nearest Neighbor, ANN）**：核心权衡是**牺牲极少量的召回率（recall），换取数量级的速度提升**。三大经典技术路线包括：
  1. **倒排文件索引（IVF, Inverted File Index）**：先对向量库做聚类，查询时只探测距离最近的几个聚类中心（centroids）内部；
  2. **乘积量化（PQ, Product Quantization）**：把高维浮点向量压缩为极短的量化编码，大幅降低维度 $d$ 和内存占用；
  3. **HNSW（Hierarchical Navigable Small World，分层可导航小世界图）**：目前工业界最主流的图索引算法。

![Slide 37: HNSW 分层图结构与自顶向下贪心搜索示意图](./lec03/slides_png/slide_37.png)

**HNSW 的核心思想**：
- **分层结构**：所有向量都存放在最底层的 `Layer=0`；越往高层（`Layer=1`, `Layer=2`…），保留的采样节点越稀疏，边跨越的“特征半径（characteristic radius）”越大，相当于高速公路网。
- **自顶向下贪心搜索**：查询从最顶层入口出发，在当前层沿着邻居向查询向量做贪心跳跃（greedy hop）；一旦在当前层到达局部最优、无法更近，就垂直下沉到下一层继续细粒度搜索，直到 `Layer=0` 找到最终近邻。整个过程只需约 $O(\log N)$ 跳即可获得极高的召回率。
- **建图方式**：逐个插入向量，随机抽样决定它的最高层级（绝大多数停留在第 0 层，极少数到达顶层），并在每一层连接其最近邻，同时采用启发式策略连接跨簇节点，避免搜索陷入局部死胡同。

---

## 3.10 检索方法：BM25、稠密检索（DPR）与混合检索

接下来系统对比几类核心检索器：词汇重叠型（BM25）、稠密向量型（DPR）、混合检索以及交互式重排（Cross-Encoder 与 ColBERT）。

### 3.10.1 经典不衰的基线：BM25

BM25 诞生于 1990 年代，但**时至今日仍是几乎所有检索论文必须汇报的强力基线**。它本质上是经过精心设计的 TF-IDF 变体，无需任何训练、无需向量索引，却在精确词项匹配上极难被击败：

$$\text{score}(D, Q) = \sum_{i=1}^{n} \text{IDF}(q_i) \cdot \frac{f(q_i, D) \cdot (k_1 + 1)}{f(q_i, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$

$$\text{IDF}(q_i) = \ln \left(\frac{N - n(q_i) + 0.5}{n(q_i) + 0.5}\right)$$

其中 $f(q_i, D)$ 是查询词 $q_i$ 在文档 $D$ 中的出现频次，$|D|/\text{avgdl}$ 是文档长度相对平均长度的归一化因子，$N$ 为总文档数，$n(q_i)$ 为包含 $q_i$ 的文档数。

为了建立直觉而非死记公式，来看下面两张曲线图：

![Slide 42: BM25 的 IDF 曲线与词频饱和效应](./lec03/slides_png/slide_42.png)

- **左图（IDF 对比，$N=10,000$）**：横轴是词项在文档库中出现的比例（Document Frequency）。在 BM25 的 IDF 曲线下，当一个词在超过 **50%** 的文档中都出现时，它的 IDF 会变成**负值**（阴影区域）——也就是说，过于泛滥的常见词会被惩罚，系统更青睐能区分查询特征的稀有词。
- **右图（词频饱和效应，Term Frequency Saturation）**：无论参数 $k_1$ 取多少，词项首次出现（TF=1）的得分都从 1 起步；随着重复次数增加，曲线逐渐趋于平缓（饱和），防止某篇文档靠疯狂堆砌同一个关键词霸榜。$k_1$ 越小（如 $k_1=0.5$，蓝线），曲线越快压平，近乎退化为“出现/未出现”的二值判断；$k_1$ 越大（如 $k_1=5.0$，红线），对词频重复的奖励越多。

一句话总结直觉：**IDF 决定哪些词重要，词频饱和机制防止单个词主导全局打分**。

### 3.10.2 稠密段落检索：DPR（Karpukhin et al., 2020）

DPR 使用两个独立的编码器（如两个独立的 BERT）分别编码段落和问题：
- **离线阶段**：将语料库中所有段落送入段落编码器，生成向量存入向量索引（这是耗时大头，但只需离线做一次）；
- **在线阶段**：用户提问送入查询编码器，与索引做点积取出 Top-$K$。

**如何训练 DPR？** 核心是**对比学习损失（Contrastive Loss）**——对正样本段落 $p^+$ 与一组负样本段落 $p^-$ 的内积相似度做负对数 Softmax，拉近问题与正确段落的距离，推远错误段落，梯度同时回传更新两个编码器。

这里最关键的设计是**负样本从哪来**？除了同批次内其他问题的正样本（**in-batch negatives**）外，DPR 还引入了 **BM25 难负样本（BM25 hard negatives）**——即字面上高度匹配问题关键词、但实际上**不包含正确答案**的段落。正是这些难负样本，迫使神经编码器超越浅层的字面重叠，学会真正的语义匹配。

### 3.10.3 检索系统的核心评估指标

在看实验表格前，先统一梳理 RAG 中最常见的五个检索评估指标（设查询集为 $Q$，查询 $q$ 的相关文档集合为 $R_q$，模型返回的前 $k$ 篇为 $\text{Top}_k(q)$）：

1. **Hit@k**（命中率，不关心在 top-$k$ 里的具体排位）：
   $$\text{Hit}@k = \frac{1}{|Q|} \sum_{q \in Q} \mathbb{1}\big(R_q \cap \text{Top}_k(q) \neq \varnothing\big)$$
2. **Failed@k**（检索失败率，即前述 Contextual Retrieval 报告的指标）：
   $$\text{Failed}@k = 1 - \text{Hit}@k$$
3. **nDCG@k**（归一化折损累计增益，综合考量相关性分级与排序位置，排越靠前权重越大）：
   $$\text{DCG}_q@k = \sum_{i=1}^{k} \frac{\text{rel}_{q,i}}{\log_2(i+1)}, \qquad \text{nDCG}@k = \frac{1}{|Q|} \sum_{q \in Q} \frac{\text{DCG}_q@k}{\text{IDCG}_q@k}$$
4. **MRR@k**（平均倒数排名，取首个相关文档排名的倒数，若不在 top-$k$ 则记为 0）：
   $$\text{MRR}@k = \frac{1}{|Q|} \sum_{q \in Q} \frac{1}{\text{rank}_q}$$
5. **Recall@k**（召回率，前 $k$ 篇找回了全部相关文档的比例）：
   $$\text{Recall}@k = \frac{1}{|Q|} \sum_{q \in Q} \frac{|R_q \cap \text{Top}_k(q)|}{|R_q|}$$

### 3.10.4 DPR 与 BM25 的实验对比

![Slide 47: DPR 在 5 个问答基准上与 BM25 的 Top-20 / Top-100 检索准确率对比](./lec03/slides_png/slide_47.png)

如图所示（`Single` 表示单数据集训练，`Multi` 表示多数据集联合训练），DPR 在 5 个数据集中的 4 个（NQ、TriviaQA、WQ、TREC）大幅击败 BM25（如 NQ Top-20 从 59.1 跃升至 79.4）；唯一落后的 SQuAD 恰恰是因为其问题高度依赖字面词汇重叠，此时把 `BM25 + DPR` 组合起来（Single 达 71.5 / 81.3）就能反超纯 BM25。

![Slide 48: 仅需 1,000 条标注问答对，DPR 即可超越 BM25 并击败 REALM/ORQA](./lec03/slides_png/slide_48.png)

另一项非常惊人的发现（如左图曲线所示）：**无需任何额外的预训练，只需要 1,000 条标注问答对微调 DPR（橙线），其 Top-$k$ 准确率就能全面超越 BM25（蓝线）**；增加到 10k–59k 条样本后提升更显著。同时右表显示，DPR 在端到端问答上也击败了需要昂贵预训练的 ORQA（NQ 33.3）和 REALM（NQ 40.4 vs. DPR 41.5）。

### 3.10.5 混合检索与倒数排名融合（Hybrid Search & RRF）

既然 BM25 和稠密检索的失败模式恰好互补——**BM25 漏掉同义改写（paraphrase），稠密检索漏掉罕见字面串（错误码、产品 ID、专有代号）**——工业界最标准的做法就是**混合检索（Hybrid Search）**：同时运行两套检索器，然后融合两份排序列表。

由于不同检索器的原始分数尺度完全不同（BM25 的无界得分无法直接与余弦相似度相加），最常用的融合算法是**倒数排名融合（Reciprocal Rank Fusion, RRF）**——直接融合排名位置而非原始分数：

$$\text{RRF}(d) = \sum_{r \in R} \frac{1}{k + \text{rank}_r(d)} \qquad (\text{通常取 } k = 60)$$

RRF 不需要针对特定语料调参，且可以无缝融合任意数量的检索器。

---

## 3.11 编码器架构演进：Bi-Encoder、Cross-Encoder 与 ColBERT

检索器内部编码架构的设计，本质上是在**语义交互深度**与**在线推理延迟（能否离线预计算）**之间做权衡。下图对比了四种经典交互范式：

![Slide 51: 四种查询-文档交互架构对比及 ColBERT 延迟交互公式](./lec03/slides_png/slide_51.png)

1. **(a) 双编码器 / 表征式相似度（Bi-Encoder，如 DPR、DSSM）**：查询和文档各自独立编码为一个单一向量，最后只做一次点积。**优点**：文档向量可完全离线预计算，在线极快；**缺点**：把整篇文档压缩成单个向量丢失了细粒度词元信息，且编码过程完全看不到查询。
2. **(b) 查询-文档交互矩阵（如 DRMM、KNRM）**：构建所有查询词与文档词的交互矩阵并用 CNN/MLP 提取特征。
3. **(c) 全交互交叉编码器（Cross-Encoder，如 BERT）**：直接把查询和文档拼接成一个序列送入 Transformer，做全量交叉注意力（all-to-all attention）。**优点**：精度极高，能捕捉精细的语序与跨句依赖；**缺点**：完全无法离线预计算文档，每次查询都要把文档和问题拼在一起重新过一遍大模型，计算量极大，只能用于对粗排后的少量候选（shortlist）做**重排（reranking）**。
4. **(d) 延迟交互（Late Interaction，即 ColBERT，Khattab & Zaharia, 2020）**：巧妙地取了两者折中——**保留每个 token 各自的向量**，依然**独立编码**查询和文档（因此文档侧的所有 token 向量仍可完全离线预计算！），只在最终打分阶段通过 **MaxSim** 算子做轻量级词元级交互：

$$S_{q, d} = \sum_{i \in q} \max_{j \in d}\; \mathbf{q}_i \cdot \mathbf{d}_j$$

直观理解：对查询中的每一个 token $i$，去文档里找到与它内积最大的那个最佳匹配 token $j$，然后把所有查询 token 的最佳匹配分累加起来。

![Slide 53: ColBERT 与 BM25、BERT Cross-Encoder 在 MS MARCO 上的精度与延迟对比](./lec03/slides_png/slide_53.png)

从 MS MARCO 基准对比表可以看到 ColBERT 的惊人性价比：
- **端到端检索**：`ColBERT_L2 (end-to-end)` 的 MRR@10（Dev）达到 **36.0**，Recall@1000 达 **96.8%**，远超 BM25 (Anserini) 的 **18.7 / 85.7%**，端到端延迟为 **458 ms**。
- **重排对比**：在同样基于 `BERT_base` 重排 1,000 篇候选文档时，全交互 Cross-Encoder（`BERT_base`）耗时 **10,700 ms**、计算量达 **97T FLOPs（13,900×）**，MRR@10 为 **34.7–36.0**；而 `ColBERT (over BERT_base)` 取得了几乎持平的 **34.9** MRR@10，重排延迟却骤降至 **61 ms**，计算量仅 **7B FLOPs（1×）**——**快了上百倍、省了上万倍算力**！

### 3.11.1 检索器选型速查表（Fast vs. Slow Retrievers）

| 检索器 | 离线预计算内容 | 在线查询延迟 | 擅长场景 | 脆弱场景 / 代价 |
| :--- | :--- | :--- | :--- | :--- |
| **BM25 (稀疏)** | 倒排索引（Inverted index） | ~62 ms（快） | 精确词项：ID、人名、错误码 | 同义改写、近义词 |
| **DPR (双编码器)** | 每篇段落 1 个向量 | 数十 ms（快） | 语料库规模的语义匹配 | 罕见字面串；需要标注对训练 |
| **ColBERT (延迟交互)** | 每个 token 1 个向量 | 458 ms 端到端（中） | 大规模下的词元级精细证据匹配 | 索引存储体积大（按 token 而非文档计） |
| **Cross-Encoder (BERT-base)** | 无（无法预计算） | 10,700 ms / 1k 段落（慢） | 小规模候选集上的高精度重排 | 无法扫描大规模语料库 |

*(注：延迟数据引自 Khattab & Zaharia (2020) MS MARCO 与 Karpukhin et al. (2020)，硬件环境略有不同。)*

---

## 3.12 Agentic RAG：把检索放进 Agent 决策循环

到此为止我们讨论的所有 RAG 技术，本质上都是“被动流水线”——系统本身没有自主性，无法决定**要不要检索、该搜什么、以及何时停止**。

进入 **Agentic RAG** 时代，检索变成了 Agent 可以主动调用的**动作（action）**。Agent 在循环中自主做出三个核心决策：
1. **检索还是直接回答？**（当前问题是否真的需要外部证据？）
2. **发出什么查询？**（如何拆解或改写搜索词？）
3. **结果够好了吗？**（是立即生成答案，还是继续多轮检索？）

本讲重点介绍了三种代表性的 Agentic RAG 范式：

### 3.12.1 Self-RAG（Asai et al., 2024）：端到端学会检索、反思与生成

Self-RAG 通过在训练数据中引入特殊的**反思标记（reflection tokens）**，让单个生成器模型自主学会“按需检索、并行生成、自我评判”：

![Slide 57: Self-RAG 按需检索与自我评判三步流程](./lec03/slides_png/slide_57.png)

以提问“美国各州的名字是怎么来的（How did US states get their names?）”为例：
- **Step 1（按需检索）**：模型先开始作答“US states got their names from a variety of sources.”，随后认为需要事实依据，主动输出一个 `[Retrieve]` 特殊 token 触发检索，取回段落 ①②③；
- **Step 2（并行生成候选片段）**：模型分别基于 `Prompt + ①/②/③` 并行生成三段续写，并为每段打上反思标签——例如段落 ① 标记为 `[Relevant]` + `[Supported]`（“50 个州中有 11 个以人名命名”），段落 ② 标记为 `[Irrelevant]`（“德州以印第安部落命名”），段落 ③ 标记为 `[Relevant]` + `[Partially]`；
- **Step 3（评判择优并迭代）**：模型根据反思标签对候选片段排序（① > ③ > ②），保留最优片段 ①，再根据需要继续触发下一轮 `[Retrieve]` 直到回答完整。

Self-RAG 将检索与评判决策直接内化进了生成器权重中，代价是需要构建带评判标签的专门训练流水线。

### 3.12.2 CRAG（Corrective RAG, Yan et al., 2024）：即插即用的外部检索评判器

与 Self-RAG 改造生成器不同，**CRAG** 选择**完全不动生成器**，而是在检索器和生成器之间插入一个轻量级独立**检索评估器（Retrieval Evaluator）**。

![Slide 58: CRAG 三分支纠错与知识精炼架构](./lec03/slides_png/slide_58.png)

评估器判断检索文档与问题 $x$ 的相关性并给出置信度，映射到三种动作：
- **Correct（正确）**：保留检索文档，但进一步做**知识精炼（Knowledge Refinement）**——将文档拆分为细粒度条带（strips），过滤掉无关噪声后再重组为 $k_{\text{in}}$；
- **Incorrect（错误）**：直接丢弃本地检索结果，改写查询后触发**外部网络搜索（Web Search）**获取外部知识 $k_{\text{ex}}$；
- **Ambiguous（模糊）**：两者兼施，同时融合精炼后的本地知识 $k_{\text{in}}$ 与外部搜索结果 $k_{\text{ex}}$。

这种设计的最大工程优势在于**即插即用（plug-and-play）**：可以用一个极轻量的独立模型充当评判器，直接套在任何现有 RAG 栈上，无需微调底层大模型。

### 3.12.3 Search-R1（Jin et al., 2025）：用强化学习自主习得搜索策略

随着推理模型（如 R1）的兴起，研究者开始探索：**与其手工编写复杂的 Agentic RAG 控制流，不如直接用强化学习（RL）让模型自己学会何时搜索、怎么多轮推理！**

在 Search-R1 的一条真实推理轨迹中，面对需要多跳推理的问题（如“谁更年长”），模型会自主交替执行 `<think> → <search> → <information> → <think> → <search> … → <answer>`，连续搜索 3 次并逐轮优化查询词，整个规划完全由模型自发涌现，无需人工编写工作流。

**训练方式**：完全沿用经典的 PPO 或 GRPO 强化学习框架（后续课程会深入讲解），唯一的改动是在 rollout 采样阶段接入了一个**搜索引擎模块**——每当策略模型生成搜索查询时，系统就实时请求搜索引擎并将返回的片段作为信息 token（注意：这些外部检索 token 在算梯度时会被 mask 掉）拼回上下文；最终**只使用结果奖励（outcome reward）**，即最终答案是否正确。

![Slide 61: Search-R1 在通用问答与多跳问答上的性能及 RL 训练动态](./lec03/slides_png/slide_61.png)

基于 `Qwen2.5-7B-Base/Instruct` 的评测数据显示，**Search-R1-base** 在通用问答（NQ **0.480**、TriviaQA **0.638**、PopQA **0.457**）与多跳问答（HotpotQA **0.433**、Musique **0.196**）上全面领先于直接推理、CoT、IRCoT、Search-o1、传统 RAG（NQ 0.349）、SFT（NQ 0.318）以及无搜索的 R1 基线（NQ 0.297）；`Search-R1-instruct` 也在 2WikiMultiHopQA 上拿下最高分 **0.414**。右侧训练曲线还揭示了有趣的涌现现象：随着 RL 步数推进，训练奖励与**有效搜索次数（# Valid Search）**同步稳步攀升。

---

## 3.13 RAG 的三大类失败模式（Failure Modes）

课程最后总结了工程实践中最容易踩坑的 RAG 失败模式，按所在环节分为三大类：

| 环节 | 失败模式 | 具体表现与风险 |
| :--- | :--- | :--- |
| **检索侧（Retrieval-side）** | **召回上限（Recall ceiling）** | 检索器漏掉了关键证据，下游 Agent 能力再强也巧妇难为无米之炊 |
| | **索引过期（Stale index）** | 现实事实已变更，但离线文档向量未及时更新 |
| | **权限泄露（Permission leak）** | 检索系统未做好访问控制（ACL），把用户无权查看的机密文档召回进了上下文 |
| **阅读侧（Reader-side）** | **中间迷失（Lost in the middle）** | 长上下文中的位置偏置导致模型忽略位于中间段落的关键证据 |
| | **干扰分心（Distraction）** | 召回了表面高度相似但实际无关的噪声片段，误导模型推理 |
| | **证据冲突（Evidence conflict）** | 多篇外部来源之间、或检索证据与模型参数知识之间相互矛盾 |
| **循环侧（Loop-side）** | **级联误差（Compounding error）** | 早期一轮错误的检索或推理在多轮循环中不断放大 |
| | **缺乏停止规则（No stopping rule）** | Agent 不知道何时证据已充分，陷入无休止搜索或过早停止 |
| | **提示词注入（Prompt injection）** | 恶意攻击者在被索引的外部文档中埋入指令，一旦被检索进上下文就会劫持整个 Agent 流水线 |

这些失败模式（尤其是安全性与提示词注入、多轮循环控制等）也将在后续课程中逐一深入展开。
