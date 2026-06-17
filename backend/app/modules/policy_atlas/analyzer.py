"""制度健康度 AI 分析。

混合策略：
1. 确定性结论（即时、可靠、不依赖 LLM）：覆盖缺口 / 老化预警 / 矛盾热点 / 状态分布。
   这些结构化 item 与 highlight 事件先发出，立刻点亮可视化。
2. LLM 叙事分析（流式）：健康度评分、总体研判、针对性优化建议。

DeepSeek 不可用时优雅降级——只发确定性结论 + 提示文本。
"""

import os
import json
from datetime import date

from . import db
from . import constants as C

_FENCE = "```json"


def _age_years(effective_date: str | None) -> float | None:
    if not effective_date:
        return None
    try:
        d = date.fromisoformat(effective_date[:10])
        return round((date.today() - d).days / 365.25, 1)
    except Exception:
        return None


def compute_deterministic_findings() -> dict:
    """不依赖 LLM 的结构化结论。返回 {items, highlights, score_inputs}。"""
    policies = db.list_policies()
    relations = db.list_relations()
    by_cat_level = {cat: {lvl: 0 for lvl in C.LEVELS} for cat in C.CATEGORIES}
    for p in policies:
        if p["category"] in by_cat_level and p["level"] in by_cat_level[p["category"]]:
            by_cat_level[p["category"]][p["level"]] += 1

    items = []
    highlights = set()

    # ① 覆盖缺口：某领域缺少 basic / specific / guide
    for cat in C.CATEGORIES:
        grid = by_cat_level[cat]
        missing = [lvl for lvl in ["basic", "specific", "guide"] if grid[lvl] == 0]
        if missing:
            sev = "high" if "basic" in missing or "specific" in missing else "medium"
            items.append({
                "type": "coverage_gap",
                "category": cat,
                "missingLevels": [C.LEVEL_LABELS[m] for m in missing],
                "severity": sev,
                "title": f"{cat}领域制度覆盖不完整",
                "desc": f"缺少 {' / '.join(C.LEVEL_LABELS[m] for m in missing)} 层级制度，体系存在断层。",
            })

    # ② 老化预警：生效超 6 年 或 状态 expiring/revising
    aging = []
    for p in policies:
        age = _age_years(p["effectiveDate"])
        if (age is not None and age >= 6) or p["status"] in ("expiring", "revising"):
            aging.append({"id": p["id"], "title": p["title"], "age": age, "status": p["status"]})
            highlights.add(p["id"])
    if aging:
        avg_age = round(sum(a["age"] or 0 for a in aging) / len(aging), 1)
        items.append({
            "type": "aging_warning",
            "policyIds": [a["id"] for a in aging],
            "avgAge": avg_age,
            "count": len(aging),
            "severity": "high" if avg_age >= 7 else "medium",
            "title": f"{len(aging)} 项制度老化或待修订（平均 {avg_age} 年）",
            "desc": "生产安全/干部选拔等领域制度版本滞后，存在与现行法规不符风险，建议优先修订。",
        })

    # ③ 矛盾热点：conflict 关系
    conflicts = [r for r in relations if r["type"] == "conflict"]
    if conflicts:
        ids = set()
        for r in conflicts:
            ids.add(r["source"])
            ids.add(r["target"])
        highlights.update(ids)
        items.append({
            "type": "conflict_hotspot",
            "policyIds": sorted(ids),
            "count": len(conflicts),
            "severity": "high",
            "title": f"发现 {len(conflicts)} 处制度口径冲突",
            "desc": "；".join(r["note"] for r in conflicts if r["note"]),
            "details": conflicts,
        })

    # ④ 健康度评分输入
    total = len(policies)
    effective = sum(1 for p in policies if p["status"] == "effective")
    coverage_ratio = effective / total if total else 0
    conflict_ratio = len(conflicts) / max(total, 1)
    aging_ratio = len(aging) / max(total, 1)
    # 加权评分（满分 100）
    score = round(
        coverage_ratio * 40
        + max(0, 1 - conflict_ratio * 8) * 30
        + max(0, 1 - aging_ratio * 4) * 30
    )

    return {
        "items": items,
        "highlights": sorted(highlights),
        "score": score,
        "inputs": {
            "total": total,
            "effective": effective,
            "conflictCount": len(conflicts),
            "agingCount": len(aging),
        },
    }


SYSTEM_PROMPT = """你是国企制度体系治理专家。你将收到公司全部制度的结构化清单（含层级、领域、状态、生效日期、相互关系、已知矛盾）。
请基于国企合规与内控要求，输出：
1. 一段简明的总体研判（150-250 字，指出体系整体面貌、主要风险与亮点）。
2. 结尾用 ```json 代码块给出 3-6 条针对性优化建议，格式：
```json
{"score": 0-100整数, "recommendations": [{"priority": "high|medium|low", "title": "建议标题", "desc": "具体说明", "target_codes": ["相关制度编号"]}]}
```
要求：研判结合给定数据，建议可落地、可定位到具体制度。不要编造未给出的制度。"""


def _build_library_summary(findings: dict) -> str:
    policies = db.list_policies()
    lines = [f"公司制度总数：{len(policies)} 条", "制度清单（编号 | 标题 | 领域 | 层级 | 部门 | 状态 | 生效日期 | 摘要）："]
    for p in policies:
        lines.append(
            f"- {p.get('code') or p['id']} | {p['title']} | {p['category']} | {p['levelLabel']} | "
            f"{p['department'] or '-'} | {p['statusLabel']} | {p['effectiveDate'] or '-'} | {p['summary'] or '-'}"
        )
    rels = db.list_relations()
    if rels:
        lines.append("\n制度关系：")
        for r in rels:
            lines.append(f"- {r['source']} →{r['typeLabel']}→ {r['target']}：{r['note'] or ''}")
    lines.append(f"\n确定性分析结论：健康度初评 {findings['score']}/100；"
                 f"冲突 {findings['inputs']['conflictCount']} 处；老化/待修订 {findings['inputs']['agingCount']} 项。")
    return "\n".join(lines)


async def stream_analysis():
    """异步生成器：yield SSE 事件 dict（含 type 键）。"""
    findings = compute_deterministic_findings()

    # 1) 即时注入确定性结论到可视化
    yield {"type": "phase", "phase": "deterministic", "message": "结构化分析完成，正在更新可视化…"}
    for item in findings["items"]:
        yield {"type": "item", "item": item}
    yield {"type": "highlight", "node_ids": findings["highlights"], "reason": "需关注：老化/矛盾/覆盖缺口"}
    yield {"type": "score", "score": findings["score"], "inputs": findings["inputs"]}

    # 2) LLM 叙事分析（流式）
    api_key = os.getenv("DEEPSEEK_API_KEY")
    if not api_key:
        yield {"type": "text", "delta": "（未配置 DEEPSEEK_API_KEY，AI 叙事分析已跳过；上方结构化结论与可视化高亮已就绪。）"}
        db.save_analysis("health", {"score": findings["score"], "items": findings["items"], "inputs": findings["inputs"]})
        yield {"type": "done", "score": findings["score"]}
        return

    from app.services.llm_client import LLMClient  # 延迟导入，避免无 key 时报错

    messages = [
        {"role": "system", "content": SYSTEM_PROMPT},
        {"role": "user", "content": _build_library_summary(findings)},
    ]
    llm = LLMClient()

    buf = ""
    committed = 0
    json_started = False
    json_buf = ""
    recommendations = []
    llm_score = None

    yield {"type": "phase", "phase": "llm", "message": "AI 正在进行深度研判…"}

    try:
        async for ev in llm.stream(messages):
            if ev.type == "thought":
                yield {"type": "thought", "text": ev.content}
            elif ev.type == "text":
                buf += ev.content
                if not json_started:
                    fence_idx = buf.find(_FENCE, committed)
                    if fence_idx != -1:
                        if fence_idx > committed:
                            yield {"type": "text", "delta": buf[committed:fence_idx]}
                        committed = fence_idx
                        json_started = True
                        json_buf = buf[fence_idx + len(_FENCE):]
                    else:
                        safe_end = max(committed, len(buf) - len(_FENCE))
                        if safe_end > committed:
                            yield {"type": "text", "delta": buf[committed:safe_end]}
                            committed = safe_end
                else:
                    json_buf += ev.content
            elif ev.type == "error":
                yield {"type": "text", "delta": f"\n\n[AI 分析出错：{ev.content}]"}
    except Exception as e:  # noqa: BLE001
        yield {"type": "text", "delta": f"\n\n[AI 分析异常：{e}]"}

    # 收尾：补发剩余叙事 + 解析 JSON 建议
    if not json_started:
        if committed < len(buf):
            yield {"type": "text", "delta": buf[committed:]}
    else:
        # 去掉闭合 ``` 及多余内容
        close = json_buf.find("```")
        raw = json_buf[:close] if close != -1 else json_buf
        try:
            parsed = json.loads(raw.strip())
            llm_score = parsed.get("score")
            recommendations = parsed.get("recommendations", []) or []
        except json.JSONDecodeError:
            yield {"type": "text", "delta": "\n\n[AI 建议解析失败，仅展示结构化结论]"}

    rec_highlights = set(findings["highlights"])
    for rec in recommendations:
        # 按 code 反查制度 id 用于高亮
        code_to_id = {p.get("code"): p["id"] for p in db.list_policies() if p.get("code")}
        target_ids = [code_to_id[c] for c in rec.get("target_codes", []) if c in code_to_id]
        rec_highlights.update(target_ids)
        yield {
            "type": "item",
            "item": {
                "type": "recommendation",
                "priority": rec.get("priority", "medium"),
                "title": rec.get("title", ""),
                "desc": rec.get("desc", ""),
                "target_codes": rec.get("target_codes", []),
                "target_ids": target_ids,
            },
        }

    final_score = llm_score if isinstance(llm_score, int) else findings["score"]
    db.save_analysis("health", {
        "score": final_score,
        "base_score": findings["score"],
        "items": findings["items"],
        "recommendations": recommendations,
        "inputs": findings["inputs"],
    })
    yield {"type": "highlight", "node_ids": sorted(rec_highlights), "reason": "AI 建议关注"}
    yield {"type": "done", "score": final_score}
