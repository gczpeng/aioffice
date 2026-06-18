import type { Matrix } from '../../types/policyAtlas';

interface Props {
  matrix: Matrix;
  highlightIds: Set<string>;
  onSelectPolicy: (id: string) => void;
}

// 按数量映射背景色深浅（主蓝渐变）
function cellBg(count: number, max: number): string {
  if (!count) return '#f1f5f9';
  const t = Math.max(0.18, count / Math.max(max, 1));
  // 从浅蓝到主蓝
  const alpha = 0.2 + t * 0.8;
  return `rgba(37,99,235,${alpha.toFixed(2)})`;
}

const CategoryMatrix: React.FC<Props> = ({ matrix, highlightIds, onSelectPolicy }) => {
  const max = Math.max(1, ...Object.values(matrix.grid).flatMap(row => Object.values(row)));

  return (
    <div className="pa-card" style={{ overflow: 'auto' }}>
      <h4 className="pa-card__title">
        治理领域 × 效力层级 覆盖矩阵
        <span style={{ fontWeight: 400, color: 'var(--color-text-disabled)', fontSize: 'var(--fs-caption)', marginLeft: 6 }}>
          （颜色深浅=制度数量，灰格=覆盖缺口）
        </span>
      </h4>
      <table className="pa-matrix">
        <thead>
          <tr>
            <th className="pa-matrix__cat">治理领域 ＼ 层级</th>
            {matrix.levels.map(l => <th key={l.key}>{l.label}</th>)}
            <th>合计</th>
          </tr>
        </thead>
        <tbody>
          {matrix.categories.map(cat => {
            const rowTotal = matrix.levels.reduce((s, l) => s + (matrix.grid[cat]?.[l.key] || 0), 0);
            return (
              <tr key={cat}>
                <td className="pa-matrix__cat">{cat}</td>
                {matrix.levels.map(l => {
                  const count = matrix.grid[cat]?.[l.key] || 0;
                  const ids = matrix.ids[cat]?.[l.key] || [];
                  const highlighted = ids.some(id => highlightIds.has(id));
                  if (!count) {
                    return (
                      <td key={l.key}>
                        <div className="pa-matrix__cell pa-matrix__cell--empty" title={`${cat} · ${l.label}：覆盖缺口`}>—</div>
                      </td>
                    );
                  }
                  return (
                    <td key={l.key}>
                      <div
                        className={`pa-matrix__cell ${highlighted ? 'pa-matrix__cell--flash' : ''}`}
                        style={{ background: cellBg(count, max) }}
                        title={`${cat} · ${l.label}：${count} 项`}
                        onClick={() => ids[0] && onSelectPolicy(ids[0])}
                      >
                        {count}
                      </div>
                    </td>
                  );
                })}
                <td>
                  <div style={{ fontWeight: 600, color: 'var(--color-text-primary)', fontSize: 'var(--fs-xs)' }}>{rowTotal}</div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default CategoryMatrix;
