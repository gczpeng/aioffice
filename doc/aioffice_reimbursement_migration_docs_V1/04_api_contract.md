# 04. API 接口契约

## 1. 统一返回格式

成功：

```json
{
  "code": 0,
  "message": "success",
  "data": {}
}
```

失败：

```json
{
  "code": 1,
  "message": "错误原因",
  "data": null
}
```

## 2. POST /api/scenario/detect

### Request

```json
{
  "message": "我要报销上周去上海出差的费用"
}
```

### Response

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "scenario": "reimbursement",
    "sub_scenario": "travel",
    "confidence": 0.86,
    "next_action": "ask_upload_materials"
  }
}
```

## 3. GET /api/reimbursement/health

```json
{
  "code": 0,
  "data": {
    "module": "reimbursement",
    "status": "ok"
  }
}
```

## 4. 用户档案

### GET /api/reimbursement/profile/1

返回：

```json
{
  "code": 0,
  "data": {
    "id": 1,
    "name": "张三",
    "department": "技术部",
    "employee_no": "E001",
    "phone": "13800000000",
    "email": "zhangsan@example.com",
    "bank_name": "招商银行",
    "bank_account": "6222********8888",
    "account_name": "张三",
    "default_approver": "李四",
    "default_cost_center": "研发中心"
  }
}
```

### PUT /api/reimbursement/profile/1

请求体同上，不含 id 也可以。

## 5. 模板接口

### GET /api/reimbursement/templates

Query：

```text
scenario_type=travel
include_inactive=false
```

返回：

```json
{
  "code": 0,
  "data": [
    {
      "id": 1,
      "name": "差旅报销单",
      "description": "公司差旅费报销模板",
      "module": "reimbursement",
      "scenario_type": "travel",
      "file_path": "data/reimbursement/templates/xxx.docx",
      "is_active": true,
      "created_at": "2026-06-16T10:00:00"
    }
  ]
}
```

### POST /api/reimbursement/templates/upload

FormData：

```text
file: .docx
name: 差旅报销单
description: 公司差旅报销模板
module: reimbursement
scenario_type: travel
```

### GET /api/reimbursement/templates/{template_id}/fields

返回模板字段列表。

### PUT /api/reimbursement/templates/{template_id}/fields

```json
{
  "fields": [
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
  ]
}
```

### POST /api/reimbursement/templates/analyze

FormData：

```text
file: .docx
```

返回自动识别字段。

## 6. POST /api/reimbursement/tasks

### Request

```json
{
  "user_id": 1,
  "scenario_type": "travel",
  "template_id": 1,
  "template_ids": [1, 2]
}
```

### Response

```json
{
  "code": 0,
  "data": {
    "id": 1,
    "user_id": 1,
    "scenario_type": "travel",
    "template_id": 1,
    "template_ids": [1, 2],
    "status": "draft",
    "stage": "template_selected"
  }
}
```

## 7. POST /api/reimbursement/materials/upload

FormData：

```text
files: File[]
task_id: 1
user_id: 1
```

Response：

```json
{
  "code": 0,
  "data": [
    {
      "id": 1,
      "task_id": 1,
      "user_id": 1,
      "file_name": "发票.pdf",
      "file_path": "data/reimbursement/uploads/xxx.pdf",
      "material_type": "invoice",
      "ocr_text": "增值税电子普通发票...",
      "confidence": 0.9,
      "created_at": "2026-06-16T10:00:00"
    }
  ]
}
```

## 8. POST /api/reimbursement/preview

### Request

```json
{
  "user_id": 1,
  "task_id": 1,
  "template_id": 1,
  "template_ids": [1, 2],
  "scenario_type": "travel",
  "material_ids": [1, 2, 3]
}
```

### Response

```json
{
  "code": 0,
  "data": {
    "task_id": 1,
    "scenario_type": "travel",
    "materials_summary": [
      {
        "material_id": 1,
        "material_type": "invoice",
        "summary": "发票材料，金额 720.80 元"
      }
    ],
    "form_fields": [
      {
        "field_key": "applicant_name",
        "field_label": "申请人",
        "value": "张三",
        "source": "profile",
        "status": "profile_filled",
        "required": true,
        "field_type": "text",
        "options": null,
        "confidence": 1.0,
        "evidence": "个人档案"
      }
    ],
    "missing_fields": ["expense_reason"],
    "conflict_fields": [],
    "low_confidence_fields": []
  }
}
```

## 9. POST /api/reimbursement/fields/confirm

### Request

```json
{
  "task_id": 1,
  "form_fields": [
    {
      "field_key": "expense_reason",
      "field_label": "报销事由",
      "value": "参加上海技术交流会议",
      "source": "manual",
      "status": "confirmed",
      "required": true,
      "field_type": "textarea"
    }
  ]
}
```

## 10. POST /api/reimbursement/generate

### Request

```json
{
  "task_id": 1,
  "template_id": 1,
  "template_ids": [1, 2],
  "form_fields": []
}
```

### Response

```json
{
  "code": 0,
  "data": {
    "task_id": 1,
    "files": [
      {
        "id": 1,
        "task_id": 1,
        "file_name": "差旅报销单.docx",
        "file_path": "data/reimbursement/outputs/1/差旅报销单.docx",
        "file_type": "docx",
        "created_at": "2026-06-16T10:00:00"
      }
    ],
    "zip_file": {
      "id": 2,
      "task_id": 1,
      "file_name": "reimbursement_task_1.zip",
      "file_path": "data/reimbursement/outputs/1/reimbursement_task_1.zip",
      "file_type": "zip",
      "created_at": "2026-06-16T10:00:00"
    }
  }
}
```

## 11. GET /api/reimbursement/download/{file_id}

返回文件流。

## 12. GET /api/reimbursement/history

Query：

```text
user_id=1
limit=20
offset=0
```
