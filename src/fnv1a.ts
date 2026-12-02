/**
 * 32-bit FNV-1a hashing and the 4-byte big-endian frame header helpers.
 *
 * The hash must keep producing the same values as the Rust, Go, Unity and
 * Android clients so that an event name maps to the same id on every platform.
 * Names are ASCII in practice, so iterating the UTF-16 code units (as the Unity
 * and Android clients do) and iterating the bytes (as the Rust client does)
 * agree bit for bit.
 */

/** 32-bit FNV-1a offset basis (0x811c9dc5). */
const OFFSET_BASIS = 0x811c9dc5;

/** 32-bit FNV-1a prime (0x01000193). */
const PRIME = 0x01000193;

/**
 * Hashes `name` with 32-bit FNV-1a.
 *
 * `Math.imul` performs the wrapping 32-bit multiply, and the final `>>> 0`
 * keeps the result an unsigned 32-bit integer.
 */
export function hash(name: string): number {
  let h = OFFSET_BASIS;
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i);
    h = Math.imul(h, PRIME);
  }
  return h >>> 0;
}

/** Reads the 4-byte big-endian event id at `offset`. */
export function readHeader(buffer: Uint8Array, offset = 0): number {
  return (
    ((buffer[offset] << 24) |
      (buffer[offset + 1] << 16) |
      (buffer[offset + 2] << 8) |
      buffer[offset + 3]) >>>
    0
  );
}

/** Writes `value` as a 4-byte big-endian event id at `offset`. */
export function writeHeader(buffer: Uint8Array, value: number, offset = 0): void {
  buffer[offset] = (value >>> 24) & 0xff;
  buffer[offset + 1] = (value >>> 16) & 0xff;
  buffer[offset + 2] = (value >>> 8) & 0xff;
  buffer[offset + 3] = value & 0xff;
}