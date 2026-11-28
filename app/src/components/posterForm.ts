import type { CreatePosterInput, Poster } from '@pwe/shared';
import type { PosterFormValues } from './PosterFormValues.js';

export const EMPTY_POSTER_FORM: PosterFormValues = {
  name: '',
  widthIn: '24',
  heightIn: '36',
  frameWidthIn: '1',
  frameColor: '#000000',
  shape: 'rect',
};

export function posterFormFrom(poster: Poster): PosterFormValues {
  return {
    name: poster.name,
    widthIn: String(poster.widthIn),
    heightIn: String(poster.heightIn),
    frameWidthIn: String(poster.frameWidthIn),
    frameColor: poster.frameColor,
    shape: poster.shape,
  };
}

export type ParsedPosterForm =
  | { ok: true; poster: Omit<CreatePosterInput, 'imageKey'> }
  | { ok: false; error: string };

export function parsePosterForm(values: PosterFormValues): ParsedPosterForm {
  const name = values.name.trim();
  const widthIn = Number(values.widthIn);
  const heightIn = Number(values.heightIn);
  const frameWidthIn = Number(values.frameWidthIn);

  if (name === '') return { ok: false, error: 'Give the poster a name.' };
  if (!(widthIn > 0) || !(heightIn > 0)) {
    return { ok: false, error: 'Width and height must be greater than zero.' };
  }
  if (!(frameWidthIn >= 0)) return { ok: false, error: 'Frame width cannot be negative.' };

  return {
    ok: true,
    poster: {
      name,
      widthIn,
      heightIn,
      frameWidthIn,
      frameColor: values.frameColor,
      shape: values.shape,
    },
  };
}
