import type { ExampleSample } from './types';

export const EXAMPLE_SAMPLES: ExampleSample[] = [
  {
    id: 'ai-essay',
    title: { zh: '专栏文章', en: 'AI Essay' },
    tag: { zh: '专栏', en: 'Essay' },
    mode: 'article',
    input: {
      zh: '在当今瞬息万变的数字化时代，人工智能正以前所未有的速度深刻改变着我们的工作方式。值得注意的是，工具的普及不仅带来了效率的提升，更重要的是重塑了人们思考的边界。不可否认的是，许多人依然对这一趋势抱有疑虑，但事实证明，学会与工具协作才是关键。总而言之，拥抱变化、保持好奇心，才能在这场时代浪潮中立于不败之地。希望这篇文章对你有所帮助！',
      en: "In today's fast-paced digital landscape, artificial intelligence is rapidly reshaping how we work. It is worth noting that these tools aren't just boosting efficiency — they are fundamentally changing how we think. Needless to say, many people remain skeptical. Moreover, learning to work alongside them has become crucial. In conclusion, staying curious and adaptable is the key to navigating this ever-evolving realm. I hope this helps!",
    },
    result: {
      zh: {
        score: 26,
        summary: '开篇与收尾套话密集，过渡水词连发，像标准 AI 作文模板。',
        issues: [
          { type: 'throat_clearing', quote: '在当今瞬息万变的数字化时代，', reason: '典型清嗓子开场，删去后第一句更有力。', suggestion: '直接从“人工智能正改变工作方式”起句。', ruleId: 'filler-zh' },
          { type: 'buzzword', quote: '前所未有', reason: '空洞夸张大词，没有信息量。', suggestion: '直接删去或用具体数字说明。', ruleId: 'buzzword-hype-zh' },
          { type: 'throat_clearing', quote: '值得注意的是，', reason: '冗余提示词，打断阅读节奏。', suggestion: '删去，直接说内容。', ruleId: 'filler-zh' },
          { type: 'ai_framing', quote: '总而言之，', reason: '八股总结转场词。', suggestion: '直接陈述结尾判断。', ruleId: 'framing-summary-zh' },
          { type: 'ai_framing', quote: '希望这篇文章对你有所帮助！', reason: '助手客服式尾缀。', suggestion: '直接删掉。', ruleId: 'framing-close-zh' },
        ],
        optimized_clean:
          '人工智能正改变我们的工作方式。工具普及不只是拉高了效率，也改变了我们思考问题的边界。许多人对这个趋势仍有顾虑，但先学会和工具配合的人往往走得更稳。保持好奇、愿意调整做法，比盲目焦虑更有用。',
        optimized_light:
          '人工智能正改变着我们的工作方式。工具的普及不仅带来了效率的提升，也重塑了人们思考的边界。许多人依然对这一趋势抱有疑虑，但学会与工具协作才是关键。拥抱变化、保持好奇心，才能在这场变化中站稳脚跟。',
      },
      en: {
        score: 24,
        summary: 'Heavy chatbot framing, clichés (“landscape / realm / ever-evolving”), and filler transitions.',
        issues: [
          { type: 'throat_clearing', quote: "In today's fast-paced digital landscape,", reason: 'Textbook throat-clearing opener.', suggestion: 'Open straight with your point.', ruleId: 'filler-en' },
          { type: 'throat_clearing', quote: 'It is worth noting that', reason: 'Empty scaffolding that delays the verb.', suggestion: 'Cut it.', ruleId: 'filler-en' },
          { type: 'buzzword', quote: 'ever-evolving realm', reason: 'Peak AI cliché phrasing.', suggestion: 'Replace with plain words or delete.', ruleId: 'buzzword-en' },
          { type: 'ai_framing', quote: 'I hope this helps!', reason: 'Chatbot sign-off in essay prose.', suggestion: 'Delete completely.', ruleId: 'framing-close-en' },
        ],
        optimized_clean:
          'AI is changing how we work. These tools do more than speed things up; they shift how we think through problems. Plenty of people remain skeptical, yet learning to work alongside them matters most. Staying curious and adaptable beats worrying from the sidelines.',
        optimized_light:
          'Artificial intelligence is reshaping how we work. These tools boost efficiency and change how we think. Many people remain skeptical, and learning to work alongside them matters most. Staying curious and adaptable helps you keep up.',
      },
    },
  },
  {
    id: 'corp-report',
    title: { zh: '职场汇报', en: 'Corp Brief' },
    tag: { zh: '汇报', en: 'Brief' },
    mode: 'report',
    input: {
      zh: '本季度我们以用户增长为抓手，深度赋能一线运营团队，打通了获客到转化的全链路闭环。通过精细化颗粒度管理和跨部门高效对齐，成功实现降本增效 18%。下一步，我们将持续深耕核心生态，打出组合拳。',
      en: 'This quarter, we leveraged cross-functional synergy to build a robust end-to-end solution, seamlessly elevating operational efficiency by 18%. Moving forward, we will continue to utilize our holistic approach to unlock full potential and foster a vibrant ecosystem.',
    },
    result: {
      zh: {
        score: 28,
        summary: '职场黑话密度极高，只剩一个真数字“18%”被埋在口号里。',
        issues: [
          { type: 'buzzword', quote: '抓手', reason: '抽象黑话，看不出具体动作。', suggestion: '换成“切入点”或直接写实际项目。', ruleId: 'buzzword-corp-zh' },
          { type: 'buzzword', quote: '赋能', reason: '高频空洞动词。', suggestion: '改为“帮助 / 支持”。', ruleId: 'buzzword-corp-zh' },
          { type: 'buzzword', quote: '闭环', reason: '套话，不如直说流程完整。', suggestion: '改为“完整流程”。', ruleId: 'buzzword-corp-zh' },
          { type: 'buzzword', quote: '颗粒度 / 对齐 / 降本增效 / 组合拳', reason: '堆叠黑话导致汇报空洞。', suggestion: '用日常语言直说省了多少成本、怎么配合。', ruleId: 'buzzword-corp-zh' },
        ],
        optimized_clean:
          '本季度围绕用户增长支持一线运营，打通了从获客到转化的完整流程。通过把执行细节盯紧、跨部门确认一致，整体成本降下来了，效率提升了 18%。下季度继续做好核心业务和配套动作。',
        optimized_light:
          '本季度我们围绕用户增长帮助一线运营团队，打通了获客到转化的完整流程。通过细化管理和跨部门确认一致，实现了省钱提效 18%。下一步将继续专注核心业务并推进配套措施。',
      },
      en: {
        score: 26,
        summary: 'Wall-to-wall corporate buzzwords burying the single concrete metric (18%).',
        issues: [
          { type: 'buzzword', quote: 'leveraged / synergy / robust / seamlessly', reason: 'Inflated filler jargon hiding real work.', suggestion: 'Replace with plain verbs: worked together, reliable, smoothly.', ruleId: 'buzzword-en' },
          { type: 'throat_clearing', quote: 'Moving forward,', reason: 'Corporate throat-clearing.', suggestion: 'Start directly with “Next quarter”.', ruleId: 'filler-en' },
          { type: 'buzzword', quote: 'unlock full potential / vibrant ecosystem', reason: 'Empty slogan with zero measurable outcome.', suggestion: 'Cut or state the concrete target.', ruleId: 'buzzword-en' },
        ],
        optimized_clean:
          'This quarter our teams worked together to finish a reliable end-to-end flow, cutting delays and raising efficiency by 18%. Next quarter we will keep simplifying that core process across the team.',
        optimized_light:
          'This quarter we worked together to build a reliable end-to-end solution, lifting efficiency by 18%. Next, we will keep improving our workflow to build a healthier system.',
      },
    },
  },
  {
    id: 'robotic-email',
    title: { zh: '机械邮件', en: 'Stiff Email' },
    tag: { zh: '邮件', en: 'Email' },
    mode: 'email',
    input: {
      zh: '好的！当然可以，下面是一封为您生成的延期沟通邮件：张总您好，希望这封邮件一切安好。由于项目颗粒度对齐需要额外时间，交付将推迟至本周五（12月25日）。如有任何疑问，欢迎随时交流！希望这能帮到您，如果您还有其他问题请随时告诉我！',
      en: "Certainly! Here's a polite email for your delay update: I hope this email finds you well. Due to the fact that our team needs additional time in order to finalize QA, delivery will move to Friday, Dec 25. Please let me know if you have any other questions. I hope this helps!",
    },
    result: {
      zh: {
        score: 30,
        summary: '首尾夹带了 AI 生成痕迹与黑话，核心日期“12月25日”被套话淹没。',
        issues: [
          { type: 'ai_framing', quote: '好的！当然可以，下面是一封为您生成的延期沟通邮件：', reason: '直接复制忘删的 AI 开场白。', suggestion: '全部删去。', ruleId: 'framing-open-zh' },
          { type: 'buzzword', quote: '颗粒度对齐', reason: '对外邮件里显得生硬装腔。', suggestion: '直接写“细节确认”。', ruleId: 'buzzword-corp-zh' },
          { type: 'ai_framing', quote: '希望这能帮到您，如果您还有其他问题请随时告诉我！', reason: '典型聊天机器人尾缀。', suggestion: '直接删去。', ruleId: 'framing-close-zh' },
        ],
        optimized_clean:
          '张总您好，\n\n细节确认还需要一点时间，原定交付顺延到本周五（12月25日）。给您带来不便很抱歉，有疑问随时告诉我。',
        optimized_light:
          '张总您好，\n\n由于项目细节确认需要额外时间，交付将推迟至本周五（12月25日）。有问题随时联系我。',
      },
      en: {
        score: 29,
        summary: 'Leaked chatbot wrapper plus bloated phrasing burying the real date (Dec 25).',
        issues: [
          { type: 'ai_framing', quote: "Certainly! Here's a polite email...", reason: 'Leftover assistant intro.', suggestion: 'Delete it.', ruleId: 'framing-open-en' },
          { type: 'ai_framing', quote: 'I hope this email finds you well.', reason: 'Stiff cliché nobody says aloud.', suggestion: 'Open straight with the update.', ruleId: 'framing-open-en' },
          { type: 'throat_clearing', quote: 'Due to the fact that / in order to', reason: 'Wordy filler.', suggestion: 'Use “because” and “to”.', ruleId: 'filler-en' },
          { type: 'ai_framing', quote: 'I hope this helps!', reason: 'Chatbot closing.', suggestion: 'Remove it.', ruleId: 'framing-close-en' },
        ],
        optimized_clean:
          'Because we need extra time to finish QA, delivery is moving to Friday, Dec 25. Sorry for the slip — let me know if that affects your launch plan.',
        optimized_light:
          'Because our team needs extra time to finalize QA, delivery will move to Friday, Dec 25. Let me know if you have any questions.',
      },
    },
  },
  {
    id: 'cringe-social',
    title: { zh: '社媒文案', en: 'Hype Post' },
    tag: { zh: '社媒', en: 'Social' },
    mode: 'social',
    input: {
      zh: '家人们谁懂啊！✨🚀 今天必须分享这个颠覆性的效率神器！**核心亮点：** 不仅省时间，而且彻底重构你的工作流，简直是行业天花板！💡✅ 快来一起解锁无限可能吧！',
      en: "🚀 Game-changing discovery!! ✨ **Why it matters:** This cutting-edge tool seamlessly unlocks your full potential and elevates your workflow to the next level! 💡✅ Don't sleep on this revolutionary paradigm shift! 👉",
    },
    result: {
      zh: {
        score: 22,
        summary: '尬吹口号、Emoji 和加粗标签堆满屏，读者一眼就会划走。',
        issues: [
          { type: 'buzzword', quote: '家人们谁懂啊！', reason: '过度滥用的陈腐网感开场。', suggestion: '删去，直接说具体场景。', ruleId: 'buzzword-hype-zh' },
          { type: 'mechanical_structure', quote: '✨🚀 / 💡✅', reason: '装饰 Emoji 刷屏拉低信任感。', suggestion: '删去多余符号。', ruleId: 'mech-emoji-spam' },
          { type: 'mechanical_structure', quote: '**核心亮点：**', reason: '机械加粗标签。', suggestion: '去掉星号，融入自然句。', ruleId: 'mech-bold-label' },
          { type: 'buzzword', quote: '颠覆性 / 神器 / 天花板', reason: '浮夸大词缺乏说服力。', suggestion: '换成具体省了多久时间。', ruleId: 'buzzword-hype-zh' },
        ],
        optimized_clean:
          '今天用了一个很好用的效率工具，确实帮我省下了不少重复操作的时间，顺手推荐给有同样烦恼的人。',
        optimized_light:
          '今天分享这个效率工具。核心亮点：省时间，顺手也整理好了工作流。感兴趣可以试试。',
      },
      en: {
        score: 20,
        summary: 'Stock emoji spam, bold labels, and breathless AI hype read like a synthetic ad.',
        issues: [
          { type: 'mechanical_structure', quote: '🚀 ✨ 💡✅ 👉', reason: 'Emoji clutter screams automated post.', suggestion: 'Strip decorative emojis.', ruleId: 'mech-emoji-spam' },
          { type: 'mechanical_structure', quote: '**Why it matters:**', reason: 'Robotic listicle label.', suggestion: 'Weave into plain prose.', ruleId: 'mech-bold-label' },
          { type: 'buzzword', quote: 'Game-changing / cutting-edge / paradigm shift', reason: 'Overblown hype words with zero specifics.', suggestion: 'Say plainly what it saves or fixes.', ruleId: 'buzzword-en' },
        ],
        optimized_clean:
          'Tried a new workflow tool today that actually cut out a chunk of repetitive busywork. Worth a look if you run into the same bottleneck.',
        optimized_light:
          'Found a helpful workflow tool today. It makes everyday work smoother and saves real time without getting in the way.',
      },
    },
  },
  {
    id: 'fencesit-oped',
    title: { zh: '和稀泥评论', en: 'Hedged Op-Ed' },
    tag: { zh: '评论', en: 'Op-Ed' },
    mode: 'opinion',
    input: {
      zh: '远程办公到底好不好？这本身是一个非常复杂的话题，仁者见仁，智者见智。一方面它能节省通勤时间，另一方面沟通成本也会上升，各有各的利弊，视具体情况而定。',
      en: "Is remote work better? It's a complex, nuanced topic with no easy answer. On the one hand, it cuts commute time. On the other hand, spontaneous collaboration drops. There are both pros and cons to consider, and it ultimately depends on your specific situation.",
    },
    result: {
      zh: {
        score: 36,
        summary: '典型端水腔，说了半天等于没表态。',
        issues: [
          { type: 'hedging', quote: '这本身是一个非常复杂的话题，仁者见仁，智者见智。', reason: '万能废话，放进任何题目都成立。', suggestion: '删掉，直接切入真实取舍。', ruleId: 'hedge-zh' },
          { type: 'hedging', quote: '各有各的利弊，视具体情况而定。', reason: '无结论收尾，读者白读。', suggestion: '给出适用条件或明确判断。', ruleId: 'hedge-zh' },
        ],
        optimized_clean:
          '远程办公省下了通勤时间，但确实抬高了沟通成本。独立交付占大头的团队适合远程，高频碰撞的新业务更适合线下。',
        optimized_light:
          '远程办公到底好不好？它能节省通勤时间，但沟通成本也会上升，关键看团队协作方式。',
      },
      en: {
        score: 35,
        summary: 'Pure fence-sitting clichés that say nothing the reader does not already know.',
        issues: [
          { type: 'hedging', quote: "It's a complex, nuanced topic with no easy answer.", reason: 'Empty disclaimer that fits literally anything.', suggestion: 'Delete and lead with the real trade-off.', ruleId: 'hedge-en' },
          { type: 'hedging', quote: 'On the one hand / On the other hand', reason: 'Mechanical balanced template.', suggestion: 'Pair contrast directly in one clean sentence.', ruleId: 'hedge-en' },
          { type: 'hedging', quote: 'ultimately depends on your specific situation', reason: 'Zero-value hedge ending.', suggestion: 'Name which teams fit which mode.', ruleId: 'hedge-en' },
        ],
        optimized_clean:
          'Remote work kills the commute, but it taxes fast collaboration. Teams with mostly solo deliverables thrive remotely; early-stage crews figuring things out still move faster in the same room.',
        optimized_light:
          'Remote work cuts commute time, while spontaneous collaboration drops. Which one wins comes down to how tightly your team collaborates day to day.',
      },
    },
  },
  {
    id: 'chatty-reply',
    title: { zh: 'AI 长回复', en: 'Chatty Reply' },
    tag: { zh: '日常', en: 'Reply' },
    mode: 'casual',
    input: {
      zh: '好的！这是一个非常好的问题！下面我为你整理了建议：\n- **早点睡：** 尽量保证 7 小时睡眠。\n- **少刷手机：** 睡前半小时放下屏幕。\n- **多喝水：** 白天记得补水。\n希望这些建议对你有帮助！如果你还有其他问题请随时告诉我！',
      en: "Great question! That's a really insightful point. Here's what works best:\n- **Sleep early:** Aim for 7 hours each night.\n- **Less scrolling:** Put your phone away 30 minutes before bed.\n- **Hydrate:** Drink water throughout the day.\nI hope this helps! Let me know if you need anything else!",
    },
    result: {
      zh: {
        score: 34,
        summary: '有效信息不到 30 字，却包了一大圈客套和加粗项目符号。',
        issues: [
          { type: 'ai_framing', quote: '好的！这是一个非常好的问题！', reason: '无意义的讨好型开场。', suggestion: '删去。', ruleId: 'framing-open-zh' },
          { type: 'mechanical_structure', quote: '**早点睡：** / **少刷手机：** / **多喝水：**', reason: '三句简单建议没必要加粗拆列表。', suggestion: '合并成一句顺畅人话。', ruleId: 'mech-bold-label' },
          { type: 'ai_framing', quote: '希望这些建议对你有帮助！如果你还有其他问题请随时告诉我！', reason: '多余尾缀。', suggestion: '删去。', ruleId: 'framing-close-zh' },
        ],
        optimized_clean:
          '每天尽量睡够 7 小时，睡前半小时别看手机，白天记得多喝水。',
        optimized_light:
          '早点睡，尽量保证 7 小时睡眠。睡前半小时放下屏幕。白天记得补水。',
      },
      en: {
        score: 32,
        summary: 'Twenty words of actual advice wrapped in chatbot flattery and bold bullets.',
        issues: [
          { type: 'ai_framing', quote: "Great question! That's a really insightful point.", reason: 'Sycophantic assistant opener.', suggestion: 'Delete it.', ruleId: 'framing-open-en' },
          { type: 'mechanical_structure', quote: '**Sleep early:** / **Less scrolling:** / **Hydrate:**', reason: 'Over-formatted for three tiny tips.', suggestion: 'Combine into one relaxed sentence.', ruleId: 'mech-bold-label' },
          { type: 'ai_framing', quote: 'I hope this helps! Let me know if you need anything else!', reason: 'Robotic closer.', suggestion: 'Delete it.', ruleId: 'framing-close-en' },
        ],
        optimized_clean:
          'Aim for 7 hours of sleep, put your phone away 30 minutes before bed, and drink water during the day.',
        optimized_light:
          'Sleep early and aim for 7 hours each night. Put your phone away 30 minutes before bed. Drink water throughout the day.',
      },
    },
  },
];
