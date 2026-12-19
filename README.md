# PromptLint

> 像 ESLint 一样对 AI 提示词进行静态诊断、脱水去噪、补全边界约束与行内 Diff 对比。

纯前端、零后端依赖、默认深色开发者工具风格的 Prompt 编译器。打开即用，无需 API Key 即可体验 4 个典型反面教材样例与本地静态规则引擎；接入任意 OpenAI 兼容端点（BYOK）即可解锁深度语义诊断与多模型横向对比。

## 核心功能

- **零门槛即开即用**：内置 4 个典型反面教材样例（通用口语化提问 / 代码调试求助 / 长文报告分析 / 商务催款邮件），点击即可加载完整诊断评分、Issues 卡片、双版本重构与 Diff 高亮。
- **毫秒级本地静态预检（Lint）**：输入时实时检测中文/英文模糊词、冗余专家人设、客套寒暄、逻辑冲突（如“简短 ↔ 完整详尽”、“客气 ↔ 强硬”）、缺失输出格式与缺失防幻觉约束；点击芯片可直接选中原文对应片段。
- **本地离线快检模式**：不填 API Key 也能点击「本地快检」对任意自定义 Prompt 执行去噪与结构化约束补全（UI 明确标注结果来源：`演示预设` / `本地静态规则` / `AI 模型诊断`）。
- **双版本高密度重构**：
  - `精简重构版`：最大化删除废话噪音，保留全部核心意图与变量占位符（如 `{{var}}`、`[粘贴代码]`）。
  - `严谨约束版`：补全目标、负面边界、防幻觉/防迎合要求与可校验输出格式。
- **多维度 Diff 对比**：支持 `词级 (diffWordsWithSpace)` / `字符级 (diffChars)` 与 `行内统一 / 左右并排` 切换，直观展示 **原字符数 vs 优化后字符数**、**精简百分比** 及 **预估 Token 变化**，并自动校验占位符是否完整保留。
- **BYOK 多端点兼容**：遵循 OpenAI Chat Completions 标准格式，内置 DeepSeek、OpenAI、Gemini（OpenAI 兼容）、OpenRouter、硅基流动与免 Key 的本地 Ollama 一键预设；支持连接测试、`response_format` 400 自动降级重试、取消请求与 JSON 容错解析。
- **多模型横向对比**：支持保存多个配置档（Profiles）或输入同端点多个模型 ID，并发对比评分、耗时、精简率与精简版输出，一键采用任意结果。
- **历史记录与导出报告**：最近 10 条诊断自动保存在 `localStorage`；支持「回填重测」验证优化后评分提升，以及一键复制/下载 Markdown 诊断报告。
- **深浅色主题切换**：默认 Linear/Vercel 风格深色模式，支持一键切换浅色模式。

## 技术栈

- React 18 + TypeScript (Strict) + Vite 6
- Tailwind CSS 3 (CSS Variables 主题系统)
- `lucide-react` 图标库
- `diff` (`diffWordsWithSpace` / `diffChars`)
- `vitest` 单元测试

## 本地运行

```bash
npm install
npm run dev      # 启动开发服务器 (http://localhost:5173)
npm test         # 运行核心规则与 JSON 解析单元测试
npm run build    # TypeScript 类型检查 + 生产构建 (dist/)
```

## 目录结构

```text
src/
├── components/
│   ├── Header.tsx           # 品牌标题、演示样例快捷切换、多模型对比、历史、设置、主题切换
│   ├── InputPanel.tsx       # 原始 Prompt 输入、场景选择、字符/Token 统计、本地实时预检
│   ├── DiagnosisPanel.tsx   # 评分圆环、来源徽章、可过滤 Issues 卡片列表
│   ├── OutputPanel.tsx      # 精简版 / 严谨版 / Diff 对比视图、占位符校验、复制与导出 MD
│   ├── SettingsModal.tsx    # Base URL / API Key / Model 配置、预设端点、连接测试与配置档
│   ├── HistoryDrawer.tsx    # 最近 10 条诊断历史抽屉
│   ├── CompareModal.tsx     # 多模型 / 本地基线并发横向对比
│   └── Toast.tsx            # 全局提示与原始错误信息横幅
├── core/
│   ├── types.ts             # 全部 TypeScript 类型与标签配色元数据
│   ├── tokens.ts            # CJK 感知 Token 估算与占位符提取
│   ├── rules.ts             # 本地正则预检规则、冲突检测与实时评分
│   ├── localAnalyzer.ts     # 纯本地离线静态诊断与重构引擎
│   ├── prompts.ts           # 按场景动态注入的 PromptLint System Prompt
│   ├── llm.ts               # OpenAI 兼容请求封装、自动降级与 JSON 容错解析
│   ├── diff.ts              # 词级/字符级 Diff 与精简指标计算
│   ├── examples.ts          # 4 个内置反面教材样例与预设结果
│   ├── storage.ts           # localStorage 安全持久化
│   ├── export.ts            # Markdown 诊断报告生成与下载
│   └── core.test.ts         # Vitest 核心单元测试
├── App.tsx
├── index.css
└── main.tsx
```

## 预设兼容端点

| 提供商 | Base URL | 默认模型示例 | 需要 API Key |
| --- | --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | 是 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 是 |
| Gemini (OpenAI 兼容) | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | 是 |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | 是 |
| 硅基流动 | `https://api.siliconflow.cn/v1` | `Qwen/Qwen2.5-72B-Instruct` | 是 |
| Ollama (本地) | `http://localhost:11434/v1` | `qwen2.5:7b` | 否 |

> **隐私说明**：所有 API Key 与历史记录仅存储在当前浏览器的 `localStorage` 中，请求直接从浏览器发往你配置的端点，无任何中转后端。本地 Ollama 若遇到跨域拦截，请设置环境变量 `OLLAMA_ORIGINS=*` 后重启。

## 部署到 GitHub Pages

项目已配置 `base: './'` 相对路径，可直接部署到 Vercel / Netlify / GitHub Pages。

若使用 GitHub Pages 自动部署，将 [`docs/github-pages-workflow.yml.example`](./docs/github-pages-workflow.yml.example) 复制为 `.github/workflows/deploy.yml` 并推送到 `main`，随后在仓库 `Settings → Pages → Build and deployment` 中选择 **GitHub Actions** 即可自动构建并上线。

## License

[MIT](./LICENSE)
