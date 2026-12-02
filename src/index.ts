/**
 * MagicWS — lightweight binary WebSocket client for the browser.
 *
 * Wire format (identical to the Rust, Go, Unity and Android clients):
 *
 * ```text
 * +----------------------+-------------------+
 * | event id (u32, BE)   | payload (n bytes) |
 * +----------------------+-------------------+
 * ```
 *
 * The client sends the one-byte protocol version (`0x01`) automatically right
 * after the WebSocket upgrade.
 */

export { PROTOCOL_VERSION, HEADER_LEN } from "./protocol.js";
export { hash, readHeader, writeHeader } from "./fnv1a.js";
export { MagicClient, ConnectionState } from "./MagicClient.js";
export { ClientEvents } from "./ClientEvents.js";
export { DEFAULT_RECONNECT_OPTIONS } from "./ReconnectOptions.js";
export type { ReconnectOptions } from "./ReconnectOptions.js";
export type { WebSocketDriver } from "./driver/WebSocketDriver.js";
export { NativeWebSocketDriver } from "./driver/NativeWebSocketDriver.js";