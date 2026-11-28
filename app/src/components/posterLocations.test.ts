import { describe, expect, it } from 'vitest';
import { findPosterLocations } from './posterLocations.js';

const walls = [
  { id: 'w1', name: 'North' },
  { id: 'w2', name: 'South' },
];

describe('findPosterLocations', () => {
  it('lists every placement of a poster across walls, in wall order', () => {
    const locations = findPosterLocations(walls, {
      w2: [{ posterId: 'a', centerXIn: 10, centerYIn: 20 }],
      w1: [
        { posterId: 'a', centerXIn: 30, centerYIn: 40 },
        { posterId: 'b', centerXIn: 50, centerYIn: 60 },
      ],
    });

    expect(locations.get('a')).toEqual([
      { wallId: 'w1', wallName: 'North', centerXIn: 30, centerYIn: 40 },
      { wallId: 'w2', wallName: 'South', centerXIn: 10, centerYIn: 20 },
    ]);
    expect(locations.get('b')).toHaveLength(1);
  });

  it('ignores placements on walls that no longer exist', () => {
    const locations = findPosterLocations(walls, {
      gone: [{ posterId: 'a', centerXIn: 1, centerYIn: 1 }],
    });
    expect(locations.has('a')).toBe(false);
  });
});
