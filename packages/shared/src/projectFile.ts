import { z } from 'zod';
import { IdSchema } from './ids.js';
import { MAX_PLACEMENTS_PER_WALL, PlacementSchema, PosterSchema, WallPhotoSchema, WallSchema } from './schemas.js';

export const PROJECT_FILE_FORMAT = 'poster-walls-project';
export const PROJECT_FILE_VERSION = 1;

const ImageDataUrlSchema = z.string().regex(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/, 'must be a base64 image data URL');

/**
 * One project in a file people keep and import again, signed in or not.
 * Pictures travel inside it as data URLs, keyed by the image keys the posters and wall photos use.
 */
export const ProjectFileSchema = z
  .object({
    format: z.literal(PROJECT_FILE_FORMAT),
    formatVersion: z.literal(PROJECT_FILE_VERSION),
    exportedAt: z.string(),
    project: z.object({
      name: z.string().min(1).max(200),
      walls: z.array(WallSchema).max(100),
      posters: z.array(PosterSchema).max(1000),
      placementsByWall: z.record(IdSchema, z.array(PlacementSchema).max(MAX_PLACEMENTS_PER_WALL)),
      wallPhotos: z.record(IdSchema, WallPhotoSchema),
    }),
    images: z.record(z.string().max(300), ImageDataUrlSchema),
  })
  .superRefine(({ project, images }, ctx) => {
    const wallIds = new Set(project.walls.map((w) => w.id));
    const posterIds = new Set(project.posters.map((p) => p.id));
    const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
    if (wallIds.size !== project.walls.length || posterIds.size !== project.posters.length) issue('Wall and poster ids must be unique.');
    for (const [wallId, placements] of Object.entries(project.placementsByWall)) {
      if (!wallIds.has(wallId)) issue(`Placements name a wall that isn't in the file.`);
      if (placements.some((p) => !posterIds.has(p.posterId))) issue(`A placement names a poster that isn't in the file.`);
    }
    for (const [wallId, photo] of Object.entries(project.wallPhotos)) {
      if (!wallIds.has(wallId)) issue(`A wall photo names a wall that isn't in the file.`);
      if (images[photo.imageKey] === undefined) issue(`A wall photo's picture is missing from the file.`);
    }
    if (project.posters.some((p) => p.imageKey !== undefined && images[p.imageKey] === undefined)) {
      issue(`A poster's picture is missing from the file.`);
    }
  });
export type ProjectFile = z.infer<typeof ProjectFileSchema>;
