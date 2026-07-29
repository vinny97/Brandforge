export const MIN_EDITOR_ZOOM = 0.1;
export const MAX_EDITOR_ZOOM = 4;
export const EDITOR_ZOOM_STEP = 1.15;

export function clampEditorZoom(value: number) {
  return Math.min(MAX_EDITOR_ZOOM, Math.max(MIN_EDITOR_ZOOM, value));
}

export function calculateFitViewport(input: {
  documentWidth: number;
  documentHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  padding?: number;
}) {
  const padding = input.padding ?? 48;
  const availableWidth = Math.max(1, input.viewportWidth - padding * 2);
  const availableHeight = Math.max(1, input.viewportHeight - padding * 2);
  const zoom = clampEditorZoom(
    Math.min(
      availableWidth / input.documentWidth,
      availableHeight / input.documentHeight,
      1,
    ),
  );
  return {
    zoom,
    x: (input.viewportWidth - input.documentWidth * zoom) / 2,
    y: (input.viewportHeight - input.documentHeight * zoom) / 2,
  };
}

export function zoomAroundPoint(input: {
  currentZoom: number;
  nextZoom: number;
  x: number;
  y: number;
  translateX: number;
  translateY: number;
}) {
  const nextZoom = clampEditorZoom(input.nextZoom);
  const ratio = nextZoom / input.currentZoom;
  return {
    zoom: nextZoom,
    translateX: input.x - (input.x - input.translateX) * ratio,
    translateY: input.y - (input.y - input.translateY) * ratio,
  };
}
