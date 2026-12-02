# magic-ws-web

Web (browser) client for [magic-ws](https://github.com/alirezapkg/magic-ws), a
lightweight binary WebSocket framework for real-time games.

The wire format is deliberately tiny — a 32-bit event id (big-endian) followed
by an opaque payload, with a one-byte `0x01` version handshake right after the
WebSocket upgrade. Event ids are the 32-bit FNV-1a hash of an ASCII name, so
this client is wire-compatible with the Rust server and the Unity and Android
clients.

```text
+----------------------+-------------------+
| event id (u32, BE)   | payload (n bytes) |
+----------------------+-------------------+
```

## Requirements

- **TypeScript** (strict mode), published as the npm package `magic-ws-web`.
- No runtime dependencies — the browser provides a native `WebSocket`.
- Modern browsers (Chrome / Firefox / Safari / Edge).

## Install

```bash
npm install magic-ws-web
```

## Quick start

```ts
import { MagicClient, ClientEvents } from "magic-ws-web";

const client = new MagicClient();
const events = new ClientEvents(client);

events.on("chat_message", (payload) => {
  console.log(new TextDecoder().decode(payload));
});

client.onConnected = () => console.log("connected");
client.onError = (message) => console.warn("error:", message);

client.connect("ws://127.0.0.1:8080/ws");

// Pump queued messages once per frame.
function frame() {
  client.tick();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Send a message.
events.emit("chat_message", new TextEncoder().encode("hello"));
```

The client sends the one-byte protocol version automatically as soon as the
socket opens, so you never touch the handshake.

## API

### `MagicClient`

```ts
const state: ConnectionState;          // Disconnected / Connecting / Connected / Reconnecting
const isConnected: boolean;            // socket open and not closed
const isClosed: boolean;               // close() called or connection ended

function connect(url: string, options?: ReconnectOptions): void;
function reconnect(): void;
function close(): void;                // normal closure (1000)
function close(code?: number, reason?: string): void;
function send(data: Uint8Array): boolean;   // false when closed / queue full
function onMessage(fn: (data: Uint8Array) => void): void;
function onClose(fn: () => void): void;
let onError: ((message: string) => void) | null;
let onConnected: (() => void) | null;
let onReconnecting: (() => void) | null;
let onReconnected: (() => void) | null;
function localAddr(): string;          // "web"
function tick(): void;                 // drains up to 64 messages
function tick(maxMessages: number): void;
```

### `ClientEvents`

```ts
const events = new ClientEvents(client);
events.on("player_move", (payload) => { /* ... */ });
events.emit("player_move", payload);
```

Registering the same name twice replaces the previous handler. Incoming messages
shorter than the 4-byte header are ignored.

### `ReconnectOptions`

```ts
client.connect("ws://127.0.0.1:8080/ws", {
  maxAttempts: 5,
  initialDelaySeconds: 0.5,
  maxDelaySeconds: 10,
  backoffMultiplier: 2,
  forever: false,
});
```

`onReconnecting` fires before each retry, `onReconnected` once after a
successful reconnect. The delay before attempt *n* is
`min(initialDelaySeconds * backoffMultiplier^n, maxDelaySeconds)`.

### Raw ids

```ts
import { hash, readHeader, writeHeader } from "magic-ws-web";

const id = hash("player_move");        // 0x4c7fd63c
const got = readHeader(buffer, 0);
writeHeader(buffer, id, 0);
```

### Custom driver

Pass any `WebSocketDriver` to `new MagicClient(driver)` to plug in a custom
transport (the interface is exported from `magic-ws-web` as `WebSocketDriver`).

## Protocol

| | This client | Rust server | Unity client |
|---|---|---|---|
| Version byte | `0x01` | `0x01` | `0x01` |
| Frame | `[u32 BE][payload]` | same | same |
| Hash | FNV-1a 32 | same | same |

Event ids are the **32-bit FNV-1a** hash of the event name:

```text
hash = 0x811c9dc5
for each char c of name:
    hash = hash XOR c
    hash = hash * 0x01000193   (wrapping, 32-bit)
```

Names are ASCII in practice, so every implementation agrees. Keep names in sync
between client and server.

## Testing

```bash
npm test          # vitest unit tests
npm run typecheck # tsc --noEmit
npm run build     # emit dist/
```

Unit tests cover FNV-1a reference vectors, header round-trips, state
transitions, `tick` budgeting, ordered `send`, auto-reconnect and custom close
codes.

## License

MIT — see [LICENSE](LICENSE).