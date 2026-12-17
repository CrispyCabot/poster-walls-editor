import type { CreatePosterInput, Poster } from '@pwe/shared';
import type { ReactNode } from 'react';

export interface PosterEditDialogProps {
  poster: Poster;
  onSave: (poster: CreatePosterInput) => Promise<void>;
  onUpload: (file: File) => Promise<string>;
  /** Shown after an upload refused for the plan's image limit. */
  upgradeHint: ReactNode;
  onDelete: () => void;
  onClose: () => void;
}
