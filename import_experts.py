#!/usr/bin/env python3
"""
Import experts from 专家库信息表(2).xlsx into SQLite database.

Usage: python3 import_experts.py [xlsx_path]
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "backend"))

from app.services import expert_db

XLSX_PATH = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "专家库信息表(2).xlsx")


def main():
    import openpyxl

    expert_db.init_db()

    print(f"Reading {XLSX_PATH}...")
    wb = openpyxl.load_workbook(XLSX_PATH, read_only=True)
    ws = wb.active

    rows = list(ws.iter_rows(values_only=True))
    headers = [str(h) if h else "" for h in rows[0]]
    wb.close()

    print(f"Headers: {headers[:12]}")  # Expert-related headers

    imported = 0
    skipped = 0

    for i, row in enumerate(rows[1:], start=2):
        data = dict(zip(headers, row))
        name = str(data.get("专家姓名") or "").strip()
        if not name or name == "None":
            skipped += 1
            continue

        props = {}
        field_map = {
            "职务/职称": "title",
            "联系电话": "phone",
            "电子邮件地址": "email",
            "技术领域": "techDomain",
            "技术类型": "techType",
            "技术方向": "techDirection",
            "研究方向": "researchFocus",
            "代表性成果": "achievements",
            "荣誉/头衔": "honors",
        }
        for cn, en in field_map.items():
            val = data.get(cn)
            if val and str(val).strip() and str(val) != "None":
                props[en] = str(val).strip()

        # Create person node
        person = expert_db.create_node("person", name, props)

        # Create org edge
        org_name = str(data.get("所在单位") or "").strip()
        if org_name and org_name != "None":
            org = expert_db.create_node("org", org_name)
            expert_db.create_edge(person["id"], org["id"], "BELONGS_TO")

        # Create skill from tech direction/domain
        skills = []
        for field in ["技术方向", "技术领域", "技术类型"]:
            val = str(data.get(field) or "").strip()
            if val and val != "None":
                for s in val.replace("，", ",").replace("、", ",").replace("；", ",").split(","):
                    s = s.strip()
                    if s and len(s) > 1:
                        skills.append(s)

        for skill_name in skills:
            skill = expert_db.create_node("skill", skill_name)
            expert_db.create_edge(person["id"], skill["id"], "HAS_SKILL")

        imported += 1
        if imported % 20 == 0:
            print(f"  Imported {imported} experts...")

    print(f"\nDone! Imported: {imported}, Skipped: {skipped}")

    stats = expert_db.get_graph_stats()
    print(f"Database stats: {stats}")


if __name__ == "__main__":
    main()
