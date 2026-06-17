"""国企制度全景示例种子数据。

构造一套贴近国企真实面貌的制度体系：
- 4 级效力层级（章程 / 基本管理制度 / 具体规章制度 / 操作指引）
- 13 类治理领域
- 含矛盾、引用、协同、上下位等关系
- 10 个业务流程图（mermaid）

用于演示与初始化。seed_all(force=True) 清空重置。
"""

import json
from . import db
from . import constants as C

# ── 制度定义 ────────────────────────────────────────────────────────────
# 字段：id, code, title, category, level, department, version,
#       effective_date, expire_date, status, keywords, summary, parent_id
POLICIES = [
    # 公司章程
    dict(id="p_charter", code="ZD-00-2018-001", title="公司章程", category="公司治理",
         level="charter", department="董事会办公室", version="v2018",
         effective_date="2018-06-01", expire_date=None, status="effective",
         keywords="章程,治理结构,股东会,董事会,监事会",
         summary="公司根本大法，规定治理结构、股东会/董事会/监事会/经理层权责。",
         parent_id=None),

    # 基本管理制度（各治理领域总纲）
    dict(id="p_basic_gov", code="ZD-01-2019-001", title="法人治理结构基本管理制度", category="公司治理",
         level="basic", department="董事会办公室", version="v2022",
         effective_date="2022-03-01", expire_date=None, status="effective",
         keywords="治理,三会一层,权责",
         summary="规范股东会、董事会、监事会、经理层的权责边界与运行机制。",
         parent_id="p_charter"),
    dict(id="p_basic_party", code="ZD-02-2019-001", title="党的建设工作基本制度", category="党的建设",
         level="basic", department="党委办公室", version="v2021",
         effective_date="2021-01-01", expire_date=None, status="effective",
         keywords="党建,党组织,党风廉政",
         summary="规定党组织设置、议事决策、党风廉政建设等基本要求。",
         parent_id="p_charter"),
    dict(id="p_basic_hr", code="ZD-03-2019-001", title="人力资源管理基本制度", category="人力资源",
         level="basic", department="人力资源部", version="v2023",
         effective_date="2023-01-01", expire_date=None, status="effective",
         keywords="人力资源,用工,薪酬,考核",
         summary="人力资源规划、用工、薪酬、绩效、培训等基本管理框架。",
         parent_id="p_charter"),
    dict(id="p_basic_fin", code="ZD-04-2019-001", title="财务资产管理基本制度", category="财务资产",
         level="basic", department="财务部", version="v2023",
         effective_date="2023-07-01", expire_date=None, status="effective",
         keywords="财务,预算,资金,资产",
         summary="预算、资金、资产、会计核算等财务管理基本规范。",
         parent_id="p_charter"),
    dict(id="p_basic_safe", code="ZD-05-2019-001", title="安全生产管理基本制度", category="安全生产",
         level="basic", department="安全环保部", version="v2016",
         effective_date="2016-05-01", expire_date=None, status="revising",
         keywords="安全生产,责任制,应急管理",
         summary="安全生产责任体系、隐患排查、应急管理基本要求。",
         parent_id="p_charter"),
    dict(id="p_basic_comp", code="ZD-06-2020-001", title="合规与风险管理基本制度", category="合规风控",
         level="basic", department="合规风控部", version="v2022",
         effective_date="2022-09-01", expire_date=None, status="effective",
         keywords="合规,风险,内控",
         summary="合规管理、全面风险管理的基本框架与三道防线。",
         parent_id="p_charter"),
    dict(id="p_basic_audit", code="ZD-07-2020-001", title="内部控制与审计基本制度", category="内控审计",
         level="basic", department="审计部", version="v2021",
         effective_date="2021-06-01", expire_date=None, status="effective",
         keywords="内控,审计,监督",
         summary="内部控制体系建设、内部审计监督的基本规范。",
         parent_id="p_charter"),
    dict(id="p_basic_proc", code="ZD-08-2019-001", title="采购管理基本制度", category="采购管理",
         level="basic", department="采购管理部", version="v2022",
         effective_date="2022-04-01", expire_date=None, status="effective",
         keywords="采购,招标,供应商",
         summary="采购计划、招标、供应商管理、合同验收基本规范。",
         parent_id="p_charter"),
    dict(id="p_basic_inv", code="ZD-09-2019-001", title="投资管理基本制度", category="投资管理",
         level="basic", department="投资发展部", version="v2021",
         effective_date="2021-10-01", expire_date=None, status="effective",
         keywords="投资,决策,项目",
         summary="固定资产投资、股权投资决策与投后管理基本规范。",
         parent_id="p_charter"),
    dict(id="p_basic_strat", code="ZD-10-2020-001", title="战略规划管理基本制度", category="战略规划",
         level="basic", department="战略规划部", version="v2020",
         effective_date="2020-01-01", expire_date=None, status="effective",
         keywords="战略,规划,目标",
         summary="战略规划编制、分解、评估、调整的基本程序。",
         parent_id="p_charter"),
    dict(id="p_basic_tech", code="ZD-11-2021-001", title="科技创新管理基本制度", category="科技创新",
         level="basic", department="科技管理部", version="v2021",
         effective_date="2021-05-01", expire_date=None, status="effective",
         keywords="科技创新,研发,成果转化",
         summary="科技研发、创新激励、成果转化管理基本框架。",
         parent_id="p_charter"),
    dict(id="p_basic_it", code="ZD-12-2020-001", title="信息化管理基本制度", category="信息化",
         level="basic", department="信息中心", version="v2023",
         effective_date="2023-03-01", expire_date=None, status="effective",
         keywords="信息化,系统,数据",
         summary="信息系统建设、运维、数据管理基本规范。",
         parent_id="p_charter"),

    # 具体规章制度
    dict(id="p_sanyida", code="ZD-01-2020-002", title='"三重一大"决策制度实施办法', category="公司治理",
         level="specific", department="董事会办公室", version="v2020",
         effective_date="2020-06-01", expire_date=None, status="effective",
         keywords="三重一大,决策,集体决策",
         summary="重大决策、重要人事任免、重大项目安排、大额资金使用的集体决策程序。",
         parent_id="p_basic_gov"),
    dict(id="p_trip", code="ZD-CW-2022-003", title="差旅管理办法", category="财务资产",
         level="specific", department="财务部", version="v2022",
         effective_date="2022-08-01", expire_date=None, status="effective",
         keywords="差旅,交通,住宿,标准",
         summary="差旅审批、交通/住宿/伙食补贴标准与报销规定。住宿上限 500 元/晚。",
         parent_id="p_basic_fin"),
    dict(id="p_reception", code="ZD-CW-2022-004", title="业务招待管理办法", category="财务资产",
         level="specific", department="行政部", version="v2022",
         effective_date="2022-08-01", expire_date=None, status="effective",
         keywords="招待,接待,标准",
         summary="业务接待审批与标准。其中外宾/重要客户住宿上限 800 元/晚。",
         parent_id="p_basic_fin"),
    dict(id="p_reimburse", code="ZD-CW-2023-005", title="费用报销管理办法", category="财务资产",
         level="specific", department="财务部", version="v2023",
         effective_date="2023-09-01", expire_date=None, status="effective",
         keywords="报销,审批,票据",
         summary="各类费用报销的审批权限、票据要求与时限。",
         parent_id="p_basic_fin"),
    dict(id="p_recruit", code="ZD-HR-2023-006", title="员工招聘管理办法", category="人力资源",
         level="specific", department="人力资源部", version="v2023",
         effective_date="2023-03-01", expire_date=None, status="effective",
         keywords="招聘,录用,编制",
         summary="招聘计划、渠道、笔试面试、录用审批程序。",
         parent_id="p_basic_hr"),
    dict(id="p_performance", code="ZD-HR-2023-007", title="绩效考核管理办法", category="人力资源",
         level="specific", department="人力资源部", version="v2023",
         effective_date="2023-01-01", expire_date=None, status="effective",
         keywords="绩效,考核,奖金",
         summary="绩效考核周期、指标、等级分布与结果应用。",
         parent_id="p_basic_hr"),
    dict(id="p_salary", code="ZD-HR-2022-008", title="薪酬福利管理办法", category="人力资源",
         level="specific", department="人力资源部", version="v2022",
         effective_date="2022-05-01", expire_date=None, status="effective",
         keywords="薪酬,福利,社保",
         summary="薪酬结构、调薪、福利与社保管理。",
         parent_id="p_basic_hr"),
    dict(id="p_safety_resp", code="ZD-SE-2016-009", title="安全生产责任制管理办法", category="安全生产",
         level="specific", department="安全环保部", version="v2016",
         effective_date="2016-08-01", expire_date=None, status="expiring",
         keywords="责任制,一岗双责,考核",
         summary="各级人员安全生产职责与「一岗双责」考核。标准明显落后现行法规。",
         parent_id="p_basic_safe"),
    dict(id="p_safety_emerg", code="ZD-SE-2016-010", title="安全事故报告与应急处置办法", category="安全生产",
         level="specific", department="安全环保部", version="v2016",
         effective_date="2016-09-01", expire_date=None, status="expiring",
         keywords="事故,报告,应急",
         summary="安全事故分级、报告时限、应急处置流程。与责任制存在职责交叉。",
         parent_id="p_basic_safe"),
    dict(id="p_contract", code="ZD-RM-2022-011", title="合同管理办法", category="合规风控",
         level="specific", department="合规风控部", version="v2022",
         effective_date="2022-11-01", expire_date=None, status="effective",
         keywords="合同,审查,履行",
         summary="合同起草、审查、签订、履行、归档管理。",
         parent_id="p_basic_comp"),
    dict(id="p_legal_risk", code="ZD-RM-2022-012", title="法律风险防控管理办法", category="合规风控",
         level="specific", department="合规风控部", version="v2022",
         effective_date="2022-11-01", expire_date=None, status="effective",
         keywords="法律风险,防控,审查",
         summary="法律风险识别、评估、防控与重大法律事项审查。",
         parent_id="p_basic_comp"),
    dict(id="p_bid", code="ZD-PM-2022-013", title="招标采购实施办法", category="采购管理",
         level="specific", department="采购管理部", version="v2022",
         effective_date="2022-06-01", expire_date=None, status="effective",
         keywords="招标,采购,评审",
         summary="招标方式、评标委员会、定标程序。",
         parent_id="p_basic_proc"),
    dict(id="p_supplier", code="ZD-PM-2022-014", title="供应商管理办法", category="采购管理",
         level="specific", department="采购管理部", version="v2022",
         effective_date="2022-06-01", expire_date=None, status="effective",
         keywords="供应商,准入,评价",
         summary="供应商准入、分级、评价与退出管理。",
         parent_id="p_basic_proc"),
    dict(id="p_inv_fixed", code="ZD-IV-2021-015", title="固定资产投资管理办法", category="投资管理",
         level="specific", department="投资发展部", version="v2021",
         effective_date="2021-11-01", expire_date=None, status="effective",
         keywords="固定资产投资,立项,验收",
         summary="固定资产投资项目立项、实施、验收管理。",
         parent_id="p_basic_inv"),
    dict(id="p_inv_equity", code="ZD-IV-2021-016", title="股权投资管理办法", category="投资管理",
         level="specific", department="投资发展部", version="v2021",
         effective_date="2021-11-01", expire_date=None, status="effective",
         keywords="股权投资,尽调,投后",
         summary="股权投资尽调、决策、投后管理流程。与固定资产投资存在审批口径差异。",
         parent_id="p_basic_inv"),
    dict(id="p_party_rule", code="ZD-PD-2021-017", title="党委议事规则", category="党的建设",
         level="specific", department="党委办公室", version="v2021",
         effective_date="2021-04-01", expire_date=None, status="effective",
         keywords="党委,议事,决策",
         summary="党委会议事范围、程序、决策方式。",
         parent_id="p_basic_party"),
    dict(id="p_cadre", code="ZD-PD-2020-018", title="干部选拔任用工作办法", category="党的建设",
         level="specific", department="党委组织部", version="v2020",
         effective_date="2020-09-01", expire_date=None, status="revising",
         keywords="干部,选拔,任用",
         summary="干部动议、民主推荐、考察、讨论决定程序。",
         parent_id="p_basic_party"),
    dict(id="p_sci_proj", code="ZD-TC-2021-019", title="科技项目管理办法", category="科技创新",
         level="specific", department="科技管理部", version="v2021",
         effective_date="2021-07-01", expire_date=None, status="effective",
         keywords="科技项目,立项,结题",
         summary="科技项目立项、过程管理、验收与成果管理。",
         parent_id="p_basic_tech"),
    dict(id="p_info_sec", code="ZD-IT-2023-020", title="信息安全管理办法", category="信息化",
         level="specific", department="信息中心", version="v2023",
         effective_date="2023-04-01", expire_date=None, status="effective",
         keywords="信息安全,等保,权限",
         summary="信息系统等级保护、账号权限、数据安全。",
         parent_id="p_basic_it"),

    # 操作指引/规范
    dict(id="g_reimburse", code="ZD-CW-ZN-001", title="差旅费报销操作指引", category="财务资产",
         level="guide", department="财务部", version="v2023",
         effective_date="2023-09-01", expire_date=None, status="effective",
         keywords="报销,SOP,流程",
         summary="差旅费报销的逐步操作指引与常见问题。",
         parent_id="p_reimburse"),
    dict(id="g_proc", code="ZD-PM-ZN-001", title="采购审批操作指引", category="采购管理",
         level="guide", department="采购管理部", version="v2022",
         effective_date="2022-07-01", expire_date=None, status="effective",
         keywords="采购,SOP,审批",
         summary="采购申请到合同签订的操作指引。",
         parent_id="p_bid"),
    dict(id="g_contract", code="ZD-RM-ZN-001", title="合同审批操作指引", category="合规风控",
         level="guide", department="合规风控部", version="v2022",
         effective_date="2022-12-01", expire_date=None, status="effective",
         keywords="合同,SOP,审批",
         summary="合同会签、用印、归档操作指引。",
         parent_id="p_contract"),
    dict(id="g_meeting", code="ZD-AD-ZN-001", title="会议管理操作指引", category="行政办公",
         level="guide", department="办公室", version="v2021",
         effective_date="2021-03-01", expire_date=None, status="effective",
         keywords="会议,会务,纪要",
         summary="会议组织、纪要、督办操作指引。",
         parent_id=None),
    dict(id="g_seal", code="ZD-AD-ZN-002", title="印章管理操作指引", category="行政办公",
         level="guide", department="办公室", version="v2021",
         effective_date="2021-03-01", expire_date=None, status="effective",
         keywords="印章,用印,保管",
         summary="印章保管、使用、登记操作指引。",
         parent_id=None),
    dict(id="g_archive", code="ZD-AD-ZN-003", title="档案管理操作指引", category="行政办公",
         level="guide", department="办公室", version="v2020",
         effective_date="2020-10-01", expire_date=None, status="effective",
         keywords="档案,归档,查阅",
         summary="档案归档、保管、查阅操作指引。",
         parent_id=None),
    dict(id="g_safety_check", code="ZD-SE-ZN-001", title="安全检查操作指引", category="安全生产",
         level="guide", department="安全环保部", version="v2017",
         effective_date="2017-02-01", expire_date=None, status="expiring",
         keywords="安全检查,隐患,台账",
         summary="日常/专项安全检查与隐患整改操作指引。",
         parent_id="p_safety_resp"),
    dict(id="g_account", code="ZD-IT-ZN-001", title="信息系统账号管理操作指引", category="信息化",
         level="guide", department="信息中心", version="v2023",
         effective_date="2023-05-01", expire_date=None, status="effective",
         keywords="账号,权限,开通",
         summary="信息系统账号开通、变更、注销操作指引。",
         parent_id="p_info_sec"),
]


# ── 关系（source, target, type, note）──────────────────────────────────
RELATIONS = [
    # 矛盾（口径冲突）—— AI 分析重点高亮
    ("p_trip", "p_reception", "conflict", "差旅住宿上限 500/晚 与 招待住宿 800/晚 口径不一致，同一住宿行为标准冲突"),
    ("p_safety_resp", "p_safety_emerg", "conflict", "安全责任制与事故应急处置在应急职责划分上交叉重叠"),
    ("p_inv_fixed", "p_inv_equity", "conflict", "固定资产与股权投资在 5000 万以上项目审批口径存在差异"),
    # 协同
    ("p_sanyida", "p_party_rule", "synergy", '"三重一大"与党委议事规则配套执行'),
    ("p_contract", "p_legal_risk", "synergy", "合同管理与法律风险防控协同审查"),
    ("p_recruit", "p_cadre", "synergy", "一般员工招聘与干部选拔任用衔接"),
    # 引用
    ("p_reimburse", "p_trip", "reference", "费用报销引用差旅标准"),
    ("p_reimburse", "p_reception", "reference", "费用报销引用招待标准"),
    ("p_bid", "p_sanyida", "reference", "大额采购招标引用三重一大决策程序"),
    ("p_info_sec", "p_legal_risk", "reference", "信息安全引用法律风险防控要求"),
    # 细化
    ("g_reimburse", "p_reimburse", "detail", "操作指引细化报销办法"),
    ("g_proc", "p_bid", "detail", "操作指引细化招标实施"),
    # 替代
    ("p_safety_resp", "p_safety_resp_old", "supersede", "v2016 替代 v2010 旧版"),
]


# ── 业务流程（mermaid）──────────────────────────────────────────────────
PROCESSES = [
    dict(policy_id="p_sanyida", name='"三重一大"决策流程', roles="党委会,董事会,总经理办公会",
         trigger="重大决策/重要人事/重大项目/大额资金",
         mermaid="""flowchart TD
    A[事项提出] --> B{是否属于三重一大?}
    B -->|否| C[按常规权限决策]
    B -->|是| D[列入党委会/董事会前置研究]
    D --> E[集体讨论表决]
    E --> F{达到规定人数?}
    F -->|否| G[重新组织审议]
    F -->|是| H[形成决议并记录]
    H --> I[执行与督办]
    I --> J[事后评估与备案]"""),
    dict(policy_id="p_reimburse", name="费用报销审批流程", roles="经办人,部门负责人,分管领导,总经理,财务",
         trigger="费用发生完毕申请报销",
         mermaid="""flowchart TD
    A[经办人填报报销单] --> B{金额≤2000?}
    B -->|是| C[部门负责人审批]
    B -->|否| D{金额≤20000?}
    D -->|是| E[分管领导审批]
    D -->|否| F[总经理审批]
    C --> G[财务审核票据]
    E --> G
    F --> G
    G --> H{审核通过?}
    H -->|是| I[出纳付款]
    H -->|否| A"""),
    dict(policy_id="p_bid", name="采购招标审批流程", roles="需求部门,采购部,评标委员会,定标决策层",
         trigger="采购需求立项",
         mermaid="""flowchart TD
    A[需求部门提报采购计划] --> B{金额<10万?}
    B -->|是| C[询比价采购]
    B -->|否| D{金额<100万?}
    D -->|是| E[竞争性谈判]
    D -->|否| F[公开招标]
    F --> G[组建评标委员会]
    G --> H[评标打分]
    H --> I{属于三重一大?}
    I -->|是| J[集体定标]
    I -->|否| K[授权定标]
    C --> L[签订合同]
    E --> L
    J --> L
    K --> L"""),
    dict(policy_id="p_contract", name="合同审批会签流程", roles="承办部门,合规风控,财务,分管领导",
         trigger="合同文本起草完成",
         mermaid="""flowchart TD
    A[承办部门起草合同] --> B[合规风控部法律审查]
    B --> C{法律风险可控?}
    C -->|否| D[退回修改]
    C -->|是| E[财务部审核]
    D --> A
    E --> F{金额超授权?}
    F -->|是| G[分管领导/总经理审批]
    F -->|否| H[部门负责人审批]
    G --> I[用印签订]
    H --> I
    I --> J[归档备案]"""),
    dict(policy_id="p_basic_inv", name="投资决策流程", roles="投资部,战略委员会,董事会",
         trigger="投资项目立项",
         mermaid="""flowchart TD
    A[投资机会筛选] --> B[开展尽职调查]
    B --> C[编制可研报告]
    C --> D{预估投资额}
    D --> E{授权范围内?}
    E -->|是| F[总经理办公会决策]
    E -->|否| G[战略委员会审议]
    G --> H[董事会决策]
    F --> I[实施投资]
    H --> I
    I --> J[投后管理与评价]"""),
    dict(policy_id="p_safety_emerg", name="安全事故报告与处置流程", roles="现场人员,安全环保部,应急指挥部,主要负责人",
         trigger="安全事故发生",
         mermaid="""flowchart TD
    A[事故发生] --> B[现场先期处置与救人]
    B --> C[1小时内报告安全环保部]
    C --> D{事故等级}
    D -->|一般| E[部门级处置]
    D -->|较大及以上| F[启动应急指挥部]
    F --> G[按规定上报上级与监管]
    E --> H[事故调查]
    G --> H
    H --> I[整改与责任追究]"""),
    dict(policy_id="p_recruit", name="员工招聘流程", roles="用人部门,人力资源部,面试小组",
         trigger="年度招聘计划/临时用工需求",
         mermaid="""flowchart TD
    A[用人部门提出需求] --> B[核对编制与计划]
    B --> C[发布招聘信息]
    C --> D[简历筛选]
    D --> E[笔试]
    E --> F[面试]
    F --> G[背景调查与体检]
    G --> H{符合录用条件?}
    H -->|是| I[审批录用]
    H -->|否| C
    I --> J[签订合同入职]"""),
    dict(policy_id="p_performance", name="绩效考核流程", roles="员工,直接上级,部门,人力资源部",
         trigger="考核周期到期",
         mermaid="""flowchart TD
    A[下达周期绩效目标] --> B[过程跟踪记录]
    B --> C[员工自评]
    C --> D[直接上级评分]
    D --> E[部门平衡审核]
    E --> F[绩效面谈反馈]
    F --> G{申诉?}
    G -->|是| H[申诉复核]
    G -->|否| I[结果归档]
    H --> I
    I --> J[结果应用于薪酬/晋升]"""),
    dict(policy_id="p_basic_gov", name="制度修订流程", roles="起草部门,合规风控,制度管理委员会,决策层",
         trigger="制度到期/法规变化/管理需要",
         mermaid="""flowchart TD
    A[提出修订立项] --> B[调研与起草修订稿]
    B --> C[征求相关部门意见]
    C --> D[合规风控合法性审查]
    D --> E{基本及以上制度?}
    E -->|是| F[制度管理委员会审议]
    E -->|否| G[分管领导审批]
    F --> H[决策层审议发布]
    G --> I[发布实施]
    H --> I
    I --> J[宣贯与旧版废止]"""),
    dict(policy_id="p_party_rule", name="党委会决策流程", roles="党委书记,党委委员,列席人员",
         trigger="需要党委决定的重大事项",
         mermaid="""flowchart TD
    A[确定议题与材料] --> B[会前送达党委委员]
    B --> C[党委会研究讨论]
    C --> D{按民主集中制表决}
    D --> E{达到应到委员半数?}
    E -->|否| F[延期重新召开]
    E -->|是| G[形成党委会决议]
    G --> H[决议执行与督查]"""),
]


def seed_all(force: bool = False):
    """填充示例数据。force=True 时先清空再重建。"""
    db.init_db()
    with db._lock, db._conn() as c:
        existing = c.execute("SELECT COUNT(*) AS n FROM policy").fetchone()["n"]
        if existing and not force:
            return {"seeded": False, "count": existing, "message": "已有数据，跳过（force=True 可重置）"}
        if force:
            c.execute("DELETE FROM policy_process")
            c.execute("DELETE FROM policy_relation")
            c.execute("DELETE FROM policy_analysis")
            c.execute("DELETE FROM policy")

        now = db._now()
        for p in POLICIES:
            c.execute(
                """INSERT INTO policy
                   (id, code, title, category, level, department, version,
                    effective_date, expire_date, status, keywords, summary,
                    parent_id, content_ref, created_at, updated_at)
                   VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                (
                    p["id"], p.get("code"), p["title"], p["category"], p["level"],
                    p.get("department"), p.get("version"), p.get("effective_date"),
                    p.get("expire_date"), p.get("status", "effective"),
                    p.get("keywords", ""), p.get("summary", ""),
                    p.get("parent_id"), None, now, now,
                ),
            )
        # supersede 旧版（虚拟旧制度用于演示替代关系，不存在则跳过）
        rel_to_insert = [(s, t, typ, note) for (s, t, typ, note) in RELATIONS]
        valid_ids = {p["id"] for p in POLICIES}
        for (s, t, typ, note) in rel_to_insert:
            if s in valid_ids and t in valid_ids:
                rid = "r_" + str(abs(hash(s + t + typ)) % (10**10))
                c.execute(
                    "INSERT OR IGNORE INTO policy_relation (id, source_id, target_id, type, note, weight) VALUES (?,?,?,?,?,1)",
                    (str(rid), s, t, typ, note),
                )
        for proc in PROCESSES:
            pid = "proc_" + str(abs(hash(proc["name"])) % (10**10))
            c.execute(
                "INSERT OR IGNORE INTO policy_process (id, policy_id, name, mermaid, trigger, roles, steps_json) VALUES (?,?,?,?,?,?,?)",
                (
                    str(pid), proc.get("policy_id"), proc["name"], proc["mermaid"],
                    proc.get("trigger"), proc.get("roles"), json.dumps(proc.get("steps", []), ensure_ascii=False),
                ),
            )
    return {"seeded": True, "count": len(POLICIES), "processes": len(PROCESSES), "relations": len(RELATIONS)}
