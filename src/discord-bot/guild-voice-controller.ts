import type { DiscordGatewayAdapterCreator } from "@discordjs/voice";
import { EventEmitter } from "node:events";

export const PLAYER_STATUS_IDLE = "idle";
export const CONNECTION_STATUS_READY = "ready";

export interface PlayerState {
  status: string;
}

export interface PlayerLike {
  readonly state: PlayerState;
  on(event: "stateChange", listener: (oldState: PlayerState, newState: PlayerState) => void): unknown;
  off(event: "stateChange", listener: (oldState: PlayerState, newState: PlayerState) => void): unknown;
  stop(force?: boolean): unknown;
  play(resource: unknown): unknown;
  pause(interpolateSilence?: boolean): unknown;
  unpause(): unknown;
}

export interface ConnectionState {
  status: string;
}

export interface ConnectionLike {
  readonly state: ConnectionState;
  on(event: "stateChange", listener: (oldState: ConnectionState, newState: ConnectionState) => void): unknown;
  off(event: "stateChange", listener: (oldState: ConnectionState, newState: ConnectionState) => void): unknown;
  subscribe(player: PlayerLike): unknown;
  destroy(): unknown;
}

export interface JoinVoiceChannelOptions {
  channelId: string;
  guildId: string;
  adapterCreator: DiscordGatewayAdapterCreator;
}

export interface GuildVoiceControllerDeps {
  createPlayer: () => PlayerLike;
  joinVoiceChannel: (options: JoinVoiceChannelOptions) => ConnectionLike;
  /** Milliseconds to wait for the connection to become ready before giving up. Defaults to 20s. */
  readyTimeoutMs?: number;
}

interface StatefulEmitter<TState extends { status: string }> {
  readonly state: TState;
  on(event: "stateChange", listener: (oldState: TState, newState: TState) => void): unknown;
  off(event: "stateChange", listener: (oldState: TState, newState: TState) => void): unknown;
}

function waitForStatus<TState extends { status: string }>(
  emitter: StatefulEmitter<TState>,
  targetStatus: string,
  timeoutMs?: number,
): Promise<void> {
  if (emitter.state.status === targetStatus) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const onStateChange = (_oldState: TState, newState: TState) => {
      if (newState.status === targetStatus) {
        if (timeout) clearTimeout(timeout);
        emitter.off("stateChange", onStateChange);
        resolve();
      }
    };

    const timeout =
      timeoutMs === undefined
        ? undefined
        : setTimeout(() => {
            emitter.off("stateChange", onStateChange);
            reject(new Error(`Timed out after ${timeoutMs}ms waiting for status "${targetStatus}".`));
          }, timeoutMs);

    emitter.on("stateChange", onStateChange);
  });
}

/**
 * Owns one guild's voice connection + audio player. `join()` waits for the
 * connection to reach the ready state before returning — the audio player
 * silently drops anything played before then, with no error. `leave()` waits
 * for any in-progress speech to finish before disconnecting, then discards
 * whatever was still queued on the player — matching ticket 03's `/leave`
 * contract.
 */
export interface SessionInfo {
  /** The voice channel currently joined, or undefined if not connected. */
  channelId: string | undefined;
  /** When the current session connected, as an epoch-ms timestamp — undefined if not connected. */
  connectedAt: number | undefined;
}

export class GuildVoiceController {
  private connection: ConnectionLike | undefined;
  private player: PlayerLike | undefined;
  private channelId: string | undefined;
  private connectedAt: number | undefined;
  private readonly events = new EventEmitter();

  constructor(private readonly deps: GuildVoiceControllerDeps) {}

  async join(options: JoinVoiceChannelOptions): Promise<void> {
    const connection = this.deps.joinVoiceChannel(options);
    const player = this.deps.createPlayer();
    connection.subscribe(player);

    player.on("stateChange", (_oldState, newState) => {
      if (newState.status === PLAYER_STATUS_IDLE) {
        this.events.emit("idle");
      }
    });

    this.connection = connection;
    this.player = player;
    this.channelId = options.channelId;
    this.connectedAt = Date.now();

    await waitForStatus(connection, CONNECTION_STATUS_READY, this.deps.readyTimeoutMs ?? 20_000);
  }

  /** Current voice channel and connection start time, for `/status`. */
  getSessionInfo(): SessionInfo {
    return { channelId: this.channelId, connectedAt: this.connectedAt };
  }

  /** Plays an already-built audio resource into the current voice connection. */
  speak(resource: unknown): void {
    if (!this.player) {
      throw new Error("Cannot speak: not connected to a voice channel.");
    }

    this.player.play(resource);
  }

  /** True while the player is actively playing/buffering a reply — false once idle or not connected. */
  isSpeaking(): boolean {
    return this.player !== undefined && this.player.state.status !== PLAYER_STATUS_IDLE;
  }

  /** Registers a listener fired every time the player transitions to idle, to drain a queued trigger. */
  onIdle(listener: () => void): void {
    this.events.on("idle", listener);
  }

  /** Pauses the main player in place, keeping its current resource and playback position. */
  pauseSpeaking(): void {
    this.player?.pause(true);
  }

  /** Resumes the main player's paused resource from exactly where it paused. */
  resumeSpeaking(): void {
    this.player?.unpause();
  }

  /** Halts the main player's output outright (used instead of resuming, e.g. after a stop-interrupt). */
  stopSpeaking(): void {
    this.player?.stop(true);
  }

  /**
   * Plays `resource` to completion on a temporary player subscribed in the
   * main player's place, then restores the main player's subscription.
   * Used for interrupt acknowledgements/retorts: the main player keeps
   * holding its own (likely paused) resource throughout, untouched.
   */
  async interject(resource: unknown): Promise<void> {
    const connection = this.connection;
    const mainPlayer = this.player;
    if (!connection || !mainPlayer) {
      throw new Error("Cannot interject: not connected to a voice channel.");
    }

    const interjectionPlayer = this.deps.createPlayer();
    connection.subscribe(interjectionPlayer);
    interjectionPlayer.play(resource);

    try {
      await waitForStatus(interjectionPlayer, PLAYER_STATUS_IDLE);
    } finally {
      connection.subscribe(mainPlayer);
    }
  }

  async leave(): Promise<void> {
    if (this.player) {
      await this.waitForIdle(this.player);
      this.player.stop(true);
    }

    this.connection?.destroy();
    this.connection = undefined;
    this.player = undefined;
    this.channelId = undefined;
    this.connectedAt = undefined;
  }

  private waitForIdle(player: PlayerLike): Promise<void> {
    return waitForStatus(player, PLAYER_STATUS_IDLE);
  }
}
