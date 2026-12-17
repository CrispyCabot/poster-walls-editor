import type { Poster } from '@pwe/shared';

export interface ExportedPoster extends Omit<Poster, 'imageKey'> {
  imageUrl?: string;
}
