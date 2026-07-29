import "server-only";

import { getRiverflowServerConfig } from "./riverflow-config";

export function isRiverflowProviderEnabled() {
  return getRiverflowServerConfig().features.provider;
}

export function isRiverflowAdminTestingEnabled() {
  return getRiverflowServerConfig().features.adminTesting;
}

export function isRiverflowV25OptionsEnabled() {
  return getRiverflowServerConfig().features.v25Options;
}
