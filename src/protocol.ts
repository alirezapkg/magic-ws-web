/**
 * Wire protocol constants shared by every MagicWS implementation.
 *
 * A message on the wire is a 32-bit big-endian event id followed by an opaque
 * payload:
 *
 * ```text
 * +----------------------+-------------------+
 * | event id (u32, BE)   | payload (n bytes) |
 * +----------------------+-------------------+
 * ```
 *
 * Right after the WebSocket upgrade the client sends a single binary frame
 * containing one byte: the protocol version (`0x01`).
 */

/** Protocol version understood by this implementation. */
export const PROTOCOL_VERSION = 1;

/** Size of the event-id prefix, in bytes. */
export const HEADER_LEN = 4;