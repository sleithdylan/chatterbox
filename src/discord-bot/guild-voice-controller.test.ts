import type { DiscordGatewayAdapterCreator } from "@discordjs/voice";
import { EventEmitter } from "node:events";
import { describe, expect, it, vi } from "vitest";
import { CONNECTION_STATUS_READY, GuildVoiceController, PLAYER_STATUS_IDLE } from "./guild-voice-controller";
import type { ConnectionLike, ConnectionState, PlayerLike, PlayerState } from "./guild-voice-controller";

const fakeAdapterCreator = (() => ({})) as unknown as DiscordGatewayAdapterCreator;

function createFakePlayer(initialStatus: string): PlayerLike & { setStatus(status: string): void } {
  const emitter = new EventEmitter();
  const player = {
    state: { status: initialStatus } as PlayerState,
    on: (event: "stateChange", listener: (oldState: PlayerState, newState: PlayerState) => void) =>
      emitter.on(event, listener),
    off: (event: "stateChange", listener: (oldState: PlayerState, newState: PlayerState) => void) =>
      emitter.off(event, listener),
    stop: vi.fn(),
    play: vi.fn(),
    pause: vi.fn(),
    unpause: vi.fn(),
    setStatus(status: string) {
      const oldState = { ...player.state };
      player.state = { status };
      emitter.emit("stateChange", oldState, player.state);
    },
  };
  return player;
}

function createFakeConnection(
  initialStatus: string = CONNECTION_STATUS_READY,
): ConnectionLike & { subscribe: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn>; setStatus(status: string): void } {
  const emitter = new EventEmitter();
  const connection = {
    state: { status: initialStatus } as ConnectionState,
    on: (event: "stateChange", listener: (oldState: ConnectionState, newState: ConnectionState) => void) =>
      emitter.on(event, listener),
    off: (event: "stateChange", listener: (oldState: ConnectionState, newState: ConnectionState) => void) =>
      emitter.off(event, listener),
    subscribe: vi.fn(),
    destroy: vi.fn(),
    setStatus(status: string) {
      const oldState = { ...connection.state };
      connection.state = { status };
      emitter.emit("stateChange", oldState, connection.state);
    },
  };
  return connection;
}

describe("GuildVoiceController", () => {
  it("subscribes the player to the connection on join", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });

    expect(connection.subscribe).toHaveBeenCalledWith(player);
  });

  it("waits for the connection to become ready before resolving join", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection("connecting");
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    let joined = false;
    const joinPromise = controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator }).then(() => {
      joined = true;
    });

    expect(joined).toBe(false);

    connection.setStatus(CONNECTION_STATUS_READY);
    await joinPromise;

    expect(joined).toBe(true);
  });

  it("rejects join if the connection never becomes ready within the timeout", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection("connecting");
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
      readyTimeoutMs: 10,
    });

    await expect(controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator })).rejects.toThrow(
      "Timed out",
    );
  });

  it("forwards a resource to the player on speak", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });
    const resource = { marker: "resource" };

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    controller.speak(resource);

    expect(player.play).toHaveBeenCalledWith(resource);
  });

  it("throws on speak when not connected to a voice channel", () => {
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => connection,
    });

    expect(() => controller.speak({})).toThrow("not connected");
  });

  it("disconnects immediately and discards nothing when already idle on leave", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    await controller.leave();

    expect(player.stop).toHaveBeenCalledWith(true);
    expect(connection.destroy).toHaveBeenCalled();
  });

  it("waits for the in-progress reply to finish speaking before disconnecting, then discards the queue", async () => {
    const player = createFakePlayer("playing");
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });

    const leavePromise = controller.leave();

    expect(connection.destroy).not.toHaveBeenCalled();

    player.setStatus(PLAYER_STATUS_IDLE);
    await leavePromise;

    expect(player.stop).toHaveBeenCalledWith(true);
    expect(connection.destroy).toHaveBeenCalled();
  });

  it("does nothing on leave when never joined", async () => {
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => connection,
    });

    await expect(controller.leave()).resolves.toBeUndefined();
    expect(connection.destroy).not.toHaveBeenCalled();
  });

  it("reports no session info before joining", () => {
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => createFakeConnection(),
    });

    expect(controller.getSessionInfo()).toEqual({ channelId: undefined, connectedAt: undefined });
  });

  it("reports the joined channel and a connection timestamp after joining", async () => {
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => createFakeConnection(),
    });

    const before = Date.now();
    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    const after = Date.now();

    const info = controller.getSessionInfo();
    expect(info.channelId).toBe("c1");
    expect(info.connectedAt).toBeGreaterThanOrEqual(before);
    expect(info.connectedAt).toBeLessThanOrEqual(after);
  });

  it("clears session info on leave", async () => {
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => createFakeConnection(),
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    await controller.leave();

    expect(controller.getSessionInfo()).toEqual({ channelId: undefined, connectedAt: undefined });
  });

  it("reports not speaking before joining", () => {
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => createFakeConnection(),
    });

    expect(controller.isSpeaking()).toBe(false);
  });

  it("reports speaking while the player is playing and idle once it returns to idle", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    expect(controller.isSpeaking()).toBe(false);

    player.setStatus("playing");
    expect(controller.isSpeaking()).toBe(true);

    player.setStatus(PLAYER_STATUS_IDLE);
    expect(controller.isSpeaking()).toBe(false);
  });

  it("notifies onIdle listeners when the player transitions to idle", async () => {
    const player = createFakePlayer("playing");
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });
    const onIdle = vi.fn();
    controller.onIdle(onIdle);

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    expect(onIdle).not.toHaveBeenCalled();

    player.setStatus(PLAYER_STATUS_IDLE);
    expect(onIdle).toHaveBeenCalledTimes(1);
  });

  it("does not notify onIdle listeners for a transition that isn't to idle", async () => {
    const player = createFakePlayer(PLAYER_STATUS_IDLE);
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });
    const onIdle = vi.fn();
    controller.onIdle(onIdle);

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    player.setStatus("playing");

    expect(onIdle).not.toHaveBeenCalled();
  });

  it("pauses and resumes the main player in place", async () => {
    const player = createFakePlayer("playing");
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    controller.pauseSpeaking();
    controller.resumeSpeaking();

    expect(player.pause).toHaveBeenCalledWith(true);
    expect(player.unpause).toHaveBeenCalled();
  });

  it("halts the main player's output on stopSpeaking", async () => {
    const player = createFakePlayer("playing");
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => player,
      joinVoiceChannel: () => connection,
    });

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    controller.stopSpeaking();

    expect(player.stop).toHaveBeenCalledWith(true);
  });

  it("plays an interjection on a temporary player, then restores the main player's subscription", async () => {
    const mainPlayer = createFakePlayer("playing");
    const interjectionPlayer = createFakePlayer("playing");
    const connection = createFakeConnection();
    let createPlayerCallCount = 0;
    const controller = new GuildVoiceController({
      createPlayer: () => {
        createPlayerCallCount += 1;
        return createPlayerCallCount === 1 ? mainPlayer : interjectionPlayer;
      },
      joinVoiceChannel: () => connection,
    });
    const resource = { marker: "interjection" };

    await controller.join({ channelId: "c1", guildId: "g1", adapterCreator: fakeAdapterCreator });
    connection.subscribe.mockClear();

    const interjectPromise = controller.interject(resource);

    expect(connection.subscribe).toHaveBeenNthCalledWith(1, interjectionPlayer);
    expect(interjectionPlayer.play).toHaveBeenCalledWith(resource);

    interjectionPlayer.setStatus(PLAYER_STATUS_IDLE);
    await interjectPromise;

    expect(connection.subscribe).toHaveBeenNthCalledWith(2, mainPlayer);
  });

  it("throws on interject when not connected to a voice channel", async () => {
    const connection = createFakeConnection();
    const controller = new GuildVoiceController({
      createPlayer: () => createFakePlayer(PLAYER_STATUS_IDLE),
      joinVoiceChannel: () => connection,
    });

    await expect(controller.interject({})).rejects.toThrow("not connected");
  });
});
