import { AsyncLocalStorage } from "node:async_hooks";
import type { Activity } from "../shared";
const context = new AsyncLocalStorage<Activity[]>();
export function withActivity<T>(events: Activity[], run: () => T) {
  return context.run(events, run);
}
export function record(event: Activity) {
  context.getStore()?.push(event);
}
