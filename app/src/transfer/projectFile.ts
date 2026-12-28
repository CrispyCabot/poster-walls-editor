import { PROJECT_FILE_FORMAT, PROJECT_FILE_VERSION, type ProjectFile, ProjectFileSchema } from '@pwe/shared';
import { blobToDataUrl } from './blobToDataUrl.js';
import type { ProjectBundle } from './ProjectBundle.js';

/** Pictures make the file large; past this a phone's memory is the risk, not the format. */
export const PROJECT_FILE_MAX_BYTES = 250 * 1024 * 1024;

const PROJECT_FILE_SUFFIX = '.poster-walls.json';

export function projectFileName(projectName: string): string {
  const slug = projectName
    .trim()
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${slug === '' ? 'project' : slug}${PROJECT_FILE_SUFFIX}`;
}

export async function writeProjectFile(bundle: ProjectBundle): Promise<Blob> {
  const images: Record<string, string> = {};
  for (const [key, blob] of bundle.images) images[key] = await blobToDataUrl(blob);
  const file: ProjectFile = {
    format: PROJECT_FILE_FORMAT,
    formatVersion: PROJECT_FILE_VERSION,
    exportedAt: new Date().toISOString(),
    project: {
      name: bundle.name,
      walls: bundle.walls,
      posters: bundle.posters,
      placementsByWall: bundle.placementsByWall,
      wallPhotos: bundle.wallPhotos,
    },
    images,
  };
  return new Blob([JSON.stringify(file)], { type: 'application/json' });
}

const notAProjectFile = (name: string) => new Error(`${name} isn't a Poster Walls project file.`);

export async function readProjectFile(file: File): Promise<ProjectBundle> {
  if (file.size > PROJECT_FILE_MAX_BYTES) throw new Error(`${file.name} is too large to import.`);
  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch (err) {
    if (err instanceof SyntaxError) throw notAProjectFile(file.name);
    throw err;
  }
  const parsed = ProjectFileSchema.safeParse(json);
  if (!parsed.success) {
    const custom = parsed.error.issues.find((i) => i.code === 'custom');
    throw custom === undefined ? notAProjectFile(file.name) : new Error(`${file.name} can't be imported. ${custom.message}`);
  }
  const { project, images } = parsed.data;
  const blobs = new Map<string, Blob>();
  for (const [key, url] of Object.entries(images)) blobs.set(key, await (await fetch(url)).blob());
  return { ...project, images: blobs };
}
