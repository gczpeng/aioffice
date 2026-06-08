import { useState, useEffect, useCallback, useMemo } from 'react';
import type { ExpertGraph, GraphNode, GraphEdge, GraphStats } from '../types/expert';

const API_BASE = import.meta.env.VITE_API_BASE_URL || `http://${window.location.hostname}:8000`;

export function useExpertGraph() {
  const [graph, setGraph] = useState<ExpertGraph>({ nodes: [], edges: [] });
  const [stats, setStats] = useState<GraphStats>({ total_nodes: 0, total_edges: 0, nodes_by_type: {}, edges_by_type: {} });
  const [loading, setLoading] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  const fetchGraph = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/expert/graph`);
      const data = await res.json();
      setGraph(data);
    } catch (e) {
      console.error('Failed to fetch graph', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/api/expert/stats`);
      const data = await res.json();
      setStats(data);
    } catch (e) {
      console.error('Failed to fetch stats', e);
    }
  }, []);

  useEffect(() => {
    fetchGraph();
    fetchStats();
  }, [fetchGraph, fetchStats]);

  const createNode = useCallback(async (type: string, label: string, properties?: Record<string, any>) => {
    const res = await fetch(`${API_BASE}/api/expert/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, label, properties }),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    const node = await res.json();
    await fetchGraph();
    await fetchStats();
    return node;
  }, [fetchGraph, fetchStats]);

  const updateNode = useCallback(async (id: string, label?: string, properties?: Record<string, any>) => {
    const res = await fetch(`${API_BASE}/api/expert/nodes/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label, properties }),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    const node = await res.json();
    await fetchGraph();
    return node;
  }, [fetchGraph]);

  const deleteNode = useCallback(async (id: string) => {
    const res = await fetch(`${API_BASE}/api/expert/nodes/${id}`, { method: 'DELETE' });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    setSelectedNodeId(prev => prev === id ? null : prev);
    await fetchGraph();
    await fetchStats();
  }, [fetchGraph, fetchStats]);

  const createEdge = useCallback(async (source_id: string, target_id: string, type: string, properties?: Record<string, any>) => {
    const res = await fetch(`${API_BASE}/api/expert/edges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_id, target_id, type, properties }),
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    const edge = await res.json();
    await fetchGraph();
    await fetchStats();
    return edge;
  }, [fetchGraph, fetchStats]);

  const deleteEdge = useCallback(async (id: string) => {
    const res = await fetch(`${API_BASE}/api/expert/edges/${id}`, { method: 'DELETE' });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    await fetchGraph();
    await fetchStats();
  }, [fetchGraph, fetchStats]);

  const importXlsx = useCallback(async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch(`${API_BASE}/api/expert/import/xlsx`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) { const err = await res.json().catch(() => ({})); throw new Error(err.detail || 'Request failed'); }
    const result = await res.json();
    await fetchGraph();
    await fetchStats();
    return result;
  }, [fetchGraph, fetchStats]);

  // Derived: selected node and its connected edges (memoized)
  const selectedNode = useMemo(() =>
    selectedNodeId ? graph.nodes.find(n => n.id === selectedNodeId) || null : null,
    [selectedNodeId, graph.nodes]);

  const selectedNodeEdges = useMemo(() =>
    selectedNodeId
      ? graph.edges.filter(e => e.source_id === selectedNodeId || e.target_id === selectedNodeId)
      : [],
    [selectedNodeId, graph.edges]);

  // Pre-computed adjacency map (O(1) lookup instead of iterating all edges on every hover)
  const adjacencyMap = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const e of graph.edges) {
      if (!map.has(e.source_id)) map.set(e.source_id, new Set());
      if (!map.has(e.target_id)) map.set(e.target_id, new Set());
      map.get(e.source_id)!.add(e.target_id);
      map.get(e.target_id)!.add(e.source_id);
    }
    return map;
  }, [graph.edges]);

  const getNeighborIds = useCallback((nodeId: string): Set<string> => {
    return adjacencyMap.get(nodeId) || new Set();
  }, [adjacencyMap]);

  return {
    graph, stats, loading,
    selectedNodeId, selectedNode, selectedNodeEdges,
    setSelectedNodeId,
    createNode, updateNode, deleteNode,
    createEdge, deleteEdge,
    importXlsx, fetchGraph, fetchStats,
    getNeighborIds,
  };
}
