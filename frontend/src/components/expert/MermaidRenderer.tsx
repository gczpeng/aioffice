import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose' });

interface Props {
  chart: string;
}

const MermaidRenderer: React.FC<Props> = ({ chart }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const id = useRef(`mermaid-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    const render = async () => {
      if (!containerRef.current) return;
      try {
        const { svg } = await mermaid.render(id.current, chart);
        containerRef.current.innerHTML = svg;
        setError(null);
      } catch (e) {
        setError('流程图渲染失败');
      }
    };
    render();
  }, [chart]);

  if (error) return <div style={{ color: 'var(--color-danger)', fontSize: 'var(--fs-xs)' }}>{error}</div>;
  return <div ref={containerRef} className="mermaid-container" />;
};

export default MermaidRenderer;
