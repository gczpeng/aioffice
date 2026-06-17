# 06 · OCR / Excel / 文档解析设计

> AIOffice 统一智能办公平台　|　v1.0　|　2026-06-17
> 覆盖：PaddleOCR 部署、PP-Structure 版面/表格/发票结构化、PDF 处理、Excel 读写、统一 FileParser 接口。
> 对应需求 5「百度飞桨 OCR 用于 PDF/发票/图」、6「支持 Excel 内容提取和分析」。

## 1. 现状与问题

- 报销 `ocr_service.py` **100% mock**：`MOCK_OCR=True`（`constants.py:15`），`extract_text` 两个分支都走 `_mock_extract_text`（按文件名关键词返回硬编码文本），`:91` 仅 TODO 注释，无 `import paddleocr`。
- **不读真实文件内容**：`save_upload` 仅存盘，OCR 结果与文件无关；uploads 里有 `.pdf`/`.txt` 但 OCR 不解析。
- **无 PDF 解析**：无 pdfplumber/PyMuPDF/pdf2image 依赖。
- **无 Excel 能力**（报销模块）：全仓仅 expert 模块有 openpyxl；报销的发票明细（常以 Excel 提供）完全不支持。
- `llm_extract_service.py` 同样 mock，prompt 写好但未接。
- 文档审查 `document_parser.py` 仅 mammoth/docx，不提取批注/修订/样式。

## 2. 目标架构：统一 FileParser

所有"文件 → 结构化内容"都走一个统一入口，按类型分发，供 Agent 工具（`parse_file`/`extract_excel`）、知识库入库、报销流程复用。

```
FileParser.parse(path, *, want='text'|'structure'|'layout')
   ├─ .docx  → DocxParser   (mammoth 文本/HTML + python-docx 结构/章节/批注)
   ├─ .pdf   → PdfParser    (PyMuPDF 文本优先；扫描页 → 图 → OCR)
   ├─ .xlsx/.xls → ExcelParser (openpyxl：单元格/表头/多 sheet/公式值)
   ├─ .png/.jpg/... → ImageParser (PaddleOCR + PP-Structure)
   └─ .txt/.md/.csv → TextParser
```

返回统一中间结构：
```python
@dataclass
class ParsedDoc:
    text: str                       # 全文纯文本
    sections: list[Section]         # 章节树（title/path/anchor/text）— 用于 chunking 与引用
    tables: list[Table]             # 表格（行列数据）
    layout_blocks: list[Block] | None   # 版面块（PP-Structure：标题/段落/表格/图/印章）
    images: list[Image] | None
    meta: dict                      # 来源、页数、类型、解析方式
```

> 知识库 chunker（[05 §3.1](./05_knowledge_base.md)）直接消费 `sections`/`layout_blocks` 做切片。

## 3. PaddleOCR 部署

### 3.1 依赖
```text
paddlepaddle==3.0.*        # CPU 版；有 GPU 则 paddlepaddle-gpu
paddleocr==2.9.*
```
- 模型：PP-OCRv5（det + rec，中英文）+ PP-StructureV2（版面分析 + 表格识别）。
- 首次运行自动下载模型到本地缓存（离线部署需预下载）。

### 3.2 部署形态：独立 OCR 微服务（推荐）

PaddleOCR 模型加载慢、内存占用高，**不应每个请求重新加载**。两种形态：

**A. 独立常驻服务（推荐）**：单独一个 FastAPI/Flask 小服务（`ocr_service/`），启动时加载模型常驻内存，暴露 `POST /ocr {image|pdf, options}`。主应用通过 HTTP 调用。优点：隔离、可独立扩缩、CPU/GPU 机器分离、主应用不背 paddle 依赖体积。

**B. 进程内单例**：主 FastAPI 进程启动时 `PaddleOCR().load()`，全局单例复用。简单，但主进程内存与 paddle 版本耦合。适合小规模。

首版建议 A（独立服务），与主应用解耦。

### 3.3 能力分层

| 能力 | 用途 | 实现 |
|---|---|---|
| **文字识别（OCR）** | 任意图片/扫描页 → 文本 | `PaddleOCR(use_angle_cls=True, lang='ch')` → `[[box, text, score]]` |
| **版面分析（PP-Structure）** | 区分标题/段落/表格/图/印章，结构化 | `PPStructure(layout=True, table=True)` → 版面块 + 表格 HTML |
| **表格识别** | 发票/台账表格 → 结构化行列 | PP-Structure table → HTML/JSON |
| **发票结构化（可选增强）** | 增值税发票/车票字段定位 | 版面块 + 规则/小模型抽取关键字段；或飞桨 PP-Structure 的专用版式 |

### 3.4 PDF 处理
```
PdfParser.parse(path):
  doc = fitz.open(path)            # PyMuPDF
  for page in doc:
    text = page.get_text("text")
    if 文本过少（疑似扫描件）:
        pix = page.get_pixmap(dpi=200)
        result = ocr_service.ocr(pix.to_image())
        text, layout_blocks = from_ocr(result)
    else:
        sections = heuristics_from_text(text, page.fonts/sizes)   # 字号启发式切标题
  合并全文 + sections + 页码 anchor
```
- 优先直接抽文本（快、准）；扫描件/图片型 PDF 走 OCR。
- 保留页码/坐标 anchor，便于引用定位。

### 3.5 发票结构化（报销专用）

发票 ≠ 纯文本，需版式结构化：
```
ImageParser(发票).parse()  →  layout_blocks（标题/表格/印章/二维码区）
   ↓ 规则 + LLM 后处理
{
  "material_type": "invoice",
  "invoice_number": "...", "invoice_date": "...", "amount": ...,
  "seller_name": "...", "buyer_name": "...", "expense_item": "...",
  "items": [ {name, spec, qty, price, total}, ... ]   // 明细
}
```
- 版面分析定位关键字段区域 → OCR 文本 → 规则/正则提取（发票号、日期、金额、税号）。
- 明细表用 PP-Structure 表格识别 → 行列。
- 兜底/纠错：把版面文本 + 候选字段交给 LLM（`llm_extract_service` 接真实 LLM，见下）做字段抽取与置信度。

## 4. 接入报销链路（替换 mock）

改动最小化（探索结论：调用点签名无需变）：

- `ocr_service.py:88-92`：`MOCK_OCR=False` 时调用真实 FileParser/OCR（按扩展名分流：图片→PaddleOCR，pdf→PdfParser，xlsx→ExcelParser）。保留 `MOCK_OCR` 开关便于回退与测试。
- `llm_extract_service.py:79-85`：`MOCK_LLM=False` 时调 `core/llm`（真实 DeepSeek），`_build_prompt`（已写好，`:124-141`）正式启用。
- 上游 `upload_materials`（`routers/reimbursement.py:162`）与 `preview`（`:217`）**调用签名不变**，无缝替换。

## 5. Excel 提取与分析（需求 6）

### 5.1 读取（`ExcelParser`，openpyxl）
- 多 sheet 遍历，`data_only=True` 取公式计算值。
- 识别表头行（启发式：首行非空且与其余行类型不同），输出 `Table{sheet, columns, rows}`。
- 合并单元格、空白行规整。
- 用途：读发票明细 Excel、报销台账、专家信息表（复用现有 `expert.py:246` 的 openpyxl 范式）。

### 5.2 分析（Agent 工具 `extract_excel`）
- 把 `ParsedDoc.tables` 交给 Agent/LLM：汇总、透视、异常检测、分类。
- 例：上传"差旅明细.xlsx" → "按人/按日汇总金额、标出超标项"。

### 5.3 写入（`document_service` 扩展）
现有 `document_service.py` 只产 docx+zip。新增 **Excel 生成**：
- 报销输出除 Word 报销单外，可附带 **Excel 明细表**（openpyxl，从抽取的 items 写入，带格式/公式合计）。
- `generate_package`（`:416`）把 docx + xlsx + 佐证材料一并打 ZIP。

## 6. 文档解析增强（Docx 审查 / 制度库用）

- 现有 `document_parser.py`（mammoth → HTML + 段落 ID）**保留**，作为 docx 文本/HTML 路径。
- **补 python-docx 结构化**：提取标题层级（heading level）、章节、表格、（可选）批注 comments、修订 track-changes——制度库 chunking 与审查引用需要章节结构。
- **段落 ID**（`p_N`）继续作为引用锚点（`doc_ref` 渲染块定位）。
- 批注/修订：首版可不支持（mammoth 不解析），列为二期（若制度审查需对照历史修订）。

## 7. 统一 FileParser 接口（`app/services/file_parser.py`）

```python
class FileParser:
    async def parse(self, path: str, *, want='structure') -> ParsedDoc:
        ext = suffix(path)
        parser = {
            '.docx': DocxParser, '.pdf': PdfParser,
            '.xlsx': ExcelParser, '.xls': ExcelParser,
            '.png': ImageParser, '.jpg': ImageParser, ...
            '.txt': TextParser, '.md': TextParser, '.csv': TextParser,
        }[ext]()
        return await parser.parse(path, want=want)
```

- 异步：OCR/PDF 耗时操作放线程池（`asyncio.to_thread`）或调独立 OCR 服务，不阻塞 event loop。
- 工具 `parse_file`（common）/ `extract_excel`（common）直接包装此接口，供 Agent 与各专题调用。
- 缓存：同文件 hash 的解析结果缓存（`cachetools` 已有依赖），避免重复 OCR。

## 8. 性能与运维

- **并发**：OCR 慢，独立服务 + 异步队列（`asyncio.Queue` 或简单任务表），前端流式进度（替代现有 `RecognitionProgressPanel` 的假动画——见 [07](./07_topic_workspaces.md) 报销状态机）。
- **GPU**：有 GPU 大幅提速；CPU 部署降低并发预期并加超时。
- **模型预热**：服务启动即加载，避免首请求冷启动。
- **错误隔离**：单文件解析失败不影响批次其他文件；返回 `meta.parse_error`。

## 9. 落地优先级

1. 独立 OCR 微服务（PaddleOCR 文字识别）+ FileParser 框架 + ImageParser。
2. PdfParser（PyMuPDF + 扫描页 OCR）+ ExcelParser（读）。
3. 报销 `ocr_service`/`llm_extract_service` 接真实（替换 mock）。
4. PP-Structure 版面/表格 + 发票结构化。
5. Excel 生成（报销明细 xlsx）+ python-docx 章节结构化（制度库）。
6. 解析结果缓存与异步进度流。

---

> 上一篇：[05 知识库](./05_knowledge_base.md)　|　下一篇：[07 专题工作台](./07_topic_workspaces.md)
