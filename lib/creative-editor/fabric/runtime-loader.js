/**
 * Keeps Fabric's browser-only type surface behind a small JavaScript boundary.
 * Next can still split the dependency while server modules never evaluate it.
 */
export function loadFabricBrowserRuntime() {
  return import("fabric/es");
}
