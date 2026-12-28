import { useMutation, useQueryClient } from '@tanstack/react-query';
import { logEvent } from '../analytics.js';
import { isLimitError } from '../api/client.js';
import type { ProjectView } from '../api/ProjectView.js';
import { localQueryKeys, queryKeys } from '../api/queries.js';
import { useAuth } from '../auth/AuthProvider.js';
import { saveBlob } from '../download/saveBlob.js';
import { saveToDownloads } from '../download/saveToDownloads.js';
import {
  deleteLocalProject,
  importLocalBundle,
  isLocalProjectId,
  listLocalProjects,
  localProjectBundle,
} from '../local/localProjects.js';
import { isNativeApp } from '../platform.js';
import { accountProjectBundle, importBundleToAccount } from './accountTransfer.js';
import type { ImportOutcome } from './ImportOutcome.js';
import type { MoveOutcome } from './MoveOutcome.js';
import { projectFileName, readProjectFile, writeProjectFile } from './projectFile.js';

const message = (err: unknown) => (err instanceof Error ? err.message : 'Something went wrong.');

/** Resolves to the name the file was saved under in the Android app, or null on the website and when the Save dialog is backed out of. */
export function useExportProject() {
  return useMutation({
    networkMode: 'always',
    mutationFn: async (view: ProjectView): Promise<string | null> => {
      const local = isLocalProjectId(view.project.id);
      const bundle = local ? await localProjectBundle(view.project.id) : await accountProjectBundle(view);
      const file = await writeProjectFile(bundle);
      const filename = projectFileName(view.project.name);
      logEvent('project_exported', { storage: local ? 'device' : 'account' });
      if (!isNativeApp) {
        await saveBlob(file, filename);
        return null;
      }
      return (await saveToDownloads(file, filename))?.name ?? null;
    },
  });
}

/** Signed in, files become projects in the account; signed out, projects on this device. */
export function useImportProjectFiles() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    networkMode: 'always',
    mutationFn: async (files: File[]): Promise<ImportOutcome> => {
      const outcome: ImportOutcome = { imported: [], failed: [] };
      for (const file of files) {
        try {
          const bundle = await readProjectFile(file);
          if (accessToken === null) {
            await importLocalBundle(bundle);
            void navigator.storage.persist();
          } else {
            await importBundleToAccount(bundle, accessToken);
          }
          outcome.imported.push(bundle.name);
          logEvent('project_imported', { storage: accessToken === null ? 'device' : 'account' });
        } catch (err) {
          outcome.failed.push({ fileName: file.name, message: message(err), overLimit: isLimitError(err) });
        }
      }
      return outcome;
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: localQueryKeys.all });
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}

/** Moves every project saved on this device into the signed-in account, oldest first, and stops at the first that doesn't fit. */
export function useMoveDeviceProjects() {
  const { accessToken } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<MoveOutcome> => {
      const token = accessToken!;
      const projects = (await listLocalProjects()).reverse();
      let moved = 0;
      for (const project of projects) {
        try {
          await importBundleToAccount(await localProjectBundle(project.id), token);
        } catch (error) {
          logEvent('device_projects_moved', { outcome: moved === 0 ? 'none' : 'some' });
          return { moved, stopped: { projectName: project.name, error } };
        }
        await deleteLocalProject(project.id);
        moved += 1;
      }
      logEvent('device_projects_moved', { outcome: 'all' });
      return { moved };
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: localQueryKeys.all });
      void qc.invalidateQueries({ queryKey: queryKeys.projects });
      void qc.invalidateQueries({ queryKey: queryKeys.account });
    },
  });
}
