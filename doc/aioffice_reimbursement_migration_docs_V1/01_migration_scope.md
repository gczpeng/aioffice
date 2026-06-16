# 01. 迁移范围说明

## 1. 必须迁移的内容

### 1.1 报销业务数据对象

从 `AiAssistWork` 中迁移以下业务语义：

| 原对象 | 迁移后用途 |
|---|---|
| User | 用户个人档案 |
| Template | Word 模板元数据 |
| TemplateField | 模板字段配置 |
| Material | 报销佐证材料 |
| ReimbursementTask | 报销任务 |
| ExtractedField | 抽取字段 |
| GeneratedFile | 生成文件 |
| OperationLog | 操作日志，后续可扩展 |

注意：迁移业务语义，不要求迁移 SQLAlchemy ORM 写法。

### 1.2 字段状态体系

必须迁移并扩展字段来源和状态。

字段来源：

```text
profile  个人档案
ai       AI/OCR 识别
rule     规则推导
manual   用户手动填写
```

字段状态：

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

### 1.3 模板能力

必须迁移：

- Word 模板上传
- 模板字段分析
- 模板字段配置保存
- 模板启停用
- 模板下载
- `{{field_key}}` 占位符
- `【P】 / 【A】 / 【M】` 简写标记
- `【P:描述】 / 【A:描述】 / 【M:描述】` 完整标记
- 复选框组识别和填充

### 1.4 材料识别能力

必须迁移：

- 材料上传
- 材料类型分类
- OCR mock
- 材料摘要生成

第一阶段支持材料类型：

```text
invoice          发票
travel_record    行程记录
receipt          水单/消费凭证
invitation       邀请函
other            其他
```

### 1.5 LLM 字段抽取能力

必须迁移：

- 按报销场景和材料类型返回字段
- mock 字段抽取
- prompt 构造函数

后续替换为真实 LLM。

### 1.6 字段合并能力

必须迁移：

```text
个人档案字段 + AI 抽取字段 + 模板字段 + 规则字段
↓
merge_fields()
↓
form_fields
↓
missing_fields
```

并扩展：

```text
conflict_fields
low_confidence_fields
```

### 1.7 文档生成能力

必须迁移：

- Word 模板填充
- 多模板生成
- ZIP 打包
- 生成文件记录
- 下载接口

## 2. 不应直接迁移的内容

### 2.1 不迁移 FastAPI 应用入口

不要复制：

```text
AiAssistWork/backend/app/main.py
```

应改写为 Flask Blueprint。

### 2.2 不原样迁移 ExpensePage.jsx

`ExpensePage.jsx` 的流程可参考，但 UI 不迁移。

它的步骤：

```text
选择类型 → 上传材料 → AI识别 → 填写确认 → 生成文档
```

应重构为 `ReimbursementWorkspace.tsx` 的状态驱动组件。

### 2.3 不迁移传统菜单壳

不要把 `AiAssistWork` 的后台式菜单结构覆盖 `aioffice`。

### 2.4 不强制引入新技术栈

第一阶段不引入：

- FastAPI
- SQLAlchemy
- Ant Design
- Zustand

如确有需要，后续阶段单独评估。

## 3. 迁移优先级

### P0：先跑通闭环

- reimbursement Blueprint
- sqlite3 表结构
- 用户档案
- 模板上传和字段配置
- 材料上传
- OCR mock
- LLM mock
- 字段合并
- 文档生成
- 前端报销工作台

### P1：增强智能化

- 对话意图识别
- 模板自动推荐
- 真实 LLM 字段抽取
- 低置信度提示
- 字段冲突检测
- 历史任务恢复

### P2：企业级增强

- 真实 OCR
- 发票验真
- 审批流
- 权限体系
- 组织架构
- 模板版本管理
- 报销政策规则引擎
