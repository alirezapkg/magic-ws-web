import { describe, expect, it } from "vitest";
import { ClientEvents } from "../src/ClientEvents.js";
import { hash, readHeader, writeHeader } from "../src/fnv1a.js";
import { MagicClient } from "../src/MagicClient.js";
import { FakeWebSocketDriver } from "./fake-driver.js";

function setup(): {
  driver: FakeWebSocketDriver;
  client: MagicClient;
  events: ClientEvents;
} {
  const driver = new FakeWebSocketDriver();
  const client = new MagicClient(driver);
  const events = new ClientEvents(client);
  client.connect("ws://example/ws");
  driver.open();
  return { driver, client, events };
}

function frame(eventName: string, payload: number[]): Uint8Array {
  const bytes = new Uint8Array(4 + payload.length);
  writeHeader(bytes, hash(eventName), 0);
  bytes.set(payload, 4);
  return bytes;
}

describe("ClientEvents", () => {
  it("routes a frame to the handler with the header stripped", () => {
    const { driver, client, events } = setup();
    let received: Uint8Array | null = null;
    events.on("chat_message", (payload) => {
      received = payload;
    });

    driver.receive(frame("chat_message", [104, 105, 33, 33, 33]));
    client.tick();

    expect(received).not.toBeNull();
    expect(Array.from(received as unknown as Uint8Array)).toEqual([104, 105, 33, 33, 33]);
  });

  it("emit builds a well-formed [u32 BE id][payload] frame", () => {
    const { driver, events } = setup();
    events.emit("player_move", new Uint8Array([1, 2, 3]));

    // sent[0] is the version handshake; the emit frame is the last one.
    const sent = driver.sent[driver.sent.length - 1];
    expect(sent).toBeDefined();
    expect(sent).toHaveLength(7);
    expect(readHeader(sent, 0)).toBe(hash("player_move"));
    expect(Array.from(sent.subarray(4))).toEqual([1, 2, 3]);
  });

  it("ignores frames shorter than the 4-byte header", () => {
    const { driver, client, events } = setup();
    let called = 0;
    events.on("chat_message", () => called++);

    driver.receive(new Uint8Array([0, 0, 0]));
    client.tick();
    expect(called).toBe(0);
  });

  it("re-registering the same name replaces the handler", () => {
    const { driver, client, events } = setup();
    const calls: string[] = [];
    events.on("chat_message", () => calls.push("first"));
    events.on("chat_message", () => calls.push("second"));

    driver.receive(frame("chat_message", [1]));
    client.tick();

    expect(calls).toEqual(["second"]);
  });

  it("drops frames whose event id has no handler", () => {
    const { driver, client, events } = setup();
    let called = 0;
    events.on("chat_message", () => called++);

    driver.receive(frame("unknown_event", [1, 2]));
    client.tick();
    expect(called).toBe(0);
  });
});