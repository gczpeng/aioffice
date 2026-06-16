# 05. 数据模型与状态机设计

## 1. 智能报销核心对象

```text
UserProfile
Template
TemplateField
Material
ReimbursementTask
ExtractedField
GeneratedFile
OperationLog
```

## 2. ReimbursementTask

字段建议：

```json
{
  "id": 1,
  "user_id": 1,
  "template_id": 1,
  "template_ids": [1, 2],
  "scenario_type": "travel",
  "status": "draft",
  "stage": "intent_confirmed",
  "created_at": "...",
  "updated_at": "..."
}
```

## 3. 任务 status

业务大状态：

```text
draft
previewed
confirmed
generated
error
```

## 4. 工作台 stage

前端工作台状态：

```text
intent_confirmed
template_selected
materials_uploaded
recognizing
field_preview
waiting_user_fill
confirmed
generating
generated
error
```

推荐流转：

```text
intent_confirmed
↓
template_selected
↓
materials_uploaded
↓
recognizing
↓
field_preview
↓
waiting_user_fill
↓
confirmed
↓
generating
↓
generated
```

异常：

```text
any_stage → error
```

## 5. 字段 source

```text
profile  个人档案
ai       AI/OCR 抽取
rule     规则推导
manual   用户手动填写
```

## 6. 字段 status

```text
profile_filled
auto_filled
rule_filled
missing
low_confidence
conflict
modified
confirmed
```

## 7. status 展示建议

| status | 展示文案 | 处理 |
|---|---|---|
| profile_filled | 个人档案 | 可编辑 |
| auto_filled | AI识别 | 可编辑，展示证据 |
| rule_filled | 规则推导 | 可编辑 |
| missing | 待补充 | 必填高亮 |
| low_confidence | 低置信度 | 要求用户确认 |
| conflict | 冲突 | 要求用户选择 |
| modified | 已修改 | 记录用户修改 |
| confirmed | 已确认 | 可生成 |

## 8. 字段合并优先级

默认：

```text
confirmed > modified > profile > rule > ai > manual-empty
```

不同字段可有不同策略：

| 字段 | 优先级 |
|---|---|
| applicant_name | profile > manual |
| department | profile > manual |
| bank_account | profile > manual |
| total_amount | ai > manual |
| expense_category | rule > manual |
| expense_reason | ai > manual |
| attachment_count | rule > manual |

## 9. 冲突检测

### 金额冲突

如果多个材料都抽取出 `total_amount`，且不能确定是明细金额还是总金额，则标记 `conflict`。

### 日期冲突

发票日期、行程日期、邀请函日期不同，应按字段语义处理：

- `invoice_date` 用发票日期。
- `travel_start_date` / `travel_end_date` 优先行程单和邀请函。
- `date` 泛字段需要 low_confidence。

### 购买方冲突

如果发票购买方和用户公司不匹配，标记 `conflict`。

## 10. 置信度规则

第一阶段：

```text
profile = 1.0
rule = 0.95
mock ai = 0.85
manual = 1.0
```

后续真实识别：

```text
confidence = OCR置信度 * LLM抽取置信度 * 规则校验置信度
```

状态建议：

```text
>= 0.85 → auto_filled
0.60 - 0.85 → low_confidence
< 0.60 → missing 或 low_confidence
```

## 11. 模板字段结构

```json
{
  "field_key": "applicant_name",
  "field_label": "申请人",
  "placeholder": "{{applicant_name}}",
  "required": true,
  "source_type": "profile",
  "field_type": "text",
  "options": null,
  "sort_order": 0
}
```

## 12. 模板标记规范

### 12.1 精确占位符

```text
{{applicant_name}}
{{department}}
{{total_amount}}
```

### 12.2 简写标记

```text
【P】 个人档案
【A】 AI识别
【M】 手动填写
```

### 12.3 完整标记

```text
【P:申请人】
【A:出发日期】
【M:报销事由】
```

## 13. 场景类型

第一阶段：

```text
travel             差旅报销
reception          接待报销
office_purchase    办公采购报销
other              其他
```

后续可扩展：

```text
training
meeting
fuel
communication
welfare
```

## 14. 后期演进

### OCR provider 化

```text
ocr_providers/
├── mock_provider.py
├── paddleocr_provider.py
├── tesseract_provider.py
└── invoice_api_provider.py
```

### LLM provider 化

```text
llm_extract_service.py
├── build_prompt()
├── call_llm()
├── parse_json()
├── validate_fields()
└── normalize_fields()
```

### 规则引擎

```text
rule_engine/
├── reimbursement_policy.py
├── amount_validator.py
├── invoice_validator.py
└── conflict_detector.py
```
