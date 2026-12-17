import { useQuery } from '@tanstack/react-query';
import { loadSavedProjectList, loadSavedProjectView } from './offlineStore.js';

/** Reads from the device, so they run while offline and are read again on every visit. */
const deviceRead = { networkMode: 'always', gcTime: 0 } as const;

export function useSavedProjectView(id: string) {
  return useQuery({ queryKey: ['offline', 'projects', id], queryFn: () => loadSavedProjectView(id), ...deviceRead });
}

export function useSavedProjectList() {
  return useQuery({ queryKey: ['offline', 'projects'], queryFn: loadSavedProjectList, ...deviceRead });
}
