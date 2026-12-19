# PromptLint

[English](./README.md) | **简体中文**

> 像 ESLint 一样诊断 AI 提示词：挑毛病、脱水去噪、补全边界约束与行内 Diff 对比。

纯前端、零后端依赖，**不提供也不强求 API Key**。默认内置 **中英双语原生规则引擎（免 Key）**，打开即可完成实时静态检测、一键 `--fix` 原地修复、双版本编译与 Diff 对比，还能一键打包给免费的网页版 AI；有自己的 OpenAI 兼容 Key（或本地 Ollama）时，也可随时切换 **BYOK 模式** 解锁深度语义重构与多模型对比。

---

## 双模式架构

| 模式 | API Key | 成本 | 包含能力 |
| --- | --- | --- | --- |
| **原生引擎（默认）** | 无需填写 | ¥0 | 45+ 中英文静态规则、6 类逻辑冲突检测、代码块自动屏蔽、单项/一键 `eslint --fix` 修复、约束积木、按意图编译精简版与严谨版、行内/并排 Diff、**打包给网页 AI**。 |
| **自有 API Key（可选）** | 自备（本地 Ollama 免填） | 直连服务商 | 深度语义 LLM 重构、连接测试、`response_format` 400 自动降级重试、JSON 容错解析、多模型并发对比。 |

## 核心功能

- **完整中英双语（`中文` / `EN`）**：顶部一键切换语言（写入 `localStorage`），界面、演示样例、诊断原因、修复补丁、编译器输出与导出报告全部双语化；原生引擎还会**自动识别 Prompt 本身的语言**，不会在中英文混用时串语言。
- **6 大专属场景 & 双语样例**：覆盖 `通用`、`代码`、`Agent`（防 Prompt 注入隔离、工具失败兜底与 JSON 协议）、`分析`、`写作` 与 `学术`（禁编文献/DOI、去绝对化夸张措辞）；每个场景均配备中英双语基准样例。
- **清爽高质感工作台 UI**：深色曜石 / 浅色画廊白双主题，圆形清晰度仪表盘 + 右侧一体式 **`问题 | 精简版 | 严谨版 | Diff`** 标签检查器（首屏即可完整查看），并折叠收纳约束积木减少视觉干扰。
- **实时静态检查 & 一键 `--fix`**：
  - 检测模糊词、虚构年限人设、情绪口令、客套寒暄、6 类逻辑冲突（篇幅 / 语气 / 输出范围 / 受众 / 严谨度 / 格式）、写作缺受众、长句未分段、缺少格式与防幻觉约束。
  - 自动跳过 Markdown ```` ``` ```` 代码块，避免误报代码内容。
  - 单项修复或一键全部修复后实时涨分，同时保留修复前原文到 `Diff` 视图供核对。
- **约束与格式积木**：一键追加/移除 `禁编造`、`禁客套`、`仅据原文`、`最小改动`、`分点列表`、`表格输出`、`JSON`、`限 200 字`。
- **占位符保护**：自动识别并校验 `{{var}}`、`{var}`、`<tag>`、`[占位符]`，若新版本丢失变量立即提示。
- **多模型横向对比 & 历史导出**：支持保存多个配置档与原生基线并发对比；最近 10 次记录保存在本机浏览器，支持一键导出 Markdown 诊断报告。

## 支持的 BYOK 预设端点

| 提供商 | Base URL | 默认模型示例 | 需要 API Key |
| --- | --- | --- | --- |
| DeepSeek | `https://api.deepseek.com/v1` | `deepseek-chat` | 是 |
| OpenAI | `https://api.openai.com/v1` | `gpt-4o-mini` | 是 |
| Gemini（OpenAI 兼容） | `https://generativelanguage.googleapis.com/v1beta/openai` | `gemini-2.5-flash` | 是 |
| OpenRouter | `https://openrouter.ai/api/v1` | `openai/gpt-4o-mini` | 是 |
| 硅基流动 | `https://api.siliconflow.cn/v1` | `Qwen/Qwen2.5-72B-Instruct` | 是 |
| Ollama（本地） | `http://localhost:11434/v1` | `qwen2.5:7b` | 否 |

> **隐私说明**：所有 API Key、配置档、历史、主题与语言设置均仅保存在浏览器 `localStorage`，请求直连你配置的端点，无中转后端。本地 Ollama 若遇跨域限制，请设置 `OLLAMA_ORIGINS=*` 后重启。

## 技术栈

- React 18 + TypeScript (Strict) + Vite 6
- Tailwind CSS 3（RGB CSS 变量石墨 / 暖纸主题系统）
- `lucide-react` & `diff` v9（`diffWordsWithSpace` / `diffChars`）
- `vitest` v5 单元测试

## 本地运行

```bash
npm install
npm run dev      # 启动开发服务器 (http://localhost:5173)
npm test         # 运行单元测试
npm run build    # TypeScript 检查 + 生产构建 (dist/)
```

## 部署（GitHub Pages / Vercel）

已配置 `base: './'` 相对路径，可直接导入 Vercel / Netlify / GitHub Pages。如需 GitHub Pages 自动部署，将 [`docs/github-pages-workflow.yml.example`](./docs/github-pages-workflow.yml.example) 复制为 `.github/workflows/deploy.yml` 并推送至 `main`，随后在 `Settings → Pages` 中选择 **GitHub Actions**。

## License

[MIT](./LICENSE)
