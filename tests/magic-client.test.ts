import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConnectionState, MagicClient } from "../src/MagicClient.js";
import type { ReconnectOptions } from "../src/ReconnectOptions.js";
import { FakeWebSocketDriver } from "./fake-driver.js";

function setup(): { driver: FakeWebSocketDriver; client: MagicClient } {
  const driver = new FakeWebSocketDriver();
  const client = new MagicClient(driver);
  return { driver, client };
}

const reconnect = (over: Partial<ReconnectOptions> = {}): ReconnectOptions => ({
  maxAttempts: 5,
  initialDelaySeconds: 0.5,
  maxDelaySeconds: 10,
  backoffMultiplier: 2,
  forever: false,
  ...over,
});

describe("MagicClient lifecycle", () => {
  it("transitions Disconnected -> Connecting -> Connected -> Disconnected", () => {
    const { driver, client } = setup();
    expect(client.state).toBe(ConnectionState.Disconnected);

    client.connect("ws://example/ws");
    expect(client.state).toBe(ConnectionState.Connecting);

    driver.open();
    expect(client.state).toBe(ConnectionState.Connected);
    expect(client.isConnected).toBe(true);

    driver.drop();
    expect(client.state).toBe(ConnectionState.Disconnected);
    expect(client.isClosed).toBe(true);
  });

  it("sends the one-byte version handshake on open", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    expect(driver.sent[0]).toEqual(new Uint8Array([0x01]));
  });

  it("fires onConnected once and onError once per error", () => {
    const { driver, client } = setup();
    let connected = 0;
    let errors = 0;
    client.onConnected = () => connected++;
    client.onError = () => errors++;

    client.connect("ws://example/ws");
    driver.open();
    driver.fail("boom");

    expect(connected).toBe(1);
    expect(errors).toBe(1);
  });

  it("close() fires onClose exactly once", () => {
    const { driver, client } = setup();
    let closed = 0;
    client.onClose(() => closed++);
    client.connect("ws://example/ws");
    driver.open();
    client.close();
    client.close();
    expect(closed).toBe(1);
  });
});

describe("MagicClient send", () => {
  it("returns false after close and never throws", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    expect(client.send(new Uint8Array([1]))).toBe(true);
    client.close();
    expect(client.send(new Uint8Array([2]))).toBe(false);
  });

  it("preserves order across many sends", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    driver.sent.length = 0; // drop the version handshake
    for (let i = 0; i < 100; i++) client.send(new Uint8Array([i]));
    expect(driver.sent).toHaveLength(100);
    driver.sent.forEach((frame, i) => expect(frame[0]).toBe(i));
  });

  it("returns false when the outbound queue is full", () => {
    const { driver, client } = setup();
    driver.maxQueue = 4;
    client.connect("ws://example/ws");
    driver.open();
    driver.sent.length = 0; // drop the version handshake
    const results = [];
    for (let i = 0; i < 10; i++) results.push(client.send(new Uint8Array([i])));
    expect(results.filter(Boolean)).toHaveLength(4);
  });
});

describe("MagicClient tick budget", () => {
  it("processes at most maxMessages per tick", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    let received = 0;
    client.onMessage(() => received++);
    for (let i = 0; i < 200; i++) driver.receive(new Uint8Array([i]));

    client.tick(10);
    expect(received).toBe(10);
    client.tick(10);
    expect(received).toBe(20);
    client.tick();
    expect(received).toBe(84); // remaining 180 drained, capped at 64
  });
});

describe("MagicClient custom close", () => {
  it("sends the requested code and reason", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    client.close(4001, "bye");
    expect(driver.closedWith).toEqual({ code: 4001, reason: "bye" });
  });

  it("defaults to code 1000", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    client.close();
    expect(driver.closedWith?.code).toBe(1000);
  });
});

describe("MagicClient reconnect", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("reconnects with backoff and fires onReconnected once", () => {
    const { driver, client } = setup();
    let reconnecting = 0;
    let reconnected = 0;
    client.onReconnecting = () => reconnecting++;
    client.onReconnected = () => reconnected++;

    client.connect("ws://example/ws", reconnect({ initialDelaySeconds: 0.5 }));
    driver.open();
    expect(driver.connectCalls).toBe(1);

    driver.drop();
    expect(reconnecting).toBe(1);
    expect(client.state).toBe(ConnectionState.Reconnecting);

    vi.advanceTimersByTime(500);
    expect(driver.connectCalls).toBe(2);

    driver.open();
    expect(reconnected).toBe(1);
    expect(client.state).toBe(ConnectionState.Connected);
  });

  it("stops after maxAttempts", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws", reconnect({ maxAttempts: 2, initialDelaySeconds: 0.1 }));
    driver.open();

    driver.drop(); // attempt 1 scheduled
    vi.advanceTimersByTime(1000);
    expect(driver.connectCalls).toBe(2);

    driver.drop(); // attempt 2 scheduled
    vi.advanceTimersByTime(1000);
    expect(driver.connectCalls).toBe(3);

    driver.drop(); // no attempts left
    vi.advanceTimersByTime(1000);
    expect(driver.connectCalls).toBe(3);
    expect(client.state).toBe(ConnectionState.Disconnected);
  });

  it("reconnect() forces an immediate attempt when closed", () => {
    const { driver, client } = setup();
    client.connect("ws://example/ws");
    driver.open();
    client.close();
    expect(driver.connectCalls).toBe(1);
    client.reconnect();
    expect(driver.connectCalls).toBe(2);
    expect(client.state).toBe(ConnectionState.Connecting);
  });
});