import type { LengthMode } from '@pwe/layout-engine';
import type { PosterLocation } from './PosterLocation.js';

export interface LocateButtonProps {
  posterName: string;
  locations: PosterLocation[];
  lengthMode: LengthMode;
  onLocate: (location: PosterLocation) => void;
}
