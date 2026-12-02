import { hash, readHeader, writeHeader } from "./fnv1a.js";
import type { MagicClient } from "./MagicClient.js";
import { HEADER_LEN } from "./protocol.js";

/**
 * Maps event names to handlers and does the FNV-1a hashing and framing for you.
 *
 * Registering the same name twice replaces the previous handler. Incoming
 * messages shorter than the 4-byte header are ignored.
 */
export class ClientEvents {
  private readonly client: MagicClient;
  private readonly handlers = new Map<number, (payload: Uint8Array) => void>();

  constructor(client: MagicClient) {
    this.client = client;
    client.onMessage(this.handleRawMessage.bind(this));
  }

  /** Registers `handler` for `eventName`, replacing any previous one. */
  on(eventName: string, handler: (payload: Uint8Array) => void): void {
    this.handlers.set(hash(eventName), handler);
  }

  /** Encodes `[u32 BE id][payload]` for `eventName` and queues it. */
  emit(eventName: string, payload: Uint8Array): void {
    const id = hash(eventName);
    const packet = new Uint8Array(HEADER_LEN + payload.length);
    writeHeader(packet, id, 0);
    packet.set(payload, HEADER_LEN);
    this.client.send(packet);
  }

  private handleRawMessage(data: Uint8Array): void {
    if (data.length < HEADER_LEN) return;
    const id = readHeader(data, 0);
    const handler = this.handlers.get(id);
    if (!handler) return;
    handler(data.subarray(HEADER_LEN));
  }
}