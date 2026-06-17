// 制度全景（Policy Atlas）类型定义

export interface PolicyLevel { key: string; label: string; color: string; }
export interface PolicyCategory { key: string; label: string; color: string; }
export interface PolicyStatus { key: string; label: string; color: string; }
export interface PolicyRelationType { key: string; label: string; color: string; }

export interface PolicyConstants {
  levels: PolicyLevel[];
  categories: PolicyCategory[];
  statuses: PolicyStatus[];
  relationTypes: PolicyRelationType[];
}

export interface Policy {
  id: string;
  code: string;
  title: string;
  category: string;
  level: string;
  levelLabel: string;
  department: string;
  version: string;
  effectiveDate: string;
  expireDate: string;
  status: string;
  statusLabel: string;
  keywords: string[];
  summary: string;
  parentId: string | null;
  relations?: PolicyRelation[];
  processes?: PolicyProcess[];
}

export interface PolicyRelation {
  id: string;
  source: string;
  target: string;
  type: string;
  typeLabel: string;
  note: string;
  weight?: number;
}

export interface PolicyProcess {
  id: string;
  policyId: string;
  name: string;
  mermaid: string;
  trigger: string;
  roles: string[];
  steps: any[];
}

export interface Overview {
  total: number;
  byLevel: Record<string, number>;
  byCategory: Record<string, number>;
  byStatus: Record<string, number>;
  relationTotal: number;
  conflictTotal: number;
  processTotal: number;
  yearlyTrend: Record<string, number>;
}

export interface HierarchyNode extends Policy {
  children?: HierarchyNode[];
}

export interface Hierarchy {
  levels: PolicyLevel[];
  tree: HierarchyNode[];
}

export interface GraphNode {
  id: string;
  label: string;
  category: string;
  level: string;
  status: string;
  department: string;
  code: string;
}

export interface GraphEdge {
  source: string;
  target: string;
  type: string;
  note: string;
}

export interface GraphData {
  nodes: GraphNode[];
  edges: GraphEdge[];
  levelColors: Record<string, string>;
  categoryColors: Record<string, string>;
  relationColors: Record<string, string>;
}

export interface Matrix {
  categories: string[];
  levels: { key: string; label: string }[];
  grid: Record<string, Record<string, number>>;
  ids: Record<string, Record<string, string[]>>;
}

export interface Lifecycle {
  statuses: PolicyStatus[];
  groups: Record<string, Policy[]>;
}

// ── AI 分析事件 ───────────────────────────────────────────────────────
export type AnalysisItem =
  | { type: 'coverage_gap'; category: string; missingLevels: string[]; severity: 'high' | 'medium' | 'low'; title: string; desc: string }
  | { type: 'aging_warning'; policyIds: string[]; avgAge: number; count: number; severity: string; title: string; desc: string }
  | { type: 'conflict_hotspot'; policyIds: string[]; count: number; severity: string; title: string; desc: string; details?: PolicyRelation[] }
  | { type: 'recommendation'; priority: string; title: string; desc: string; target_codes: string[]; target_ids: string[] };
