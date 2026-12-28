import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { type ProjectPreview, imagePath } from '@pwe/shared';
import type { ProjectView } from '../api/ProjectView.js';
import { getConfig } from '../config.js';
import type { OfflineIndex } from './OfflineIndex.js';
import type { SavedProjectList } from './SavedProjectList.js';
import type { SavedProjectView } from './SavedProjectView.js';

const ROOT = 'offline';
const INDEX_FILE = 'index.json';
const PROJECT_LIST = `${ROOT}/projects.json`;
const IMAGES = `${ROOT}/images`;
const directory = Directory.Data;

const emptyIndex = (): OfflineIndex => ({ ownerSub: null, projects: {}, images: [], hasProjectList: false });

let index = emptyIndex();
let savedImages = new Set<string>();
let imagesUrl = '';
let queue: Promise<void> = Promise.resolve();

/** Reads what is saved on the device. Runs once, before the app renders, so saved images are used from the first paint. */
export async function loadOfflineStore(): Promise<void> {
  imagesUrl = Capacitor.convertFileSrc((await Filesystem.getUri({ path: IMAGES, directory })).uri);
  if (!(await rootExists())) return;
  const { files } = await Filesystem.readdir({ path: ROOT, directory });
  if (!files.some((f) => f.name === INDEX_FILE)) return;
  setIndex(await readJson<OfflineIndex>(`${ROOT}/${INDEX_FILE}`));
}

export function offlineImageUrl(imageKey: string): string | undefined {
  return savedImages.has(imageKey) ? `${imagesUrl}/${imagePath(imageKey)}` : undefined;
}

export function saveProjectView(view: ProjectView, ownerSub: string): Promise<void> {
  return serially(async () => {
    await claimFor(ownerSub);
    const imageKeys = [
      ...view.posters.flatMap((p) => (p.imageKey === undefined ? [] : [p.imageKey])),
      ...Object.values(view.wallPhotos).map((photo) => photo.imageKey),
    ];
    const saved: SavedProjectView = { savedAt: new Date().toISOString(), view };
    await writeJson(projectPath(view.project.id), saved);
    for (const key of new Set(imageKeys)) {
      if (!savedImages.has(key)) await downloadImage(key);
    }
    index.projects[view.project.id] = { savedAt: saved.savedAt, imageKeys };
    await pruneImages();
    await writeIndex();
  });
}

export function saveProjectList(projects: ProjectPreview[], ownerSub: string): Promise<void> {
  return serially(async () => {
    await claimFor(ownerSub);
    const saved: SavedProjectList = { savedAt: new Date().toISOString(), projects };
    await writeJson(PROJECT_LIST, saved);
    index.hasProjectList = true;
    await writeIndex();
  });
}

export async function loadSavedProjectView(projectId: string): Promise<SavedProjectView | null> {
  if (index.projects[projectId] === undefined) return null;
  const saved = await readJson<SavedProjectView>(projectPath(projectId));
  // Copies saved before finished wall photos existed have no wallPhotos.
  return { ...saved, view: { ...saved.view, wallPhotos: saved.view.wallPhotos ?? {} } };
}

/** The saved project list, narrowed to the projects that have a saved copy to open. */
export async function loadSavedProjectList(): Promise<SavedProjectList | null> {
  if (!index.hasProjectList) return null;
  const list = await readJson<SavedProjectList>(PROJECT_LIST);
  return { ...list, projects: list.projects.filter((p) => index.projects[p.id] !== undefined) };
}

export function forgetProject(projectId: string): Promise<void> {
  return serially(async () => {
    if (index.projects[projectId] === undefined) return;
    await Filesystem.deleteFile({ path: projectPath(projectId), directory });
    delete index.projects[projectId];
    await pruneImages();
    await writeIndex();
  });
}

export function clearOfflineCopies(): Promise<void> {
  return serially(wipe);
}

/** A save that fails must not stop the ones queued after it, so the queue swallows it; the caller still gets the rejection. */
function serially(task: () => Promise<void>): Promise<void> {
  const run = queue.then(task);
  queue = run.catch(() => undefined);
  return run;
}

async function claimFor(ownerSub: string): Promise<void> {
  if (index.ownerSub !== null && index.ownerSub !== ownerSub) await wipe();
  index.ownerSub = ownerSub;
}

async function wipe(): Promise<void> {
  if (await rootExists()) await Filesystem.rmdir({ path: ROOT, directory, recursive: true });
  setIndex(emptyIndex());
}

async function downloadImage(imageKey: string): Promise<void> {
  const res = await CapacitorHttp.get({ url: `${getConfig().imageBaseUrl}/i/${imagePath(imageKey)}`, responseType: 'blob' });
  if (res.status !== 200) throw new Error(`Saving image ${imageKey} failed with ${res.status}`);
  await Filesystem.writeFile({ path: `${IMAGES}/${imageKey}`, directory, data: res.data as string, recursive: true });
  index.images.push(imageKey);
  savedImages.add(imageKey);
}

async function pruneImages(): Promise<void> {
  const used = new Set(Object.values(index.projects).flatMap((p) => p.imageKeys));
  for (const key of index.images.filter((k) => !used.has(k))) {
    await Filesystem.deleteFile({ path: `${IMAGES}/${key}`, directory });
  }
  index.images = index.images.filter((k) => used.has(k));
  savedImages = new Set(index.images);
}

function setIndex(next: OfflineIndex): void {
  index = next;
  savedImages = new Set(next.images);
}

async function rootExists(): Promise<boolean> {
  const { files } = await Filesystem.readdir({ path: '', directory });
  return files.some((f) => f.name === ROOT);
}

const projectPath = (projectId: string) => `${ROOT}/projects/${projectId}.json`;

const writeIndex = () => writeJson(`${ROOT}/${INDEX_FILE}`, index);

async function writeJson(path: string, value: unknown): Promise<void> {
  await Filesystem.writeFile({ path, directory, data: JSON.stringify(value), encoding: Encoding.UTF8, recursive: true });
}

async function readJson<T>(path: string): Promise<T> {
  const { data } = await Filesystem.readFile({ path, directory, encoding: Encoding.UTF8 });
  return JSON.parse(data as string) as T;
}
