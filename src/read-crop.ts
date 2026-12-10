import { visibleMediaArea } from "./code-choice.ts";

export type Rect = { left: number; top: number; right: number; bottom: number };
export type ReadCrop = { x: number; y: number; width: number; height: number };

export function readGuideCrop(
  guide: Rect, media: Rect, still: { width: number; height: number }, video: { width: number; height: number },
): ReadCrop | null {
  const numbers = [...Object.values(guide), ...Object.values(media), still.width, still.height, video.width, video.height];
  if (numbers.some((value) => !Number.isFinite(value)) || still.width <= 0 || still.height <= 0 || video.width <= 0 || video.height <= 0 || guide.right <= guide.left || guide.bottom <= guide.top || media.right <= media.left || media.bottom <= media.top) return null;
  const left = Math.max(guide.left, media.left);
  const top = Math.max(guide.top, media.top);
  const right = Math.min(guide.right, media.right);
  const bottom = Math.min(guide.bottom, media.bottom);
  if (right <= left || bottom <= top) return null;
  const area = visibleMediaArea(
    { left, top, width: right - left, height: bottom - top },
    { left: media.left, top: media.top, width: media.right - media.left, height: media.bottom - media.top },
    video.width, video.height,
  );
  if (!area) return null;
  // A preview with a different aspect ratio sees the centre crop of the still.
  const scale = Math.max(video.width / still.width, video.height / still.height);
  const sourceWidth = video.width / scale;
  const sourceHeight = video.height / scale;
  return {
    x: (still.width - sourceWidth) / 2 + area.x * sourceWidth / video.width,
    y: (still.height - sourceHeight) / 2 + area.y * sourceHeight / video.height,
    width: area.width * sourceWidth / video.width,
    height: area.height * sourceHeight / video.height,
  };
}

export async function cropReadStill(still: Blob | HTMLCanvasElement, crop: ReadCrop): Promise<HTMLCanvasElement> {
  let image: CanvasImageSource;
  let width: number;
  let height: number;
  let release: () => void = () => undefined;
  if (still instanceof Blob) {
    if (typeof createImageBitmap === "function") {
      const bitmap = await createImageBitmap(still);
      image = bitmap;
      width = bitmap.width;
      height = bitmap.height;
      release = () => bitmap.close();
    } else {
      const url = URL.createObjectURL(still);
      const element = new Image();
      try {
        element.src = url;
        await element.decode();
      } catch (error) {
        URL.revokeObjectURL(url);
        throw error;
      }
      image = element;
      width = element.naturalWidth;
      height = element.naturalHeight;
      release = () => URL.revokeObjectURL(url);
    }
  } else {
    image = still;
    width = still.width;
    height = still.height;
  }
  try {
    if (![crop.x, crop.y, crop.width, crop.height, width, height].every(Number.isFinite) || crop.x < 0 || crop.y < 0 || crop.width <= 0 || crop.height <= 0 || crop.x + crop.width > width || crop.y + crop.height > height) throw new Error("Invalid Read crop");
    const scale = Math.min(1, 2600 / Math.max(crop.width, crop.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(crop.width * scale));
    canvas.height = Math.max(1, Math.round(crop.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable");
    context.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    release();
  }
}
