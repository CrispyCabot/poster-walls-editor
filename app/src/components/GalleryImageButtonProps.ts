export interface GalleryImageButtonProps {
  id: string;
  label: string;
  onFileChange: (file: File) => void;
  disabled?: boolean;
}
