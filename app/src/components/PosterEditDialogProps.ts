import type { CreatePosterInput, Poster } from '@pwe/shared';

export interface PosterEditDialogProps {
  poster: Poster;
  onSave: (poster: CreatePosterInput) => Promise<void>;
  onUpload: (file: File) => Promise<string>;
  onDelete: () => void;
  onClose: () => void;
}
