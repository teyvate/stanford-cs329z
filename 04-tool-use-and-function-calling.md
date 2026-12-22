# 第 4 讲：工具使用与函数调用（Tool Use & Function Calling）

- **课程**：Stanford CS329Z: Engineering AI Agents (Fall 2026)
- **主讲**：Diyi Yang
- **日期**：2026 年 10 月 5 日（Mon Oct 5）
- **课程视频**：[How AI Agents Use Tools: Function Calling & MCP](https://youtu.be/s0S38lz6O7M)
- **官方讲义**：[lecture04.pdf](https://web.stanford.edu/class/cs329z/slides/lecture04.pdf)

---

## 4.1 课程概览与 RAG 遗留问题收尾

今天的主题是 **工具使用（Tool Use）**。课程结构如下：先用几分钟补全上一讲 RAG 的核心失效问题（尤其是长上下文中的位置偏置与引用幻觉），随后深入讨论为什么 Agent 需要工具、工具的本质定义、如何让模型学会调用工具（Toolformer、ToolkenGPT）并扩展到上万个 API（ToolLLM、Gorilla）；接着从“训练模型适应工具”转向“标准化接口”（REST API、Function Calling、MCP）；最后梳理工具调用的代表性评测基准（BFCL、ToolBench、$\tau$-bench）与典型失败模式。

### 4.1.1 RAG 的深层局限：Lost in the Middle 与长上下文衰减

在进入工具使用前，我们先深入剖析上一讲末尾提到的几个经典 RAG 失效现象。

首先看 **Lost in the Middle（中间迷失，Liu et al., 2023）**。在标准多文档问答中，我们把检索到的 $K$ 篇文档（其中只有一篇包含正确答案）连同问题一起塞进上下文。如果上下文窗口够大，为什么不干脆把几十篇甚至整个互联网都塞进去？答案放在第 2 篇还是第 13 篇、第 43 篇，真的有区别吗？

![Slide 06: Lost in the Middle——模型对上下文中不同位置答案的准确率呈 U 型曲线](./lec04/slides_png/slide_06.png)

实验结果呈现出典型的 **U 型曲线（位置偏置 / Position Bias）**：当包含正确答案的文档位于上下文的**最开头（1st）或最末尾（10th/20th/30th）**时，模型表现最好；而一旦被埋在**中间位置**，准确率便急剧下滑。以 GPT-3.5-Turbo 为例：
- 仅靠内部记忆的闭卷（Closed-Book）基线约为 **56%**；
- 仅喂入唯一相关文档的理想上限（Oracle）可达 **88.5%**；
- 但在多文档检索场景下，当正确答案位于中间位置时，准确率竟跌落到**比闭卷不检索还要差**——正确答案明明就在上下文里，模型却视而不见。

![Slide 07: 检索文档数量增加时，检索器召回率上升但阅读器准确率迅速饱和](./lec04/slides_png/slide_07.png)

同样来自该论文的另一组实验考察了**检索文档数量**的影响：随着传入文档从 5 篇增加到 50 篇，检索器（Contriever，黄色虚线）的召回率稳步攀升至接近 **90%**；但下游所有大语言模型阅读器（Claude-1.3、GPT-3.5-Turbo、LongChat 等）的准确率在 **10–20 篇文档之后就迅速饱和**在 50%–60% 区间，部分甚至略有下降。黄色曲线与下方各条曲线之间的巨大鸿沟，代表了**“虽然检索回来了，但模型根本用不上”的证据**。因此，盲目增大 top-$K$ 并不能提升效果，必须审慎选择 $K$ 值并做好重排（rerank）。

### 4.1.2 引用幻觉（Citation Hallucinations）

早期大家推崇 RAG，一个重要理由是它能附带**引用来源（citations）**来遏制幻觉。但别忘了：**引用本身也是由 LLM 生成的，因此引用同样会产生幻觉**（例如震惊法律界的律师用 LLM 写诉状、引用完全捏造的判例事件）。

![Slide 09: 商业检索增强搜索引擎的感知有用性与引用精确率/召回率对比](./lec04/slides_png/slide_09.png)

Liu et al. (2023) 对 Bing Chat、NeevaAI、Perplexity.ai 和 YouChat 四个主流系统做了严谨评测（见上图）：用户主观觉得回答既流畅又有用（均分 4.50 / 4.48），但实测平均引用精确率只有 **74.5%**——意味着**每给出 4 条引用，就有 1 条是假的或不支撑对应论断的**，而平均召回率更只有 **51.5%**（YouChat 甚至低至 11.1%）。

这一问题如今也蔓延到了学术界：有团队核查了 NeurIPS 录用论文，发现了至少上百条捏造的参考文献；今年我担任程序主席的 ICLR 大会也遇到了大量幻觉引用，组委会甚至不得不对存在幻觉引用的投稿直接执行桌面拒稿（desk reject）。大家在做课程项目时务必引以为戒——一段看似权威、附带链接的文字，完全可能是伪造的。

### 4.1.3 大海捞针测试（Needle in a Haystack）

最后看一个非常直观的长上下文压力测试——**大海捞针（Needle in a Haystack）**：把一条孤立的事实藏进不同总长度（横轴）与不同文档深度（纵轴，从 0% 顶部到 100% 底部）的长文本里，让模型检索回答，绿色代表准确，红色代表失败。

![Slide 11: Claude 2.1 (200K) 的大海捞针测试热力图](./lec04/slides_png/slide_11.png)

![Slide 12: GPT-4 (128K) 的大海捞针测试热力图](./lec04/slides_png/slide_12.png)

- **Claude 2.1（200K 窗口）**：短上下文几乎全绿，但随着长度拉长，大面积红色向中上部蔓延；只有靠近文档底部（即“刚刚读过的内容”）依然保持绿色。这首次直观证明：**支持 200K 窗口不等于能可靠利用 200K 窗口**。
- **GPT-4（128K 窗口）**：整体绿得多，但在约 **73K 之后**且事实位于文档 **10%–50% 深度**的右上角区域，依然出现了明显的橙红退化区（0%–65%）。本质上还是同一个现象——Lost in the Middle。

### 4.1.4 课堂问答

**Q1：为什么会出现“中间迷失”现象，背后有什么直觉解释？**
- **A**：主要有两个层面：一是从注意力机制来看，对序列中早段或极长距离的依赖更难维持；二是某种类似人类的位置偏置捷径——信息过载时更倾向于记住最先看到和刚刚看到的内容，而忽略中间段落。后续讲 Agent 记忆（Memory）时我们还会再次遇到这一现象。

**Q2：如果需要接入外部知识，除了 RAG 还有其他替代方案吗？**
- **A**：刚才剖析失败模式并不是否定 RAG。作为接入外部知识的设计原则，RAG（本身也可以看作一种工具调用）依然是最强力的首选方案。工程上的正确姿态是：放心采用 RAG，但同时务必做消融实验与有效性检验，确保系统没有掉进位置偏置或提示词注入的陷阱。

---

## 4.2 为什么需要工具？工具的本质是什么？

检索本身其实就是一种工具使用。回顾早期大模型（如 GPT-4）的局限：问“现任美国总统是谁”或“今天星期几”，它答不上来；更反直觉的是，正如 Yejin Choi 教授在演讲中指出的，能解高难数学竞赛题的 GPT-4，在简单如 `999 × 867` 的三位数乘法上，准确率居然只有 **59%**！

![Slide 15: GPT-4 与 o1-mini 在多位整数乘法上的准确率衰减热力图](./lec04/slides_png/slide_15.png)

![Slide 16: GPT-4 在乘法、逻辑谜题与动态规划任务上随规模增大的零样本准确率退化](./lec04/slides_png/slide_16.png)

即便换上更强的推理模型 **o1-mini**，当两个乘数的位数增加到 4 位以上时，准确率热力图也迅速由绿转红、一路跌至 0%。Dziri et al. (2023) 的系统评测表明，这并非某个模型的偶发 Bug，而是**普遍规律**：无论是多位乘法、逻辑谜题（Puzzle）还是动态规划（DP），一旦任务规模与推理步数增长，纯 LLM 的零样本准确率就会断崖式下跌（例如 GPT-4 在 5 位数×5 位数乘法和 6×6 谜题上的准确率均为 0）。

### 4.2.1 为什么 LLM 必须借助工具？（三大能力盲区）

| LLM 的先天短板 | 具体表现 | Agent 借助工具后的解法 |
| :--- | :--- | :--- |
| **算不准（What LLMs can't compute）** | 1. 大规模算术运算<br>2. 多步逻辑演绎<br>3. 精确可验证操作 | → 计算器、代码解释器<br>→ 符号求解器、形式化验证器<br>→ 确定性程序执行 |
| **没见过（What LLMs never saw in training）** | 1. 长尾事实<br>2. 知识截止日之后的事件<br>3. 私有/企业专有数据 | → 联网搜索、外部检索<br>→ 实时 API、新闻源<br>→ 内部语料库上的 RAG |
| **触不到（What LLMs can't reach）** | 1. 非语言接口（API、数据库）<br>2. 物理世界<br>3. 实时动态状态（时间、价格、传感器） | → 函数调用（Function Calling）、MCP<br>→ 浏览器、机器人<br>→ 时钟、传感器、实时行情数据 |

正是能否调用工具，构成了“普通对话模型”与“Agent 系统”之间最核心的分水岭之一。

### 4.2.2 什么是 LLM 工具？

给一个清晰实用的工作定义：
> **LLM 工具（LM-used tool）是指运行在语言模型外部的计算机程序的函数接口；语言模型只需生成函数调用与输入参数，即可驱动外部程序完成任务。**

记住两个关键词：
1. **外部（External）**：模型自己不需要亲自去算 `17,423 × 892`，只需发出调用请求，由外部确定性程序执行并返回 `15,541,316`；
2. **函数接口（Function interface）**：对擅长处理文本的 LLM 而言，工具不是现实中的锤子或汽车，而是一段**带名称、签名和参数的文本字符串**（如 `calculate(17423 × 892)`、`check_weather()`）。

工具的范畴极为广泛：除了知识检索、数值计算、现实世界交互（日历、邮件、天气）以及跨模态委托（调用文生图工具生成配图）之外，**任何我们过去训练好的专有模型、机器翻译系统或词典服务，也都可以封装成工具供 Agent 调用**。

### 4.2.3 课堂问答

**Q1：十年前分布式对象与接口定义语言（IDL）极度强调严格的类型检查，而刚才的例子全是纯字符串，仿佛抛弃了类型检查。遇到接口语义变更或版本演进怎么保证调用不出错？**
- **A**：非常敏锐的工程问题！正因为依赖大模型生成调用字符串，模型不仅会幻觉引用，也经常**幻觉参数名、参数类型甚至不存在的接口**，导致外部类型校验失败。这是工具调用最核心的失败模式之一，后半节课讲标准化 Schema 与评测时会进一步展开。

**Q2：模型在调用工具时，能不能现场自己写一段 Python 代码临时造一个工具出来用？**
- **A**：完全可以，学术界已有不少“动态创建工具（tool creation on the fly）”的研究。但同样要面对幻觉问题——或者模型看似“发明”了新工具，实则是在默写训练集中见过的某个旧接口。

---

## 4.3 让模型学会调用工具：Toolformer 与 ToolkenGPT

（接下来进入本讲数学密度最高的部分。）核心问题是：**从机器学习视角出发，模型怎么知道“什么时候该用工具、该用哪个工具、传什么参数、以及如何把返回结果融入后续生成”？**

### 4.3.1 Toolformer（Schick et al., 2023）：自监督学会用工具

Meta 提出的 **Toolformer** 是该领域的里程碑工作。它只配置了 **5 个基础工具**（问答系统、计算器、搜索引擎、翻译系统、日历），目标是将普通文本语料自动改写为**内嵌 API 调用的增强语料**，再微调一个 6B 的小模型（GPT-J 6B），让它在推理时自然决定何时插入工具调用。

例如在句子 *“Out of 1,400 participants, 400 (or `[Calculator(400 / 1400) → 29]` 29%) passed the test.”* 中，系统需要通过三步自动构造训练集：

1. **采样候选调用（Sample API Calls）**：对于输入文本 $\mathbf{x}$，先选出插入 API 调用概率超过阈值 $\tau_s$ 的候选位置 $i$（$p_i > \tau_s$），在每个位置采样多个候选 API 调用 $c_i^1, c_i^2, \dots, c_i^m$。
2. **外部执行（Execute API Calls）**：真正调用外部工具执行这些候选 API，拿回执行结果 $r_i$（如 `QA("What other name is Pittsburgh known by?") → "Steel City"`）。
3. **基于加权交叉熵损失过滤（Filter API Calls）**：如何判断这 5 个候选工具里究竟哪次调用真的帮上了忙？Toolformer 定义了位置 $i$ 之后的**加权交叉熵损失**（权重 $w_{j-i}$ 随距离衰减，紧跟在调用后的 token 权重更大）：

$$L_i(\mathbf{z}) = -\sum_{j=i}^{n} w_{j-i} \cdot \log p_M(x_j \mid \mathbf{z}, x_{1:j-1})$$

![Slide 27: Toolformer 加权交叉熵损失与双基线过滤准则](./lec04/slides_png/slide_27.png)

接着比较两个损失值：
- $L_i^+ = L_i(\text{e}(c_i, r_i))$：同时提供 **API 调用及执行结果**时的后续预测损失；
- $L_i^- = \min\big(L_i(\varepsilon),\; L_i(\text{e}(c_i, \varepsilon))\big)$：取“**完全不调用 API**”与“**只放 API 调用但不给结果**”这两个基线中表现更好的那个损失。

只有当执行结果带来的损失降幅超过阈值 $\tau_f$（即 $L_i^- - L_i^+ \ge \tau_f$）时，才保留这条 API 调用。以“Pittsburgh is also known as the Steel City”为例：不调用工具损失为 2.5，只写调用不给结果损失为 2.1，执行并填入结果“Steel City”后损失骤降至 0.8，有用性增益达 $2.1 - 0.8 = 1.3$，因此该 QA 调用被保留进训练集。

![Slide 30: Toolformer (6B) 与 GPT-J (6B)、GPT-3 (175B) 在五大任务上的对比](./lec04/slides_png/slide_30.png)

实验结果非常震撼：仅 **6B 参数的 Toolformer** 在多项任务上全面碾压了参数量大近 30 倍的 **GPT-3 (175B)**：
- **事实补全（Fact Completion）**：Toolformer **33.3** vs. GPT-3 24.7（GPT-J 18.3）
- **数学（Math）**：Toolformer **37.7** vs. GPT-3 14.7（GPT-J 7.7）
- **时间推理（Temporal）**：Toolformer **27.0** vs. GPT-3 1.0（GPT-J 4.0）
- **多语言（Multilingual）**：Toolformer **11.0** vs. GPT-3 4.0（GPT-J 11.0）
- 仅在开放问答（QA）上略低于 GPT-3（31.0 vs. 39.3），但仍显著高于基座 GPT-J（25.3）。

**课堂插问**：
- *关于外部服务稳定性*：如果训练期执行外部 API 时服务器挂了或返回缓存错误怎么办？答：确实会直接污染过滤信号，这也是基于静态训练方法的脆弱之处。
- *关于现代 Agent 的调用机制*：Toolformer 是在逐 token 生成流中随时触发工具调用；而今天的现代 Agent 更多是以“轮次（turn）”为单位，先规划决定调哪个工具，失败后再切换另一个工具，形成完整轨迹（trace）。

### 4.3.2 ToolkenGPT（Hao et al., 2024）：把工具当成词表里的“词”

沿着“工具即特殊 token”的思路，**ToolkenGPT** 更进一步：为每个工具分配一个专属的词元——**Toolken（Tool + Token）**，并只微调这些新工具词元的**嵌入向量（embeddings）**，完全冻结原 LLM 权重！

推理流程形成一个简洁的“模式切换”闭环：
1. 模型正常逐词生成；
2. 一旦下一个预测概率最高的是某个 Toolken（如 `[gcd]`、`[square]`），模型立刻暂停文本生成，切换到**工具模式**；
3. 通过上下文学习（in-context learning）补全参数并调用外部程序执行；
4. 将执行结果插回文本流，切回正常生成模式继续往下写。

![Slide 35: ToolkenGPT 在 FuncQA 单跳/多跳任务及不同工具数量下的表现](./lec04/slides_png/slide_35.png)

ToolkenGPT 成功把工具规模扩展到了 **234 个**，但从评测表（FuncQA）中暴露出一个严峻挑战：
- **单跳（One-Hop）**：ToolkenGPT 达到 **0.73**（ReAct 0.57、0-shot ChatGPT 0.55）；
- **多跳（Multi-Hops，需要连续组合多个工具）**：所有方法都惨不忍睹——0-shot ChatGPT 仅 **0.09**，CoT **0.03**，ReAct **0.06**，即便是 ToolkenGPT 也只有 **0.15**。

**课堂问答：为什么多跳工具调用这么难？**
- 一方面每多一步就增加一个自由度，可能的工具组合搜索空间呈指数级爆炸；另一方面训练语料中绝大多数都是单步调用，缺乏高质量的多步组合轨迹。

---

## 4.4 扩展到海量工具：ToolLLM 与 Gorilla

Toolformer 只有 5 个工具，ToolkenGPT 有 234 个；如果面对现实世界中成千上万个 API 怎么办？

### 4.4.1 ToolLLM / ToolBench（Qin et al., 2023）：16,000+ 真实 API

**ToolLLM** 用了一套非常典型的“合成数据 + 蒸馏微调”流水线：
1. 从 RapidAPI 抓取了超过 **16,000 个真实 API**；
2. 让 ChatGPT 扮演用户，根据 API 文档合成逼真的用户请求；
3. 再让 ChatGPT 在给定工具集上一步步尝试解题、试错并记录完整的 ReAct 风格解题轨迹（形成 **ToolBench** 数据集）；
4. 用这些轨迹对开源小模型 LLaMA (7B) 做监督微调（SFT），得到 **ToolLLaMA**，并在推理时配合 API 检索器动态召回候选工具。

*(课堂讨论补充：有同学问如今前沿模型屏蔽了内部思维链以防蒸馏，还能不能做小模型微调？老师指出，这类新一代蒸馏并不需要窃取闭源模型的隐藏思维链，只需将任务拆解为清晰的指令步骤，让强模型生成“用户提问”与“显式工具使用步骤”，即可构建有效的 SFT 训练集。)*

### 4.4.2 Gorilla（Patil et al., 2023）：检索感知微调与 AST 幻觉量化

随着工具数量暴涨，新的痛点凸显出来——**API 幻觉**。例如要求调用语音转文本模型，GPT-4 可能会在 `torch.hub.load` 中捏造不存在的参数 `source="local"`；Claude 则可能混淆相近库，误调成翻译模块。

UC Berkeley 提出的 **Gorilla** 聚焦于 HuggingFace Model Hub、PyTorch Hub 和 TensorFlow Hub 共 **1,645 个 AI 模型 API**，并做出了两项极具启发性的贡献：

1. **检索感知训练（Retrieval-Aware Training）**：微调时如果只给模型看“正确检索出的文档”，模型就会养成盲目照抄上下文的坏习惯，一旦检索出错就跟着错。Gorilla 在指令微调中**故意同时混入正确和错误的检索文档**，迫使模型学会甄别检索结果的好坏。
2. **抽象语法树子树匹配（AST Sub-Tree Matching）量化幻觉**：纯字符串匹配过于死板（比如版本号微小差异就被判错）。Gorilla 将模型生成的 API 调用解析为**抽象语法树（AST）**，再去比对它是否是真实 API 数据库构建的完整语法树的**子树**：

![Slide 43: Gorilla 使用 AST 子树匹配检测 API 幻觉](./lec04/slides_png/slide_43.png)

- 如果完全匹配不上任何合法子树，就能精准判定模型**幻觉了不存在的 API 或参数**；
- 如果匹配上了合法 API 但选错了功能节点，则归类为**选择错误而非幻觉**。

![Slide 44: Gorilla 在三大模型库上的准确率及 Accuracy-Hallucination 帕累托对比](./lec04/slides_png/slide_44.png)

在 Accuracy vs. Hallucination 散点图（越靠左上角越好）中，无论零样本还是搭配 BM25 / GPT / Oracle 检索器，**Gorilla 都在显著压低幻觉率的同时取得了最高准确率**（如 Torch Hub 61.82%、HuggingFace 47.45%、TensorFlow Hub 64.96%）。

### 4.4.3 四种“学习调用工具”范式横向总结

| 维度 | Toolformer | ToolkenGPT | ToolLLM | Gorilla |
| :--- | :--- | :--- | :--- | :--- |
| **调用形式** | 内嵌文本字符串 | 新增专属 Toolken | ReAct 风格多步轨迹 | 文本与 API 调用代码 |
| **训练对象** | 整个模型 (GPT-J 6B) | 仅工具 Embeddings | 整个模型 (LLaMA 7B) | 整个模型 (LLaMA 7B) |
| **标注来源** | 自监督损失过滤 | 真实或合成调用 | ChatGPT 轨迹 | GPT-4 Self-Instruct |
| **如何决定“何时调”** | 损失函数过滤 | Embedding 触发 | 微调 | 微调 |
| **如何决定“传什么参”** | 微调 | 上下文学习 (ICL) | 微调 | 微调 |
| **工具规模** | 5 个工具 | 234 个工具 | 16k+ APIs | 1.6k APIs |

---

## 4.5 范式转移：从训练模型到标准化接口（REST → Function Calling → MCP）

回头审视上述四种方法，它们都有一个共同的致命伤——**“改模型来迁就工具（Change the model to fit the tools）”**。现实世界中每天都有成百上千的新 API 诞生，难道每多一个新工具就要重新微调模型或重训词向量吗？这在工程上根本无法扩展。

因此，工业界发生了决定性的范式转移：**不再改造模型，而是改造工具的描述方式——建立标准化接口，让任何模型在运行时都能即插即用地理解并调用新工具**。

### 4.5.1 标准化接口的三代演进

| 演进阶段 | 面向对象 | 核心机制 | 典型形态 | 局限性 |
| :--- | :--- | :--- | :--- | :--- |
| **第 1 代：REST API** | 面向人类（Human-facing） | HTTP 端点 + 英文文档 + 各自鉴权（`GET/POST/PUT/DELETE`） | `GET /v1/weather?city=SF` | 无机器可读契约；模型必须死记 URL、参数名和响应结构 |
| **第 2 代：Function Calling** | 面向模型（Model-facing） | 每个工具配一份 JSON Schema；模型输出工具名+类型化参数，由外层脚手架校验执行 | `{"name":"get_weather", "arguments":{"city":"SF"}}` | Schema 写死在各自代码库里；换一个应用或模型厂商往往要重写适配层 |
| **第 3 代：MCP（Model Context Protocol）** | 面向生态（Ecosystem-facing） | 统一双向协议；Server 暴露 tools/resources/prompts，Client 运行时动态发现并调用 | `tools/list → tools/call` | 一次编写 Server，所有支持 MCP 的 Host 均可复用 |

用一句大白话概括：**REST 是写给人看的英文文档，Function Calling 是写给模型看的 JSON Schema，而 MCP 是写给整个生态复用的通用协议**。

### 4.5.2 深入 MCP（Model Context Protocol）

![Slide 51: Model Context Protocol (MCP) 连接各类 AI 应用与外部数据源/工具](./lec04/slides_png/slide_51.png)

![Slide 52: MCP 核心架构——Host、Client 与 Server 的连接关系](./lec04/slides_png/slide_52.png)

MCP 的核心抽象包含三个角色：
- **MCP Host（宿主应用）**：用户直接交互的 AI 应用，如 Claude Desktop、Claude Code、LibreChat 或各类 IDE。Host 无需关心底层文件系统或数据库的具体格式，只需会说“MCP 语言”即可。
- **MCP Server（工具服务端）**：外部能力的提供方，如本地文件系统、数据库（PostgreSQL/SQLite）、Git、Sentry、Slack 等。
- **MCP Client（客户端连接对象）**：Host 为**每个 Server 连接创建的专属一对一连接对象**（图中 4 个 Client 代表 4 条独立打开的连接，而非 4 个用户；注意 Client 3 和 Client 4 也可以同时连向同一个远程 Server C），负责握手、拉取工具列表、转发调用与返回结果。

MCP 运行时的两大核心 JSON-RPC 2.0 交互原语：
1. **工具发现（`tools/list`）**：Client 询问“你有哪些工具？”，Server 返回工具清单，每项包含 `name`、`description` 和标准的 JSON `inputSchema`（含参数类型、枚举值与必填项）。
2. **工具执行（`tools/call`）**：模型选定工具并填好符合 `inputSchema` 的 `arguments`，通过 `tools/call` 发给 Server，拿回 `content` 数组交还给 LLM。

### 4.5.3 实战示例：用 FastMCP 封装课程 LMS 接口与双侧鉴权

在工程中我们不需要手写冗长的 JSON-RPC 协议细节，借助 `FastMCP` 可以直接从现有的 OpenAPI 规范自动生成 MCP 工具（将 `GET /assignments`、`GET /submissions`、`POST /grade` 分别映射为 `list_assignments`、`get_submissions`、`post_grade`）：

```python
import os, httpx
from fastmcp import FastMCP
from fastmcp.server.auth.providers.jwt import StaticTokenVerifier

# Outbound（出站鉴权）：MCP Server → 内部 LMS REST API
api = httpx.AsyncClient(
    base_url="https://lms.stanford.edu/api/v1",
    headers={"Authorization": f"Bearer {os.environ['LMS_TOKEN']}"}
)
spec = (await api.get("/openapi.json")).json()

# Inbound（入站鉴权）：外部 Agent → MCP Server（控制谁能调哪些工具）
who_may_call = StaticTokenVerifier(tokens={
    os.environ["AGENT_TOKEN"]: {"client_id": "ta-agent"}
})

mcp = FastMCP.from_openapi(
    openapi_spec=spec, client=api, name="Course MCP", auth=who_may_call
)
mcp.run(transport="http", port=8001)
```

这里体现了一个非常关键的安全隔离设计：**Agent 永远看不到底层教务系统的 `LMS_TOKEN`，底层 API 也不直接暴露给外部 Agent**；MCP Server 居于中间，通过入站/出站双令牌分离，严格管控权限（例如防止普通学生的 Agent 调用 `post_grade` 给自己改成绩）。

---

## 4.6 工具使用基准评测与失败模式

课程最后介绍了三大主流评测基准及工程中最核心的可靠性指标：

1. **BFCL（Berkeley Function-Calling Leaderboard, Patil et al., 2025）**：目前最全面的函数调用实时榜单，覆盖单函数、多函数、并行函数调用、多轮多步状态评测，以及**相关性检测（Relevance Detection）**——故意给出没有匹配工具的问题，考察模型能否诚实拒绝而不是胡乱瞎调。评估综合采用 AST 匹配、真实执行校验与状态比对。
2. **ToolBench（Qin et al., 2023）**：覆盖 16,000+ 真实 RapidAPI 接口，重点评测复杂多步 API 链路的规划与执行能力。
3. **$\tau$-bench（Tool-Agent-User Interaction, Yao et al., 2024）**：引入了模拟人类用户的多轮交互，测试 Agent 在真实业务场景（如零售退换货 `τ-retail` 115 题、航空改签 `τ-airline` 50 题）下同时遵守业务政策与调用读写工具的能力。近两年已进一步演化出 $\tau^2$-bench、知识库与语音等扩展版本。

### 4.6.1 为什么需要 $\text{pass}^k$ 而不是 $\text{pass}@k$？

![Slide 64: pass^k 与 pass@k 公式对比及 tau-bench 数据集规模](./lec04/slides_png/slide_64.png)

过去评测代码生成常用 $\text{pass}@k$——**试 $k$ 次只要成功 1 次就算过**。但在面向真实用户的 Agent 场景（比如帮顾客改签机票）中，用户绝不会容忍“试 8 次只要成 1 次就行”——只要有一次搞砸，用户就会极其愤怒！因此 $\tau$-bench 提出了更严苛的一致性指标 **$\text{pass}^k$**：假设总采样 $n$ 次中成功了 $c$ 次，随机抽取 $k$ 次**全部成功**的概率为：

$$\text{pass}^k = \mathbb{E}_{\text{task}} \left[ \frac{\binom{c}{k}}{\binom{n}{k}} \right], \qquad \text{pass}@k = 1 - \mathbb{E}_{\text{task}} \left[ \frac{\binom{n-c}{k}}{\binom{n}{k}} \right]$$

![Slide 65: 各主流模型在 tau-bench 上的 pass^1 表格及 pass^k vs. pass@k 衰减曲线](./lec04/slides_png/slide_65.png)

从右侧 Figure 4 可以清晰看到两条完全相反的趋势：随着试验次数 $k$ 增大，虚线 $\text{pass}@k$ 不断逼近 90%–100%，让人产生“模型很强”的错觉；而实线 **$\text{pass}^k$ 却断崖式暴跌**——即使是表格中 $\text{pass}^1$ 最高的 `gpt-4o`（retail **61.2%**、airline **35.2%**、均分 **48.2%**），在 $k=8$ 时的连续成功率也跌到了 25% 左右。这警示我们在构建生产级 Agent 时，**稳定性与一致性（$\text{pass}^k$）远比单次惊艳表现重要**。

### 4.6.2 工具使用的三大类典型失败模式

| 层次 | 失败模式 | 具体表现 |
| :--- | :--- | :--- |
| **单次调用（Single call）** | 选错工具（Selection） | 选错接口，或在根本不需要工具时强行调用 |
| | 参数错误（Arguments） | 捏造不存在的字段、传错数据类型或单位 |
| | 幻觉工具（Hallucinated tool） | 调用一个完全不存在的 API |
| **多步调用链（Multi-step chain）** | 顺序错乱（Sequencing） | 跳过前置依赖步骤，或颠倒调用顺序 |
| | 恢复失效（Recovery） | 面对报错时反复重试同一个失败调用，而不懂得退避或换路 |
| **多轮对话（Conversation）** | 违反政策（Policy） | 在业务规则明确禁止的情况下强行执行写操作 |
| | 交互草率（Interaction） | 缺少关键信息时不向用户确认，而是自作主张瞎猜 |
| | 非确定性（Non-determinism） | 跑一次能过，再跑一次就挂（$\text{pass}^k$ 崩塌） |
