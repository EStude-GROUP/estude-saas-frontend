/** Recognize only the old EStude card, never a teacher's ordinary image. */
export function isLegacyQuestionCard(width: number, height: number, rgbaAt: (x: number, y: number) => ArrayLike<number>): boolean {
  if (width !== 1200 || height < 420) return false;
  const matches = (x: number, y: number, rgb: number[]) => {
    const pixel = rgbaAt(x, y);
    return pixel[3] === 255 && rgb.every((channel, index) => Math.abs(pixel[index] - channel) <= 2);
  };
  return [8, Math.floor(height / 2), height - 8].every((y) => matches(5, y, [29, 78, 216])) &&
    matches(40, 40, [248, 250, 252]) && matches(1160, 40, [248, 250, 252]);
}

/** A local print-only copy removes the legacy frame/header without changing
 * the stored question image or the frozen exam. Unrecognized images are intact.
 */
export async function prepareQuestionImageForPrint(url: string): Promise<string> {
  try {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = url;
    await image.decode();
    if (image.naturalWidth !== 1200 || image.naturalHeight < 420) return url;
    const source = document.createElement("canvas");
    source.width = image.naturalWidth; source.height = image.naturalHeight;
    const ctx = source.getContext("2d", { willReadFrequently: true });
    if (!ctx) return url;
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, source.width, source.height);
    if (!isLegacyQuestionCard(source.width, source.height, (x, y) => pixels.data.subarray((y * source.width + x) * 4, (y * source.width + x) * 4 + 4))) return url;
    // v1 header ends at y=112; the first text baseline is y=172. Keeping
    // everything below y=128 preserves the question, figure and its caption.
    const canvas = document.createElement("canvas");
    canvas.width = source.width - 80; canvas.height = source.height - 148;
    const output = canvas.getContext("2d");
    if (!output) return url;
    for (let i = 0; i < pixels.data.length; i += 4) {
      if (pixels.data[i] === 248 && pixels.data[i + 1] === 250 && pixels.data[i + 2] === 252) pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = 255;
    }
    ctx.putImageData(pixels, 0, 0);
    output.drawImage(source, 40, 128, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png");
  } catch {
    // A non-CORS image can still be displayed and printed normally.
    return url;
  }
}
