export type ScreenshotAnnotation = {
  type: "highlight" | "arrow" | "label";
  x: number;
  y: number;
  width?: number;
  height?: number;
  label?: string;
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
