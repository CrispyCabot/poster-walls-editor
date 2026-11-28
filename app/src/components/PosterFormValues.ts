import type { Poster } from '@pwe/shared';

export interface PosterFormValues {
  name: string;
  widthIn: string;
  heightIn: string;
  frameWidthIn: string;
  frameColor: string;
  shape: Poster['shape'];
}
