export interface UnpublishDialogProps {
  projectName: string;
  isUnpublishing: boolean;
  onUnpublish: () => void;
  onCancel: () => void;
}
