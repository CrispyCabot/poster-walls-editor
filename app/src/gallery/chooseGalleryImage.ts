import { Camera, MediaTypeSelection } from '@capacitor/camera';

const CANCELED = 'OS-PLUG-CAMR-0020';

/** Opens the phone's photo picker; null when the person backs out without choosing. */
export async function chooseGalleryImage(): Promise<File | null> {
  try {
    const { results } = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.Photo, quality: 90 });
    const blob = await (await fetch(results[0]!.webPath!)).blob();
    return new File([blob], `photo.${blob.type.split('/')[1]}`, { type: blob.type });
  } catch (err) {
    if ((err as { code?: string }).code === CANCELED) return null;
    throw err;
  }
}
