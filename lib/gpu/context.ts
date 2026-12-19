import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
const context = new AsyncLocalStorage<{ userId: string }>();
export const gpuUserId = () => context.getStore()?.userId;
export function withGpuUser<T>(userId: string, operation: () => Promise<T>) {
  return context.run({ userId }, operation);
}
