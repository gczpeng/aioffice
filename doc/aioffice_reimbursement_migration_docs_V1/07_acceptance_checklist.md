# 07. 验收清单

## 1. 启动验收

- [ ] 后端可正常启动。
- [ ] 前端可正常启动。
- [ ] 原 AI Docs 审查功能未损坏。
- [ ] 原专家库功能未损坏。
- [ ] `/api/reimbursement/health` 返回 ok。
- [ ] `/api/scenario/detect` 可识别报销意图。

## 2. 后端验收

### 场景识别

- [ ] “我要报销出差费用”返回 `reimbursement/travel`。
- [ ] “我要报销接待费用”返回 `reimbursement/reception`。
- [ ] “我要报销办公采购费用”返回 `reimbursement/office_purchase`。

### 模板

- [ ] 可以上传 docx 模板。
- [ ] 可以分析模板字段。
- [ ] 可以保存模板字段。
- [ ] 可以按场景查询模板。
- [ ] 可以下载模板。

### 任务

- [ ] 可以创建报销任务。
- [ ] 任务有 status。
- [ ] 任务有 stage。
- [ ] stage 能随流程更新。

### 材料

- [ ] 可以上传多个材料。
- [ ] 文件名含“发票”识别为 invoice。
- [ ] 文件名含“行程”识别为 travel_record。
- [ ] 返回 ocr_text。
- [ ] 返回 confidence。

### 预览

- [ ] 可以合并个人档案字段。
- [ ] 可以合并 AI 抽取字段。
- [ ] 可以识别缺失必填字段。
- [ ] 返回 form_fields。
- [ ] 返回 missing_fields。

### 生成

- [ ] 必填字段缺失时不能生成。
- [ ] 字段完整时生成 docx。
- [ ] 生成 zip。
- [ ] 下载接口可用。

## 3. 前端验收

- [ ] 智能报销入口可见。
- [ ] 报销工作台可进入。
- [ ] 可选择报销场景。
- [ ] 可选择模板。
- [ ] 可上传材料。
- [ ] 可显示识别结果。
- [ ] 可显示字段预览。
- [ ] 可编辑字段。
- [ ] 可高亮缺失字段。
- [ ] 可确认字段。
- [ ] 可生成文档。
- [ ] 可下载文件。

## 4. 字段状态验收

- [ ] profile_filled 显示“个人档案”。
- [ ] auto_filled 显示“AI识别”。
- [ ] rule_filled 显示“规则推导”。
- [ ] missing 显示“待补充”。
- [ ] low_confidence 显示“低置信度”。
- [ ] conflict 显示“冲突”。
- [ ] modified 显示“已修改”。
- [ ] confirmed 显示“已确认”。

## 5. 架构验收

- [ ] 后端报销代码在 modules/reimbursement。
- [ ] 前端报销代码在 components/reimbursement。
- [ ] API 在 reimbursementApi.ts。
- [ ] 类型在 reimbursement.ts。
- [ ] 没有把 FastAPI 引入 aioffice。
- [ ] 没有原样复制 ExpensePage.jsx。
- [ ] 没有破坏现有 docs 和 expert 模块。

## 6. 后续演进准备

- [ ] OCR 可以替换为 provider。
- [ ] LLM 可以替换为真实模型调用。
- [ ] 模板中心可以扩展到合同审查。
- [ ] 规则引擎可以后续加入。
- [ ] 数据库可迁移到 PostgreSQL。
- [ ] 可支持多用户和权限。
