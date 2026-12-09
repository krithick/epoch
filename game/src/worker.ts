// Web Worker entry: the simulation runs here, off the page's main thread.
import { Host } from './sim/host';

declare const self: { postMessage(m: any, t?: Transferable[]): void; onmessage: ((e: MessageEvent) => void) | null };
const host = new Host((m, t) => self.postMessage(m, t || []), () => performance.now());
self.onmessage = (e: MessageEvent) => host.handle(e.data);
