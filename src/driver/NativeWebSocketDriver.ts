import type { WebSocketDriver } from "./WebSocketDriver.js";

/** Default bound on the outbound queue, mirroring the Rust `SEND_QUEUE`. */
const DEFAULT_MAX_QUEUE = 256;

/**
 * {@link WebSocketDriver} backed by the browser's native `WebSocket`.
 *
 * The browser delivers messages on its own event loop; this driver only
 * enqueues them and hands them to `onMessage` from {@link tick}. The version
 * handshake is sent by `MagicClient` from `onOpen`, not here.
 */
export class NativeWebSocketDriver implements WebSocketDriver {
  private ws: WebSocket | null = null;
  private connected = false;
  private readonly receiveQueue: Uint8Array[] = [];
  private readonly sendQueue: Uint8Array[] = [];
  private readonly maxQueue: number;

  onOpen: (() => void) | null = null;
  onMessage: ((data: Uint8Array) => void) | null = null;
  onClose: (() => void) | null = null;
  onError: ((message: string) => void) | null = null;

  constructor(maxQueue = DEFAULT_MAX_QUEUE) {
    this.maxQueue = maxQueue > 0 ? maxQueue : DEFAULT_MAX_QUEUE;
  }

  get isConnected(): boolean {
    return this.connected;
  }

  get localAddr(): string {
    return "web";
  }

  connect(url: string): void {
    if (this.connected) return;
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    this.ws = socket;

    socket.onopen = () => {
      this.connected = true;
      this.flush();
      this.onOpen?.();
    };
    socket.onmessage = (event: MessageEvent) => {
      const data = toBytes(event.data);
      if (data) this.receiveQueue.push(data);
    };
    socket.onclose = () => {
      this.connected = false;
      this.onClose?.();
    };
    socket.onerror = () => {
      this.onError?.("websocket error");
    };
  }

  send(data: Uint8Array): boolean {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    if (this.sendQueue.length >= this.maxQueue) return false;
    this.sendQueue.push(data);
    this.flush();
    return true;
  }

  close(code = 1000, reason = ""): void {
    this.connected = false;
    const socket = this.ws;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.close(code, reason);
    }
  }

  tick(maxMessages: number): void {
    let delivered = 0;
    while (delivered < maxMessages) {
      const data = this.receiveQueue.shift();
      if (!data) break;
      this.onMessage?.(data);
      delivered++;
    }
  }

  private flush(): void {
    const socket = this.ws;
    if (!socket || socket.readyState !== WebSocket.OPEN) return;
    while (this.sendQueue.length > 0) {
      const data = this.sendQueue.shift() as Uint8Array;
      try {
        socket.send(data);
      } catch {
        // A single failed send must not break the queue; drop it and continue.
      }
    }
  }
}

/** Normalizes a browser message payload into a `Uint8Array`, or `null`. */
function toBytes(data: unknown): Uint8Array | null {
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return null;
}