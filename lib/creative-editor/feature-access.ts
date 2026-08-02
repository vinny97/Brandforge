import "server-only";

import { isCreativeEditorEnabled } from "@/lib/config/features";

/**
 * The editor is available to every workspace when its production feature flag
 * is enabled. Individual creatives are still checked for a safe, supported
 * structured document by the editor loader.
 */
export function isCreativeEditorRouteAvailable() {
  return isCreativeEditorEnabled();
}
