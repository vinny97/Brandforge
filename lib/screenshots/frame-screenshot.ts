import sharp from "sharp";

function frameSvg(input: {
  width: number;
  height: number;
  x: number;
  y: number;
  frame: "browser" | "phone";
}) {
  if (input.frame === "phone")
    return Buffer.from(`<svg width="${input.width}" height="${input.height}" xmlns="http://www.w3.org/2000/svg">
      <rect x="${input.x - 18}" y="${input.y - 18}" width="${input.width - input.x * 2 + 36}" height="${input.height - input.y * 2 + 36}" rx="64" fill="none" stroke="#171717" stroke-width="28"/>
      <rect x="${input.width / 2 - 74}" y="${input.y - 7}" width="148" height="24" rx="12" fill="#171717"/>
    </svg>`);
  return Buffer.from(`<svg width="${input.width}" height="${input.height}" xmlns="http://www.w3.org/2000/svg">
    <rect x="${input.x - 12}" y="${input.y - 54}" width="${input.width - input.x * 2 + 24}" height="${input.height - input.y * 2 + 66}" rx="28" fill="none" stroke="#d7d2ca" stroke-width="20"/>
    <rect x="${input.x - 2}" y="${input.y - 44}" width="${input.width - input.x * 2 + 4}" height="42" fill="#f3f1ed"/>
    <circle cx="${input.x + 22}" cy="${input.y - 23}" r="7" fill="#ff7657"/><circle cx="${input.x + 46}" cy="${input.y - 23}" r="7" fill="#f2bd42"/><circle cx="${input.x + 70}" cy="${input.y - 23}" r="7" fill="#56b870"/>
  </svg>`);
}

export async function frameScreenshot(input: {
  bytes: Buffer;
  frame: "browser" | "phone";
  width?: number;
  height?: number;
  background?: string;
}) {
  const width = input.width ?? 1080;
  const height = input.height ?? 1920;
  const marginX = input.frame === "phone" ? 110 : 70;
  const marginY = input.frame === "phone" ? 170 : 250;
  const innerWidth = width - marginX * 2;
  const innerHeight = height - marginY * 2;
  const screenshot = await sharp(input.bytes, { failOn: "error" })
    .resize(innerWidth, innerHeight, { fit: "contain", background: "white" })
    .png()
    .toBuffer();
  const screenshotMetadata = await sharp(screenshot).metadata();
  const x = Math.round((width - screenshotMetadata.width!) / 2);
  const y = Math.round((height - screenshotMetadata.height!) / 2);
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: input.background ?? "#f4f1eb",
    },
  })
    .composite([
      { input: screenshot, left: x, top: y },
      {
        input: frameSvg({ width, height, x, y, frame: input.frame }),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toBuffer();
}
