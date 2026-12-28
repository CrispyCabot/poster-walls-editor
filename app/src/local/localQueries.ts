import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { logEvent } from '../analytics.js';
import { localQueryKeys } from '../api/queries.js';
import { createLocalProject, localProjectPreviews, localUsage } from './localProjects.js';

export function useLocalProjectPreviews() {
  return useQuery({ queryKey: localQueryKeys.previews, queryFn: localProjectPreviews, networkMode: 'always' });
}

export function useLocalUsage() {
  return useQuery({ queryKey: localQueryKeys.usage, queryFn: localUsage, networkMode: 'always' });
}

export function useCreateLocalProject() {
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: createLocalProject,
    onSuccess: () => {
      // Asks the browser not to clear the device's projects when it runs low on space.
      void navigator.storage.persist();
      logEvent('project_created', {});
      void qc.invalidateQueries({ queryKey: localQueryKeys.all });
    },
  });
}
