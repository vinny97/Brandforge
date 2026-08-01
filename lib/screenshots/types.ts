export type ScreenshotAnnotation = {
  type: "highlight" | "arrow" | "label" | "zoom" | "blur_surrounding";
  x: number;
  y: number;
  width?: number;
  height?: number;
  label?: string;
  targetX?: number;
  targetY?: number;
  targetWidth?: number;
  targetHeight?: number;
};

export type ScreenshotMetadata = {
  sourceType: "upload" | "website_capture";
  sourceAssetId?: string;
  sourceUrl?: string;
  capturedAt?: string;
  pageTitle?: string;
  originalWidth: number;
  originalHeight: number;
  annotations?: ScreenshotAnnotation[];
};

export type ScreenshotPageRegion = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  label?: string;
};

export type CapturedPageScreenshot = {
  bytes: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  sourceUrl: string;
  pageTitle?: string;
  capturedAt: string;
};
