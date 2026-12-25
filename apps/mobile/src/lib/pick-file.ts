import { getDocumentAsync } from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import {
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
  type ImagePickerAsset,
} from 'expo-image-picker';

export type FileSource = 'camera' | 'photo' | 'pdf';
export type PickedFile = { name: string; bytes: Uint8Array<ArrayBuffer> };
/** `error` is a text key; null means that nothing was chosen. */
type Picked = { file: PickedFile } | { error: string } | null;

/** Wide enough to read a photographed page, and small enough for a slow connection. */
const PHOTO_SIDE = 1600;

/** The pickers leave copies in the app's own temporary folder. */
function discard(uri: string) {
  if (!uri.startsWith(Paths.cache.uri)) return;
  try {
    new File(uri).delete();
  } catch {
    // The phone clears this folder itself in time.
  }
}

export async function readAndDiscard(uri: string): Promise<Uint8Array<ArrayBuffer>> {
  try {
    return (await new File(uri).bytes()) as Uint8Array<ArrayBuffer>;
  } finally {
    discard(uri);
  }
}

/** Saving again as JPEG also leaves out the place and the phone model; the server checks this too. */
async function photo(asset: ImagePickerAsset, side: number): Promise<Picked> {
  try {
    const job = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > side) {
      job.resize(asset.width >= asset.height ? { width: side } : { height: side });
    }
    const image = await job.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 });
    return { file: { name: asset.fileName ?? 'photo.jpg', bytes: await readAndDiscard(saved.uri) } };
  } finally {
    discard(asset.uri);
  }
}

export async function pickFile(source: FileSource, photoSide = PHOTO_SIDE): Promise<Picked> {
  if (source === 'pdf') {
    const result = await getDocumentAsync({ type: 'application/pdf' });
    const asset = result.assets?.[0];
    return asset ? { file: { name: asset.name, bytes: await readAndDiscard(asset.uri) } } : null;
  }
  if (source === 'camera' && !(await requestCameraPermissionsAsync()).granted) return { error: 'files.error.camera' };
  const launch = source === 'camera' ? launchCameraAsync : launchImageLibraryAsync;
  const asset = (await launch({ mediaTypes: ['images'], exif: false })).assets?.[0];
  return asset ? photo(asset, photoSide) : null;
}
