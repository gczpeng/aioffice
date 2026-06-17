// ── Node Types ─────────────────────────────────────────────────────────

export type NodeType = 'person' | 'skill' | 'org' | 'project' | 'education';

export interface GraphNode {
  id: string;
  type: NodeType;
  label: string;
  properties: Record<string, any>;
  created_at: number;
  updated_at: number;
}

export interface PersonProperties {
  name: string;
  title?: string;
  honors?: string;
  phone?: string;
  email?: string;
  techDomain?: string;
  techType?: string;
  techDirection?: string;
  researchFocus?: string;
  achievements?: string;
}

// ── Edge Types ─────────────────────────────────────────────────────────

export type EdgeType =
  | 'HAS_SKILL'
  | 'BELONGS_TO'
  | 'WORKED_ON'
  | 'EDUCATED_AT'
  | 'COLLABORATED_WITH'
  | 'RELATED_SKILL'
  | 'PARTNER_ORG';

export interface GraphEdge {
  id: string;
  source_id: string;
  target_id: string;
  type: EdgeType;
  properties: Record<string, any>;
  weight?: number;
}

// ── Graph ──────────────────────────────────────────────────────────────

export interface ExpertGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface GraphStats {
  total_nodes: number;
  total_edges: number;
  nodes_by_type: Record<string, number>;
  edges_by_type: Record<string, number>;
}

// ── AI Chat ────────────────────────────────────────────────────────────

export type ChatRole = 'user' | 'assistant' | 'system';
export type AIAction = 'chat' | 'search' | 'match' | 'analyze';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  timestamp: number;
  action?: AIAction;
}

// ── Extracted Profile (from AI) ────────────────────────────────────────

export interface ExtractedProfile {
  person: PersonProperties;
  skills: string[];
  org: string | null;
  education: {
    institution: string | null;
    degree: string | null;
    field: string | null;
  } | null;
  projects: Array<{
    name: string;
    role: string;
    description: string;
  }> | null;
}

// ── View Mode ──────────────────────────────────────────────────────────

export type ExpertViewMode = 'graph' | 'table';
export type AppMode = 'assistant' | 'docs' | 'reimbursement' | 'expert' | 'policy';

// ── Visual Config ──────────────────────────────────────────────────────

export const NODE_COLORS: Record<NodeType, string> = {
  person: '#2563eb',
  skill: '#16a34a',
  org: '#ea580c',
  project: '#7c3aed',
  education: '#0d9488',
};

export const NODE_LABELS: Record<NodeType, string> = {
  person: '人物',
  skill: '技能',
  org: '机构',
  project: '项目',
  education: '教育',
};

export const EDGE_COLORS: Record<string, string> = {
  HAS_SKILL: '#94a3b8',
  BELONGS_TO: '#3b82f6',
  WORKED_ON: '#7c3aed',
  EDUCATED_AT: '#0d9488',
  COLLABORATED_WITH: '#16a34a',
  RELATED_SKILL: '#a3e635',
  PARTNER_ORG: '#f97316',
};

export const PERSON_FIELD_LABELS: Record<string, string> = {
  title: '职务/职称',
  honors: '荣誉/头衔',
  phone: '联系电话',
  email: '邮箱',
  techDomain: '技术领域',
  techType: '技术类型',
  techDirection: '技术方向',
  researchFocus: '研究方向',
  achievements: '代表性成果',
};
