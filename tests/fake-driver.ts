import type { WebSocketDriver } from "../src/driver/WebSocketDriver.js";

/**
 * In-memory {@link WebSocketDriver} for unit tests.
 *
 * `open()`/`drop()`/`fail()` simulate the browser callbacks, `receive()` enqueues
 * an inbound payload (drained by `tick`), and `sent` records outbound frames.
 */
export class FakeWebSocketDriver implements WebSocketDriver {
  isConnected = false;
  localAddr = "fake";

  onOpen: (() => void) | null = null;
  onMessage: ((data: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  onError: ((message: string) => void) | null = null;

  readonly sent: Uint8Array[] = [];
  readonly inbox: Uint8Array[] = [];
  maxQueue = 256;
  closedWith: { code: number; reason: string } | null = null;
  connectCalls = 0;

  connect(): void {
    this.connectCalls++;
  }

  send(data: Uint8Array): boolean {
    if (!this.isConnected) return false;
    if (this.sent.length >= this.maxQueue) return false;
    this.sent.push(data);
    return true;
  }

  close(code = 1000, reason = ""): void {
    this.isConnected = false;
    this.closedWith = { code, reason };
  }

  tick(maxMessages: number): void {
    let delivered = 0;
    while (delivered < maxMessages) {
      const data = this.inbox.shift();
      if (!data) break;
      this.onMessage?.(data);
      delivered++;
    }
  }

  /** Simulates the socket opening. */
  open(): void {
    this.isConnected = true;
    this.onOpen?.();
  }

  /** Enqueues an inbound payload for the next `tick`. */
  receive(data: Uint8Array): void {
    this.inbox.push(data);
  }

  /** Simulates the socket closing. */
  drop(): void {
    this.isConnected = false;
    this.onClose?.();
  }

  /** Simulates a transport error. */
  fail(message: string): void {
    this.onError?.(message);
  }
}