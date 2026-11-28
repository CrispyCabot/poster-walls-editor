import type { PosterFormValues } from './PosterFormValues.js';

export interface PosterFieldsProps {
  idPrefix: string;
  values: PosterFormValues;
  onChange: (values: PosterFormValues) => void;
  file: File | null;
  onFileChange: (file: File | null) => void;
  imageLabel: string;
  emptyFileLabel: string;
}
