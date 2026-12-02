import { NativeWebSocketDriver } from "./driver/NativeWebSocketDriver.js";
import type { WebSocketDriver } from "./driver/WebSocketDriver.js";
import { PROTOCOL_VERSION } from "./protocol.js";
import type { ReconnectOptions } from "./ReconnectOptions.js";

/** Lifecycle state of a {@link MagicClient}. */
export enum ConnectionState {
  Disconnected,
  Connecting,
  Connected,
  Reconnecting,
}

/**
 * High-level MagicWS client for the browser.
 *
 * The client sends the one-byte protocol version automatically as soon as the
 * socket opens, then exchanges `[u32 BE event id][payload]` frames. Incoming
 * payloads are delivered from {@link MagicClient.tick}, so handlers run on the
 * browser event loop.
 */
export class MagicClient {
  private readonly driver: WebSocketDriver;

  private stateValue: ConnectionState = ConnectionState.Disconnected;
  private closed = true;
  private url: string | null = null;
  private reconnectOptions: ReconnectOptions | null = null;
  private reconnectAttempt = 0;
  private reconnectScheduled = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  private messageHandler: ((data: Uint8Array) => void) | null = null;
  private closeHandler: (() => void) | null = null;

  /** Fired once per transport error. */
  onError: ((message: string) => void) | null = null;

  /** Fired on a first (non-reconnect) open. */
  onConnected: (() => void) | null = null;

  /** Fired before each reconnect attempt. */
  onReconnecting: (() => void) | null = null;

  /** Fired once after a successful reconnect. */
  onReconnected: (() => void) | null = null;

  constructor(driver?: WebSocketDriver) {
    this.driver = driver ?? new NativeWebSocketDriver();
    this.driver.onOpen = this.handleOpen.bind(this);
    this.driver.onMessage = this.handleMessage.bind(this);
    this.driver.onClose = this.handleClose.bind(this);
    this.driver.onError = this.handleError.bind(this);
  }

  get state(): ConnectionState {
    return this.stateValue;
  }

  get isConnected(): boolean {
    return !this.closed && this.driver.isConnected;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  /** Installs the raw-message handler (payload already split from the header). */
  onMessage(fn: (data: Uint8Array) => void): void {
    this.messageHandler = fn;
  }

  /** Installs the connection-closed handler. */
  onClose(fn: () => void): void {
    this.closeHandler = fn;
  }

  /** Connects to `url` and moves to {@link ConnectionState.Connecting}. */
  connect(url: string, options?: ReconnectOptions): void {
    this.url = url;
    this.reconnectOptions = options ?? null;
    this.reconnectAttempt = 0;
    this.reconnectScheduled = false;
    this.cancelReconnect();
    this.closed = false;
    this.stateValue = ConnectionState.Connecting;
    this.driver.connect(url);
  }

  /** Forces an immediate reconnect attempt when the client is closed. */
  reconnect(): void {
    if (!this.closed || !this.url) return;
    this.cancelReconnect();
    this.closed = false;
    this.reconnectScheduled = false;
    this.stateValue = ConnectionState.Connecting;
    this.driver.connect(this.url);
  }

  private handleOpen(): void {
    this.driver.send(new Uint8Array([PROTOCOL_VERSION]));
    const wasReconnecting = this.stateValue === ConnectionState.Reconnecting;
    this.stateValue = ConnectionState.Connected;
    this.reconnectAttempt = 0;
    this.reconnectScheduled = false;
    if (wasReconnecting) {
      this.onReconnected?.();
    } else {
      this.onConnected?.();
    }
  }

  private handleMessage(data: Uint8Array): void {
    this.messageHandler?.(data);
  }

  private handleError(message: string): void {
    this.onError?.(message);
  }

  private handleClose(): void {
    if (this.closed && this.stateValue === ConnectionState.Disconnected) return;

    this.closed = true;

    const shouldReconnect =
      this.reconnectOptions !== null &&
      !this.reconnectScheduled &&
      this.shouldReconnectNow();

    if (shouldReconnect) {
      this.reconnectScheduled = true;
      this.stateValue = ConnectionState.Reconnecting;
    } else {
      // No reconnect configured, or attempts exhausted: settle on Disconnected.
      this.stateValue = ConnectionState.Disconnected;
    }

    this.closeHandler?.();

    if (shouldReconnect) this.scheduleReconnect();
  }

  private shouldReconnectNow(): boolean {
    const options = this.reconnectOptions;
    if (!options) return false;
    if (options.forever) return true;
    return this.reconnectAttempt < options.maxAttempts;
  }

  private scheduleReconnect(): void {
    const options = this.reconnectOptions;
    if (!options) return;

    const attempt = this.reconnectAttempt;
    const scaled = options.initialDelaySeconds * Math.pow(options.backoffMultiplier, attempt);
    const delayMs = Math.min(scaled, options.maxDelaySeconds) * 1000;
    this.reconnectAttempt = attempt + 1;

    this.onReconnecting?.();

    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.closed || this.stateValue === ConnectionState.Reconnecting) {
        this.closed = false;
        this.reconnectScheduled = false;
        // Keep the state as Reconnecting so handleOpen fires onReconnected.
        if (this.url) this.driver.connect(this.url);
      }
    }, delayMs);
  }

  private cancelReconnect(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  /**
   * Queues `data` for delivery.
   *
   * Returns `false` when the connection is closed or the outbound queue is
   * full, `true` when the message was accepted. Never throws.
   */
  send(data: Uint8Array): boolean {
    if (!this.isConnected) return false;
    return this.driver.send(data);
  }

  /** Local endpoint of the socket (`"web"` for the native driver). */
  localAddr(): string {
    return this.driver.localAddr;
  }

  /** Closes the connection with the normal closure code (1000). */
  close(): void;
  /** Closes the connection with a custom `code` and `reason`. */
  close(code?: number, reason?: string): void;
  close(code = 1000, reason = ""): void {
    const wasClosed = this.closed;
    this.closed = true;
    this.stateValue = ConnectionState.Disconnected;
    this.cancelReconnect();
    this.driver.close(code, reason);
    if (!wasClosed) this.closeHandler?.();
  }

  /** Drains up to 64 queued payloads. */
  tick(): void;
  /** Drains at most `maxMessages` queued payloads. */
  tick(maxMessages: number): void;
  tick(maxMessages = 64): void {
    this.driver.tick(maxMessages);
  }
}