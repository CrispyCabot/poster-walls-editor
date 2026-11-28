import { describe, expect, it } from 'vitest';
import { EMPTY_POSTER_FORM, parsePosterForm } from './posterForm.js';

describe('parsePosterForm', () => {
  it('converts the text fields to numbers and trims the name', () => {
    expect(parsePosterForm({ ...EMPTY_POSTER_FORM, name: '  Alien ', widthIn: '18.5' })).toEqual({
      ok: true,
      poster: {
        name: 'Alien',
        widthIn: 18.5,
        heightIn: 36,
        frameWidthIn: 1,
        frameColor: '#000000',
        shape: 'rect',
      },
    });
  });

  it.each([
    [{ name: ' ' }, 'Give the poster a name.'],
    [{ name: 'A', widthIn: '0' }, 'Width and height must be greater than zero.'],
    [{ name: 'A', heightIn: 'tall' }, 'Width and height must be greater than zero.'],
    [{ name: 'A', frameWidthIn: '-1' }, 'Frame width cannot be negative.'],
  ])('rejects %o', (patch, error) => {
    expect(parsePosterForm({ ...EMPTY_POSTER_FORM, ...patch })).toEqual({ ok: false, error });
  });
});
