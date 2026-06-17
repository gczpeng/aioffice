/**
 * 制度全景数据 hook：一次性拉取全部视图所需数据。
 */
import { useState, useEffect, useCallback } from 'react';
import { policyAtlasApi } from '../api/policyAtlasApi';
import type {
  PolicyConstants, Overview, Hierarchy, GraphData, Matrix, Lifecycle, PolicyProcess,
} from '../types/policyAtlas';

interface PolicyAtlasData {
  constants: PolicyConstants | null;
  overview: Overview | null;
  hierarchy: Hierarchy | null;
  graph: GraphData | null;
  matrix: Matrix | null;
  lifecycle: Lifecycle | null;
  processes: PolicyProcess[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
}

export function usePolicyAtlas(): PolicyAtlasData {
  const [state, setState] = useState<Omit<PolicyAtlasData, 'refresh'>>({
    constants: null, overview: null, hierarchy: null, graph: null,
    matrix: null, lifecycle: null, processes: [], loading: true, error: null,
  });

  const load = useCallback(async () => {
    setState(s => ({ ...s, loading: true, error: null }));
    try {
      const [constants, overview, hierarchy, graph, matrix, lifecycle, processes] = await Promise.all([
        policyAtlasApi.constants(),
        policyAtlasApi.overview(),
        policyAtlasApi.hierarchy(),
        policyAtlasApi.graph(),
        policyAtlasApi.matrix(),
        policyAtlasApi.lifecycle(),
        policyAtlasApi.processes(),
      ]);
      setState({ constants, overview, hierarchy, graph, matrix, lifecycle, processes, loading: false, error: null });
    } catch (e: any) {
      setState(s => ({ ...s, loading: false, error: e?.message || '加载失败' }));
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return { ...state, refresh: load };
}
