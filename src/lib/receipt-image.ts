export interface ReceiptBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function findReceiptBounds(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): ReceiptBounds | null {
  const pixelCount = width * height;
  if (
    width < 1 ||
    height < 1 ||
    pixels.length < pixelCount * 4
  ) {
    return null;
  }

  const paper = new Uint8Array(pixelCount);
  for (let index = 0; index < pixelCount; index += 1) {
    const offset = index * 4;
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    const luminance = (red * 299 + green * 587 + blue * 114) / 1000;
    const saturation = Math.max(red, green, blue) - Math.min(red, green, blue);
    if (luminance >= 85 && saturation <= 45) paper[index] = 1;
  }

  const visited = new Uint8Array(pixelCount);
  const queue = new Int32Array(pixelCount);
  let largestCount = 0;
  let largestBounds: ReceiptBounds | null = null;

  for (let start = 0; start < pixelCount; start += 1) {
    if (!paper[start] || visited[start]) continue;

    let head = 0;
    let tail = 0;
    let left = start % width;
    let right = left;
    let top = Math.floor(start / width);
    let bottom = top;
    queue[tail] = start;
    tail += 1;
    visited[start] = 1;

    while (head < tail) {
      const current = queue[head];
      head += 1;
      const x = current % width;
      const y = Math.floor(current / width);
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;

      for (let offsetY = -1; offsetY <= 1; offsetY += 1) {
        const nextY = y + offsetY;
        if (nextY < 0 || nextY >= height) continue;
        for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
          if (offsetX === 0 && offsetY === 0) continue;
          const nextX = x + offsetX;
          if (nextX < 0 || nextX >= width) continue;
          const next = nextY * width + nextX;
          if (!paper[next] || visited[next]) continue;
          visited[next] = 1;
          queue[tail] = next;
          tail += 1;
        }
      }
    }

    if (tail > largestCount) {
      largestCount = tail;
      largestBounds = { left, top, right, bottom };
    }
  }

  if (
    largestCount < pixelCount * 0.04 ||
    !largestBounds ||
    largestBounds.right - largestBounds.left < width * 0.18 ||
    largestBounds.bottom - largestBounds.top < height * 0.2
  ) {
    return null;
  }
  return largestBounds;
}

export async function prepareReceiptImage(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return file;
  }

  try {
    const detectionScale = Math.min(
      240 / bitmap.width,
      400 / bitmap.height,
      1,
    );
    const detectionCanvas = document.createElement("canvas");
    detectionCanvas.width = Math.max(1, Math.round(bitmap.width * detectionScale));
    detectionCanvas.height = Math.max(
      1,
      Math.round(bitmap.height * detectionScale),
    );
    const detectionContext = detectionCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!detectionContext) return file;
    detectionContext.drawImage(
      bitmap,
      0,
      0,
      detectionCanvas.width,
      detectionCanvas.height,
    );
    const bounds = findReceiptBounds(
      detectionContext.getImageData(
        0,
        0,
        detectionCanvas.width,
        detectionCanvas.height,
      ).data,
      detectionCanvas.width,
      detectionCanvas.height,
    );
    if (!bounds) return file;

    const marginX = Math.max(2, Math.round((bounds.right - bounds.left) * 0.025));
    const marginY = Math.max(2, Math.round((bounds.bottom - bounds.top) * 0.025));
    const sourceLeft = Math.max(
      0,
      Math.floor((bounds.left - marginX) / detectionScale),
    );
    const sourceTop = Math.max(
      0,
      Math.floor((bounds.top - marginY) / detectionScale),
    );
    const sourceRight = Math.min(
      bitmap.width,
      Math.ceil((bounds.right + marginX + 1) / detectionScale),
    );
    const sourceBottom = Math.min(
      bitmap.height,
      Math.ceil((bounds.bottom + marginY + 1) / detectionScale),
    );
    const sourceWidth = sourceRight - sourceLeft;
    const sourceHeight = sourceBottom - sourceTop;
    const scale = Math.min(2, 3200 / sourceHeight);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(sourceWidth * scale);
    canvas.height = Math.round(sourceHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.filter = "grayscale(1) contrast(1.35)";
    context.drawImage(
      bitmap,
      sourceLeft,
      sourceTop,
      sourceWidth,
      sourceHeight,
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const prepared = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    return prepared ?? file;
  } finally {
    bitmap.close();
  }
}
