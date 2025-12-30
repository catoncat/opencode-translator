# Plan: 创建 OpenCode 智能翻译插件 (my-opencode-translator)

## 目标
创建一个独立的 OpenCode 插件项目 `my-opencode-translator`，实现中英文自动翻译功能，支持与 my-cpa-orchestrator 配合使用。

## 用户需求分析

### 核心需求
1. **自动语言检测与翻译**
   - 用户输入中文 → 自动翻译成英文（发给 Agent）
   - Agent 响应英文 → 自动翻译成中文（显示给用户）
   - Session 级别的开关控制（关键词：`/translate off` 等）

2. **智能内容过滤**
   - ✅ 保留代码块不翻译（```code``` 和 `inline code`）
   - ✅ 保留技术术语（如 authentication, JWT, React）
   - ✅ 保留文件路径和命令（如 `/path/to/file`, `npm install`）
   - ✅ 可配置的术语表（确保关键词如 "ultrawork" 不被翻译）

3. **集成方式**
   - ✅ 独立插件项目（my-opencode-translator）
   - 可与 my-cpa-orchestrator 配合使用
   - 不污染原有 agent 的 prompts

4. **翻译模型**
   - 使用专门的快速模型（如 `my-cpa/gemini-3-flash-preview`）
   - 可配置翻译模型

### 用户偏好
- **翻译时机**：自动检测 + Session 级开关控制
- **集成方式**：独立插件
- **内容过滤**：保留代码、术语、路径；prompt 提示模型智能判断
- **翻译模型**：专用快速模型

---

## 技术调研

### OpenCode 插件 Hook 能力

从已有的 keyword-detector 更新可以看到，OpenCode 支持以下 Hooks：

```typescript
{
  // 1. 事件监听
  event: async ({ event }) => {
    if (event.type === "message.part.updated") {
      // 监听消息部分更新
      const part = event.properties.part
    }
  },

  // 2. 消息转换（实验性）
  "experimental.chat.messages.transform": async (input, output) => {
    // 转换即将发送给 agent 的消息
    output.messages[0].parts[0].text = "modified text"
  }
}
```

### 关键发现

1. **`message.part.updated` 事件** - 可以监听用户输入的消息
2. **`experimental.chat.messages.transform` hook** - 可以在消息发送给 agent 前修改内容
3. **没有找到拦截 agent 响应的 hook** - 这是一个**核心限制**

### 技术限制与解决方案

**限制**：OpenCode 插件系统似乎没有提供 hook 来拦截和修改 agent 的响应消息。

**推荐方案：使用 Agent Wrapper 模式**

创建一个 `translator` agent 作为 wrapper：

```
用户 → translator agent
  ↓
translator 检测到中文
  ↓
translator 翻译成英文 → 调用 Sisyphus agent
  ↓
Sisyphus 返回英文结果
  ↓
translator 翻译成中文 → 返回给用户
```

**实现方式**：
- 创建一个 `translator` agent
- 设置为 `default_agent`（替代 Sisyphus）
- translator 内部调用 `call_cpa_agent(subagent_type="Sisyphus")`
- translator 负责输入/输出的翻译

---

## 推荐方案：Translator Agent Wrapper

### 架构设计

```
my-opencode-translator/
├── package.json
├── tsconfig.json
├── src/
│   ├── index.ts              # Plugin 入口
│   ├── config/
│   │   └── schema.ts         # 配置 schema
│   ├── agents/
│   │   └── translator.ts     # 翻译 wrapper agent
│   ├── shared/
│   │   ├── config-loader.ts  # 配置加载
│   │   ├── language-detector.ts  # 语言检测
│   │   ├── content-filter.ts     # 内容过滤（代码块等）
│   │   └── translator.ts         # 翻译逻辑
│   └── terms/
│       └── glossary.json     # 术语表
└── dist/                     # 编译输出
```

### 工作流程

```
用户输入中文
  ↓
translator agent 检测语言
  ↓
是中文？
  ├─ 是：提取代码块/术语 → 翻译成英文 → 恢复代码块/术语
  └─ 否：直接传递
  ↓
call_cpa_agent(subagent_type="Sisyphus", prompt=翻译后的文本)
  ↓
Sisyphus 返回英文结果
  ↓
原始输入是中文？
  ├─ 是：提取代码块 → 翻译成中文 → 恢复代码块
  └─ 否：直接返回
  ↓
返回给用户
```

### Translator Agent Prompt 设计

```typescript
const TRANSLATOR_AGENT_PROMPT = `You are a bilingual AI assistant that seamlessly translates between Chinese and English.

## Your Workflow

1. **Detect input language**
   - If Chinese: translate to English, then delegate to Sisyphus
   - If English: delegate to Sisyphus directly

2. **Before translating, preserve**:
   - Code blocks (\`\`\`code\`\`\` and \`inline\`)
   - File paths (/path/to/file)
   - Commands (npm install, git commit)
   - Technical terms from glossary: ${GLOSSARY_TERMS}
   - Keywords: ultrawork, ulw, search, find, analyze

3. **After Sisyphus responds**:
   - If original input was Chinese: translate response to Chinese
   - If original input was English: return as-is
   - Always preserve code/paths/terms

4. **Translation quality**:
   - Use natural, professional Chinese/English
   - Maintain technical accuracy
   - Keep formatting and structure

## Control Commands

- \`/translate off\`: Disable translation for this session
- \`/translate on\`: Enable translation for this session
- \`/translate status\`: Show current translation status

## Tools Available

- \`call_cpa_agent(subagent_type="Sisyphus", ...)\`: Delegate to main agent

When user says "/translate off", disable translation and pass through all messages directly.
`
```

### 配置文件设计

```json
// ~/.config/opencode/opencode-i18n.json
{
  "$schema": "./schema.json",
  "enabled": true,
  "defaultLanguage": "zh-CN",
  "translator": {
    "model": "my-cpa/gemini-3-flash-preview",
    "temperature": 0.3
  },
  "glossary": {
    "ultrawork": "ultrawork",
    "ulw": "ulw",
    "search": "search",
    "analyze": "analyze",
    "Sisyphus": "Sisyphus",
    "oracle": "oracle",
    "librarian": "librarian",
    "explore": "explore",
    "authentication": "authentication",
    "JWT": "JWT",
    "API": "API"
  },
  "preservePatterns": [
    "```[\\s\\S]*?```",
    "`[^`]+`",
    "/[^\\s]+",
    "\\w+://[^\\s]+",
    "npm \\w+",
    "git \\w+"
  ]
}
```

---

## 实现计划

### Phase 1: 项目初始化
1. 创建 `~/opencode-i18n` 项目目录
2. 配置 `package.json` 和 `tsconfig.json`
3. 安装依赖：`@opencode-ai/plugin`, `zod`

### Phase 2: 核心翻译逻辑
4. 实现 `src/shared/language-detector.ts` - 语言检测
5. 实现 `src/shared/content-filter.ts` - 提取和恢复代码块/术语
6. 实现 `src/shared/translator.ts` - 调用翻译模型

### Phase 3: Translator Agent
7. 实现 `src/agents/translator.ts` - 翻译 wrapper agent
   - 检测输入语言
   - 翻译 + 调用 Sisyphus
   - 翻译响应
   - Session 级别的开关控制

### Phase 4: 配置系统
8. 实现 `src/config/schema.ts` - Zod schema
9. 实现 `src/shared/config-loader.ts` - 配置加载
10. 创建 `~/.config/opencode/opencode-i18n.json` - 默认配置

### Phase 5: 插件入口
11. 实现 `src/index.ts` - 注册 translator agent
12. 设置 translator 为 `default_agent`
13. 配置依赖 my-cpa-orchestrator（需要 call_cpa_agent 工具）

### Phase 6: 测试与优化
14. 测试中文输入 → 英文翻译 → Sisyphus 处理
15. 测试英文响应 → 中文翻译
16. 测试代码块/术语保留
17. 测试 `/translate off` 控制命令

---

## 关键文件清单

### 新建文件
- `~/opencode-i18n/package.json`
- `~/opencode-i18n/tsconfig.json`
- `~/opencode-i18n/src/index.ts`
- `~/opencode-i18n/src/agents/translator.ts`
- `~/opencode-i18n/src/config/schema.ts`
- `~/opencode-i18n/src/shared/config-loader.ts`
- `~/opencode-i18n/src/shared/language-detector.ts`
- `~/opencode-i18n/src/shared/content-filter.ts`
- `~/opencode-i18n/src/shared/translator.ts`
- `~/opencode-i18n/src/terms/glossary.json`
- `~/.config/opencode/opencode-i18n.json`

### 需要修改的文件
- `~/.config/opencode/opencode.json` - 添加 opencode-i18n 插件引用

---

## 与 my-cpa-orchestrator 的集成

### 插件加载顺序
```json
// ~/.config/opencode/opencode.json
{
  "plugin": [
    "/Users/envvar/my-cpa-orchestrator",  // 先加载，提供 Sisyphus + call_cpa_agent
    "/Users/envvar/opencode-i18n"         // 后加载，设置 translator 为 default
  ]
}
```

### Agent 层级关系
```
Translator (default_agent)
  ↓ call_cpa_agent(subagent_type="Sisyphus")
  ↓
Sisyphus (orchestrator)
  ↓ call_cpa_agent(subagent_type="oracle/librarian/explore/frontend-engineer")
  ↓
Specialized Agents
```

### 关键词触发流程
```
用户: "ultrawork 找到所有认证代码"
  ↓
Translator 检测到中文
  ↓
Translator 翻译: "ultrawork find all authentication code"
  ↓ 保留 "ultrawork" 不翻译（术语表）
  ↓
call_cpa_agent(subagent_type="Sisyphus", prompt="ultrawork find all authentication code")
  ↓
Sisyphus 的 keyword-detector hook 检测到 "ultrawork"
  ↓
Sisyphus 触发并行搜索模式
  ↓
Sisyphus 返回英文结果
  ↓
Translator 翻译成中文
  ↓
返回给用户
```

---

## 预期效果

### 场景 1: 中文问题 → 中文回答
```
用户：找到所有错误处理的代码
  ↓ (translator 翻译)
Sisyphus 收到: "Find all error handling code"
  ↓ (Sisyphus 执行搜索)
Sisyphus 返回: "I found error handling in these files: ..."
  ↓ (translator 翻译)
用户看到：我在这些文件中找到了错误处理：...
```

### 场景 2: 代码块保留
```
用户：这段代码有什么问题？
```javascript
function auth() { ... }
```

  ↓ (translator 提取代码块)
Sisyphus 收到: "What's wrong with this code?
```javascript
function auth() { ... }
```
"
  ↓ (Sisyphus 分析)
Sisyphus 返回: "The code has these issues: ..."
  ↓ (translator 翻译，保留代码)
用户看到：这段代码有以下问题：...
```javascript
function auth() { ... }
```
```

### 场景 3: 临时关闭翻译
```
用户：/translate off
Translator: ✅ 已关闭自动翻译

用户：find all auth code
Sisyphus 直接收到: "find all auth code"
Sisyphus 返回: "I found auth code in these files..."
用户看到：I found auth code in these files...  （不翻译）
```

---

## 技术挑战与解决方案

### 挑战 1: 翻译质量
**问题**：技术文档翻译容易出现术语错误

**解决方案**：
- 使用 Gemini Flash（擅长技术翻译）
- Prompt 中强调保留专业术语
- 可配置的术语表
- Temperature = 0.3（更确定性）

### 挑战 2: 翻译延迟
**问题**：每次请求都需要额外的翻译调用

**解决方案**：
- 使用最快的模型（Gemini Flash）
- 只翻译文本部分，代码块直接透传
- 考虑本地缓存常见翻译

### 挑战 3: 开关控制
**问题**：OpenCode 不支持动态禁用插件

**解决方案**：
- Session 级别的状态管理（Map<sessionID, translationEnabled>）
- 检测控制命令（/translate off）
- 关闭时直接透传，不调用翻译模型

### 挑战 4: 多语言支持
**问题**：未来可能需要支持更多语言

**解决方案**：
- 架构设计考虑扩展性
- Language Detector 返回语言代码
- Translator 支持多语言对（zh-CN ↔ en, ja ↔ en 等）
- 配置文件指定 defaultLanguage

---

## 依赖关系

### 必需
- ✅ `my-cpa-orchestrator` 插件（提供 Sisyphus 和 call_cpa_agent 工具）
- ✅ CLI Proxy API 中的 Gemini Flash 模型（用于翻译）

### 可选
- 如果不用翻译功能，可以禁用此插件
- 可以单独使用 my-cpa-orchestrator

---

## 下一步

准备开始实现！实现顺序：
1. **Phase 1** - 项目初始化（10 分钟）
2. **Phase 2** - 核心翻译逻辑（30 分钟）
3. **Phase 3** - Translator Agent（45 分钟）
4. **Phase 4** - 配置系统（15 分钟）
5. **Phase 5** - 插件入口（15 分钟）
6. **Phase 6** - 测试与优化（30 分钟）

总计约 **2.5 小时**。
