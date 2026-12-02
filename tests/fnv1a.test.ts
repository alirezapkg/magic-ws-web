import { describe, expect, it } from "vitest";
import { hash, readHeader, writeHeader } from "../src/fnv1a.js";

describe("FNV-1a", () => {
  it("matches the reference vectors", () => {
    expect(hash("")).toBe(0x811c9dc5);
    expect(hash("a")).toBe(0xe40c292c);
    expect(hash("foobar")).toBe(0xbf9cf968);
    expect(hash("player_move")).toBe(0x4c7fd63c);
    expect(hash("chat_message")).toBe(0x7805ec3b);
  });

  it("returns an unsigned 32-bit integer", () => {
    expect(hash("player_move")).toBeGreaterThanOrEqual(0);
    expect(hash("player_move")).toBeLessThanOrEqual(0xffffffff);
  });

  it("round-trips the 4-byte header", () => {
    const buffer = new Uint8Array(4);
    writeHeader(buffer, 0xdeadbeef, 0);
    expect(readHeader(buffer, 0)).toBe(0xdeadbeef);
  });

  it("writes the header big-endian", () => {
    const buffer = new Uint8Array(4);
    writeHeader(buffer, 0x01020304, 0);
    expect(Array.from(buffer)).toEqual([0x01, 0x02, 0x03, 0x04]);
  });

  it("honours a non-zero offset", () => {
    const buffer = new Uint8Array(8);
    writeHeader(buffer, 0x4c7fd63c, 4);
    expect(readHeader(buffer, 4)).toBe(0x4c7fd63c);
  });
});