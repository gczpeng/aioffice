import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import type { GraphStats } from '../../types/expert';

interface Props {
  stats: GraphStats;
}

const COLORS = ['#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#0d9488', '#dc2626', '#ca8a04'];

const NODE_TYPE_LABELS: Record<string, string> = {
  person: '人物', skill: '技能', org: '机构', project: '项目', education: '教育'
};

const EDGE_LABELS: Record<string, string> = {
  HAS_SKILL: '技能', BELONGS_TO: '单位', WORKED_ON: '项目',
  EDUCATED_AT: '教育', COLLABORATED_WITH: '合作',
};

const ExpertCharts: React.FC<Props> = ({ stats }) => {
  // Pie chart: nodes by type
  const pieData = Object.entries(stats.nodes_by_type || {}).map(([type, count]) => ({
    name: NODE_TYPE_LABELS[type] || type,
    value: count,
  }));

  // Bar chart: edges by type
  const barData = Object.entries(stats.edges_by_type || {}).map(([type, count]) => ({
    name: EDGE_LABELS[type] || type,
    count,
  }));

  return (
    <div className="ed-charts-container">
      <div className="ed-chart-section">
        <h4>节点分布</h4>
        <ResponsiveContainer width="100%" height={200}>
          <PieChart>
            <Pie data={pieData} cx="50%" cy="50%" outerRadius={70} dataKey="value" label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`} labelLine={false}>
              {pieData.map((_, index) => (
                <Cell key={index} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="ed-chart-section">
        <h4>关系分布</h4>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={barData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="name" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} />
            <Tooltip />
            <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export default ExpertCharts;
