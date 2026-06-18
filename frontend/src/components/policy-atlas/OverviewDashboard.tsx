import { useMemo } from 'react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line, Legend,
} from 'recharts';
import type { Overview, PolicyConstants } from '../../types/policyAtlas';

interface Props {
  overview: Overview;
  constants: PolicyConstants;
  onOpenGraph: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  effective: '#16a34a', revising: '#ca8a04', expiring: '#ea580c',
  abolished: '#dc2626', draft: '#94a3b8',
};

const OverviewDashboard: React.FC<Props> = ({ overview, constants }) => {
  const levelData = useMemo(
    () => constants.levels
      .map(l => ({ name: l.label, value: overview.byLevel[l.key] || 0, color: l.color }))
      .filter(d => d.value > 0),
    [constants, overview],
  );
  const categoryData = useMemo(
    () => Object.entries(overview.byCategory)
      .map(([k, v]) => ({ name: k, value: v }))
      .sort((a, b) => b.value - a.value),
    [overview],
  );
  const statusData = useMemo(
    () => constants.statuses.map(s => ({ ...s, value: overview.byStatus[s.key] || 0 })),
    [constants, overview],
  );
  const yearlyData = useMemo(
    () => Object.entries(overview.yearlyTrend).map(([year, count]) => ({ year, count })),
    [overview],
  );

  return (
    <div className="pa-grid">
      <div className="pa-grid pa-grid--4" style={{ gridTemplateColumns: 'repeat(4,1fr)' }}>
        <div className="pa-card pa-kpi">
          <div className="pa-kpi__value">{overview.total}</div>
          <div className="pa-kpi__label">制度总数</div>
          <div className="pa-kpi__sub">覆盖 {Object.keys(overview.byCategory).length} 个治理领域</div>
        </div>
        <div className="pa-card pa-kpi">
          <div className="pa-kpi__value" style={{ color: 'var(--color-success)' }}>{overview.byStatus.effective || 0}</div>
          <div className="pa-kpi__label">现行有效</div>
          <div className="pa-kpi__sub">占比 {Math.round(((overview.byStatus.effective || 0) / overview.total) * 100)}%</div>
        </div>
        <div className="pa-card pa-kpi">
          <div className="pa-kpi__value" style={{ color: 'var(--color-danger)' }}>{overview.conflictTotal}</div>
          <div className="pa-kpi__label">制度冲突</div>
          <div className="pa-kpi__sub">关系总数 {overview.relationTotal}</div>
        </div>
        <div className="pa-card pa-kpi">
          <div className="pa-kpi__value" style={{ color: 'var(--color-warning)' }}>
            {(overview.byStatus.expiring || 0) + (overview.byStatus.revising || 0)}
          </div>
          <div className="pa-kpi__label">待修订/即将到期</div>
          <div className="pa-kpi__sub">需重点治理</div>
        </div>
      </div>

      <div className="pa-grid pa-grid--2">
        <div className="pa-card">
          <h4 className="pa-card__title">效力层级分布</h4>
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={levelData} dataKey="value" nameKey="name" cx="50%" cy="50%"
                   outerRadius={85} label={(e: any) => `${e.name} ${e.value}`}>
                {levelData.map((d, i) => <Cell key={i} fill={d.color} />)}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
        <div className="pa-card">
          <h4 className="pa-card__title">生命周期状态</h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 12 }}>
            {statusData.map(s => (
              <div key={s.key}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--fs-xs)', marginBottom: 4 }}>
                  <span style={{ color: 'var(--color-text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ width: 8, height: 8, borderRadius: 2, background: STATUS_COLORS[s.key] }} />
                    {s.label}
                  </span>
                  <span style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{s.value}</span>
                </div>
                <div style={{ height: 8, background: 'var(--color-bg-subtle)', borderRadius: 4, overflow: 'hidden' }}>
                  <div style={{ width: `${overview.total ? (s.value / overview.total) * 100 : 0}%`, height: '100%', background: STATUS_COLORS[s.key] }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="pa-grid pa-grid--2">
        <div className="pa-card">
          <h4 className="pa-card__title">各治理领域制度数量</h4>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={categoryData} layout="vertical" margin={{ left: 20, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={84} tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="pa-card">
          <h4 className="pa-card__title">年度发布趋势</h4>
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={yearlyData} margin={{ left: -10, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="count" name="发布数量" stroke="#2563eb" strokeWidth={2}
                    dot={{ r: 3 }} activeDot={{ r: 5 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};

export default OverviewDashboard;
