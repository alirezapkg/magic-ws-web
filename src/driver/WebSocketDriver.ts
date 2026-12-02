/**
 * Transport abstraction behind {@link MagicClient}.
 *
 * A driver owns the socket. Incoming payloads are queued by the driver and
 * handed to `onMessage` only when {@link WebSocketDriver.tick} is called, so
 * handlers run on the thread that drives the tick (the browser event loop).
 */
export interface WebSocketDriver {
  /** True while the socket is open. */
  readonly isConnected: boolean;

  /** Local endpoint of the socket. Browsers do not expose it, so `"web"`. */
  readonly localAddr: string;

  /** Opens `url`. Implementations must fire `onOpen` once the socket is up. */
  connect(url: string): void;

  /**
   * Queues `data` for delivery.
   *
   * Returns `false` when the socket is closed or the outbound queue is full,
   * `true` when the message was accepted. Implementations must never throw.
   */
  send(data: Uint8Array): boolean;

  /** Closes the socket with a `code` and `reason`. */
  close(code?: number, reason?: string): void;

  /** Drains at most `maxMessages` queued payloads, invoking `onMessage` for each. */
  tick(maxMessages: number): void;

  /** Fired once the socket opens. */
  onOpen: (() => void) | null;

  /** Fired for each queued payload drained by `tick`. */
  onMessage: ((data: Uint8Array) => void) | null;

  /** Fired once the socket closes (either side). */
  onClose: (() => void) | null;

  /** Fired on a transport error, with a human-readable message. */
  onError: ((message: string) => void) | null;
}