# AI Docs 内容审查工具 - 技术实现方案

## 1. 技术栈选型

### 前端 (Frontend)
*   **框架**: React 18 (TypeScript)
*   **样式**: Vanilla CSS / CSS Modules (遵循简洁、高性能原则)
*   **编辑器/展示**: 
    *   `react-markdown`: 渲染 AI 输出。
    *   自定义高亮渲染组件：用于在左侧原文中标记 AI 发现的问题。
*   **通信**: Server-Sent Events (SSE) 实现流式输出。

### 后端 (Backend)
*   **语言**: Python 3.10+
*   **框架**: FastAPI (异步处理，原生支持流式响应)
*   **文档处理**: 
    *   `python-docx`: 解析和提取 Word 文档内容及其位置信息（段落索引）。
*   **AI 集成**: 
    *   `openai` SDK (DeepSeek API 兼容 OpenAI 格式)。
    *   Prompt 管理：使用系统提示词引导 DeepSeek 输出结构化的审查结果（包含思考过程和定位 ID）。

## 2. 核心算法流程

### 2.1 文档分片与索引
为了实现“一一对应”，在解析阶段为每个段落/表格分配唯一 ID：
1. 解析 Word，生成 `List[{id: string, text: string, type: 'paragraph' | 'table'}]`。
2. 将此结构化的 JSON 作为上下文输入给 LLM。

### 2.2 Prompt 策略 (DeepSeek)
*   **System Prompt**: 设定角色为“资深文档审查专家”，要求输出格式包含 `<think>` 标签（思考过程）和 `[ref: id]` 标签（引用原文位置）。
*   **结构化输出**: 要求 AI 按照 `{"type": "issue", "id": "...", "content": "...", "severity": "..."}` 的格式输出审查条目，或者通过正则表达式从流中实时提取。

### 2.3 流式解析架构
1. 用户上传文件 -> 后端存储并解析 -> 返回文档结构给前端。
2. 用户发送指令 -> 后端调用 DeepSeek API (stream=True)。
3. 后端在流中捕获 `<think>` 标签内容转发给前端“思考区”。
4. 后端捕获正式结果内容转发给前端“结果区”。

## 3. 对应关系实现方案
*   **数据结构**: AI 输出的每个条目 must 关联一个 `paragraph_id`。
*   **前端交互**:
    *   左侧原文通过 ID 渲染 `id` 属性。
    *   点击右侧条目，触发 `element.scrollIntoView()` 并在左侧添加高亮 CSS 类。

## 4. 接口设计
*   `POST /api/upload`: 上传文档，返回文档内容及 ID 列表。
*   `POST /api/review`: 发起审查任务，SSE 返回流式数据。
    *   数据流格式：`data: {"type": "thought" | "result" | "done", "content": "..."}`
