import type { CreatePosterInput, CreateWallInput, Placement, Poster, Visibility, Wall } from '@pwe/shared';

export interface DraftApi {
  /** Resolves to the project's new version. */
  updateProject(body: { name: string; visibility: Visibility; version: number }): Promise<number>;
  addWall(wall: CreateWallInput): Promise<Wall>;
  updateWall(wallId: string, wall: CreateWallInput): Promise<Wall>;
  removeWall(wallId: string): Promise<void>;
  addPoster(poster: CreatePosterInput): Promise<Poster>;
  updatePoster(posterId: string, poster: CreatePosterInput): Promise<Poster>;
  removePoster(posterId: string): Promise<void>;
  putPlacements(wallId: string, placements: Placement[]): Promise<void>;
}
