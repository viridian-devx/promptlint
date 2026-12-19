import type { ExamplePrompt } from './types';

export const EXAMPLE_PROMPTS: ExamplePrompt[] = [
  {
    id: 'casual-qa',
    title: '口语化提问',
    tag: '通用',
    scenario: 'general',
    input:
      '你好！你是一个拥有20年经验的世界顶级产品专家，请你认真思考，尽量详细一点帮我润色一下我的SaaS落地页文案，要高级一点、专业一点，最好能提升转化率，不要遗漏任何细节，谢谢！',
    result: {
      score: 26,
      summary: '充斥无效专家人设与主观形容词，既缺受众目标也缺输出格式与事实边界。',
      issues: [
        {
          type: 'redundant_fluff',
          quote: '你是一个拥有20年经验的世界顶级产品专家，请你认真思考',
          reason: '虚构年限与情绪口令不增加信息密度，反诱发模型说套话。',
          suggestion: '删除人设与“认真思考”，直接声明目标受众与转化目标。',
        },
        {
          type: 'vague_term',
          quote: '高级一点、专业一点',
          reason: '抽象风格词无判据，模型易堆砌空洞营销大词。',
          suggestion: '改为具体语体约束（如“面向 B2B 技术主管，禁夸张形容词”）。',
        },
        {
          type: 'vague_term',
          quote: '尽量详细一点 / 不要遗漏任何细节',
          reason: '无节制要求“详细”会稀释首屏文案冲击力。',
          suggestion: '限定模块清单（标题/副标题/CTA/信任背书）与字数上限。',
        },
        {
          type: 'missing_constraint',
          quote: null,
          reason: '未禁止虚构数据，模型可能擅自编造“提升 300%”等假背书。',
          suggestion: '明确“禁止编造用户案例、百分比或未提供的功能卖点”。',
        },
        {
          type: 'missing_format',
          quote: null,
          reason: '未提供待改原文占位及返回结构，无法直接投入使用。',
          suggestion: '要求按“修改后文案 + 改动原因（≤ 3 条）”结构输出。',
        },
      ],
      optimized_concise:
        '面向 B2B 买家改写以下 SaaS 落地页文案，删空话、禁编数据：{{文案原文}}。输出标题、副标题与 CTA。',
      optimized_strict: `任务：改写以下 SaaS 落地页文案，目标为提升目标用户点击注册率。
原文：{{文案原文}}

约束条件：
- 面向决策层读者，语言克制具体，禁用“赋能/颠覆/世界级”等营销空话。
- 严格保留原有功能与数据，严禁虚构案例、客户数或转化百分比。
- 信息缺失处用 [待补充] 标注，不要擅自脑补；省略客套开场白。

输出格式：
1. 主标题（≤ 18 字）
2. 副标题（≤ 40 字，说清“给谁解决什么问题”）
3. CTA 按钮文案（2–6 字）
4. 核心修改说明（≤ 3 条，每条 ≤ 25 字）`,
    },
  },
  {
    id: 'code-debug',
    title: '代码调试求助',
    tag: '代码',
    scenario: 'coding',
    input:
      '请你扮演一位资深的全栈工程师，帮我看看下面这段React代码哪里错了，不要太长，最好给出完整代码和极简片段，尽可能全面解释一下原理：[粘贴报错与代码]',
    result: {
      score: 38,
      summary: '存在“简短 vs 完整且全面”的硬冲突，且缺少版本环境与最小改动约束。',
      issues: [
        {
          type: 'conflict',
          quote: '不要太长 ↔ 给出完整代码和极简片段，尽可能全面解释',
          reason: '篇幅上限与全面展开自相矛盾，模型只能随机牺牲一侧。',
          suggestion: '拆分层级：先 1 句根因，再给最小 diff，原理限制 ≤ 3 行。',
        },
        {
          type: 'redundant_fluff',
          quote: '请你扮演一位资深的全栈工程师',
          reason: '冗余角色包装无助于定位具体 React 运行时或 Hook bug。',
          suggestion: '删除人设，补充 React / TypeScript 版本与复现步骤。',
        },
        {
          type: 'vague_term',
          quote: '帮我看看下面这段React代码哪里错了',
          reason: '未说明预期行为与实际报错现象的区别。',
          suggestion: '改为“定位根因，说明预期 vs 实际差异”。',
        },
        {
          type: 'missing_constraint',
          quote: null,
          reason: '未限制改动范围，模型常擅自重写无关组件与依赖。',
          suggestion: '加上“禁止重构无关逻辑；勿臆测未提供的依赖版本”。',
        },
        {
          type: 'missing_format',
          quote: null,
          reason: '缺少统一代码块结构，不便于直接核对 patch。',
          suggestion: '规定按「根因 → unified diff → 验证步骤」三段输出。',
        },
      ],
      optimized_concise:
        '定位根因并给最小 diff，禁改无关代码：[粘贴报错与代码]。',
      optimized_strict: `任务：定位并修复以下 React 代码中的 bug。
输入：[粘贴报错与代码]

约束条件：
- 仅基于给定代码与报错诊断，禁止臆测未提供的 React/库版本或接口返回结构；若信息不足，先列出 ≤ 3 个待确认问题。
- 只做解决根因所需的最小改动，禁止无关重构或样式调整。
- 省略寒暄与长篇基础概念科普。

输出格式：
1. 根因定位（1–2 句，精确到行/Hook/状态流）
2. 最小修复（unified diff 代码块）
3. 回归验证步骤（≤ 3 条）`,
    },
  },
  {
    id: 'long-doc-analysis',
    title: '长文报告分析',
    tag: '分析',
    scenario: 'analysis',
    input:
      '请你认真思考，帮我大概总结一下这份季度财报材料，尽可能专业一点，全面分析亮点和风险之类的，不要遗漏任何细节，差不多就行。',
    result: {
      score: 31,
      summary: '“大概/差不多”与“不要遗漏细节”互斥，且缺少防幻觉证据溯源规则。',
      issues: [
        {
          type: 'conflict',
          quote: '大概总结一下 / 差不多就行 ↔ 不要遗漏任何细节',
          reason: '颗粒度要求完全相反，输出既难精炼也难保证完整。',
          suggestion: '明确“按 4 个固定维度提取关键指标与异常变动”。',
        },
        {
          type: 'vague_term',
          quote: '亮点和风险之类的',
          reason: '“之类的”边界开放，模型易自行塞入无关套话维度。',
          suggestion: '写死维度：营收/毛利/现金流/指引变化/风险提示。',
        },
        {
          type: 'redundant_fluff',
          quote: '请你认真思考',
          reason: '空泛口令不提供分析口径或校验标准。',
          suggestion: '改为要求标注同比/环比口径与原文出处段落。',
        },
        {
          type: 'missing_constraint',
          quote: null,
          reason: '财报场景极易出现数值幻觉或外部新闻混入。',
          suggestion: '强制“仅基于给定材料，未提及项标注 [未说明]，严禁编造数字”。',
        },
        {
          type: 'missing_format',
          quote: null,
          reason: '未指定表格/分点结构，难以快速横向扫描对比。',
          suggestion: '使用 Markdown 表格展示指标，风险项限 ≤ 5 条。',
        },
      ],
      optimized_concise:
        '仅依据原文总结营收、毛利、现金流与风险，未提及标[未说明]；输出表格。',
      optimized_strict: `任务：基于下方提供的季度财报原文，输出客观决策摘要。
原文：{{财报原文}}

约束条件：
- 严格仅使用原文信息，严禁引入外部知识或编造任何数值/同比口径。
- 原文未披露项统一填写 [未说明]；区分「披露事实」与「管理层指引」。
- 省略背景复述、投资建议与客套开场白。

输出格式：
1. 一句话总评（≤ 40 字）
2. 核心指标表（Markdown 表格：指标 | 本期 | 同比/环比 | 原文短引）
3. 关键风险与异常项（编号列表，≤ 5 条，每条含证据句）
4. 待补充核实的问题（≤ 3 条）`,
    },
  },
  {
    id: 'collection-email',
    title: '商务催款邮件',
    tag: '写作',
    scenario: 'writing',
    input:
      '帮我写一封发给客户的催款邮件，他们拖了两个星期了，语气要好一点不要得罪人，但也要强硬一点让他们赶紧打钱，最好专业一点，差不多就行了。',
    result: {
      score: 42,
      summary: '“客气不得罪”与“强硬催打钱”存在方向冲突，且缺失金额与截止日期变量。',
      issues: [
        {
          type: 'conflict',
          quote: '语气要好一点不要得罪人 ↔ 但也要强硬一点让他们赶紧打钱',
          reason: '抽象的相反语气词易导致成稿既软弱又生硬。',
          suggestion: '改为可写行为：措辞礼貌无指责，但写明逾期天数与处理节点。',
        },
        {
          type: 'vague_term',
          quote: '最好专业一点，差不多就行了',
          reason: '未规定正文长度、行动项及必须包含的账单要素。',
          suggestion: '明确含发票号、金额、原到期日、新付款截止日与回执要求。',
        },
        {
          type: 'missing_constraint',
          quote: null,
          reason: '未禁止虚构违约金条款或情绪化指责语句。',
          suggestion: '补充“不擅自编造滞纳金/法律威胁，仅引用已确认事实”。',
        },
        {
          type: 'missing_format',
          quote: null,
          reason: '未要求邮件主题行与正文结构，不能直接复制发送。',
          suggestion: '限定「主题行 + 正文（≤ 160 字）+ 明确付款指引」。',
        },
      ],
      optimized_concise:
        '写逾期 14 天催款邮件：礼貌无指责，列明 {{金额}}/{{发票号}}/{{截止日}}，≤150 字。',
      optimized_strict: `任务：撰写一封面向企业客户的二次催款邮件（已逾期 14 天）。
账单信息：客户 {{客户名}} | 金额 {{金额}} | 发票号 {{发票号}} | 原到期日 {{原到期日}} | 新截止日 {{新截止日}}

约束条件：
- 策略为「礼貌客观 + 节点明确」：不使用指责/讽刺措辞，也不使用“麻烦抽空看看”等弱化词。
- 严禁擅自虚构滞纳金比例、停服条款或律师函威胁。
- 省略寒暄背景与多版本说明，直接输出可发送成稿。

输出格式：
- 主题行（含发票号与“逾期付款确认”）
- 正文（≤ 160 字，分 3 短段：逾期事实 → 金额/日期/付款方式占位 → 请于 {{新截止日}} 前确认打款时间）`,
    },
  },
];
