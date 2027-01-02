import sharp, { type OverlayOptions } from "sharp";

/** Place an already-cut-out product over a background without altering its pixels.
 * Placement values are fractions of the background size.
 */
export async function compositeProduct(options: {
  background: Buffer;
  product: Buffer;
  widthFraction?: number;
  centerX?: number;
  bottom?: number;
  shadow?: boolean;
}): Promise<Buffer> {
  const { background, product } = options;
  const metadata = await sharp(background, { limitInputPixels: 40_000_000 }).metadata();
  const productMetadata = await sharp(product, { limitInputPixels: 40_000_000 }).metadata();
  if (!metadata.width || !metadata.height || !productMetadata.width || !productMetadata.height) {
    throw new Error("Both images must have valid dimensions.");
  }
  if (!productMetadata.hasAlpha) throw new Error("The product image must have a transparent background.");
  const widthFraction = options.widthFraction ?? 0.35;
  const centerX = options.centerX ?? 0.5;
  const bottom = options.bottom ?? 0.88;
  if (![widthFraction, centerX, bottom].every(Number.isFinite) || widthFraction <= 0 || widthFraction > 1 || centerX < 0 || centerX > 1 || bottom < 0 || bottom > 1) {
    throw new Error("Invalid product placement.");
  }
  const width = Math.max(1, Math.round(metadata.width * widthFraction));
  const resized = await sharp(product).rotate().resize({ width, height: metadata.height, fit: "inside", withoutEnlargement: false }).png().toBuffer({ resolveWithObject: true });
  const left = Math.max(0, Math.min(metadata.width - resized.info.width, Math.round(metadata.width * centerX - resized.info.width / 2)));
  const top = Math.max(0, Math.min(metadata.height - resized.info.height, Math.round(metadata.height * bottom - resized.info.height)));
  const layers: OverlayOptions[] = [];
  if (options.shadow !== false) {
    const shadowWidth = Math.max(1, Math.round(resized.info.width * 0.8));
    const shadowHeight = Math.max(1, Math.round(resized.info.width * 0.12));
    const svg = `<svg width="${shadowWidth}" height="${shadowHeight}" xmlns="http://www.w3.org/2000/svg"><ellipse cx="50%" cy="50%" rx="48%" ry="40%" fill="black" fill-opacity="0.24"/></svg>`;
    const shadow = await sharp(Buffer.from(svg)).blur(Math.max(0.3, shadowHeight / 5)).png().toBuffer();
    layers.push({ input: shadow, left: Math.max(0, Math.min(metadata.width - shadowWidth, left + Math.round((resized.info.width - shadowWidth) / 2))), top: Math.max(0, Math.min(metadata.height - shadowHeight, top + resized.info.height - Math.round(shadowHeight / 2))) });
  }
  layers.push({ input: resized.data, left, top });
  return sharp(background).rotate().composite(layers).png().toBuffer();
}
