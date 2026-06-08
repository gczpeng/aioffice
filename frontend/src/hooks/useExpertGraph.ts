import { useState, useEffect, useCallback } from 'react';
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
    const node = await res.json();
    await fetchGraph();
    return node;
  }, [fetchGraph]);

  const deleteNode = useCallback(async (id: string) => {
    await fetch(`${API_BASE}/api/expert/nodes/${id}`, { method: 'DELETE' });
    if (selectedNodeId === id) setSelectedNodeId(null);
    await fetchGraph();
    await fetchStats();
  }, [fetchGraph, fetchStats, selectedNodeId]);

  const createEdge = useCallback(async (source_id: string, target_id: string, type: string, properties?: Record<string, any>) => {
    const res = await fetch(`${API_BASE}/api/expert/edges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source_id, target_id, type, properties }),
    });
    const edge = await res.json();
    await fetchGraph();
    await fetchStats();
    return edge;
  }, [fetchGraph, fetchStats]);

  const deleteEdge = useCallback(async (id: string) => {
    await fetch(`${API_BASE}/api/expert/edges/${id}`, { method: 'DELETE' });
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
    const result = await res.json();
    await fetchGraph();
    await fetchStats();
    return result;
  }, [fetchGraph, fetchStats]);

  // Derived: selected node and its connected edges
  const selectedNode = selectedNodeId ? graph.nodes.find(n => n.id === selectedNodeId) || null : null;
  const selectedNodeEdges = selectedNodeId
    ? graph.edges.filter(e => e.source_id === selectedNodeId || e.target_id === selectedNodeId)
    : [];

  // Build neighbor map for highlighting
  const getNeighborIds = useCallback((nodeId: string): Set<string> => {
    const neighbors = new Set<string>();
    for (const e of graph.edges) {
      if (e.source_id === nodeId) neighbors.add(e.target_id);
      if (e.target_id === nodeId) neighbors.add(e.source_id);
    }
    return neighbors;
  }, [graph.edges]);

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
