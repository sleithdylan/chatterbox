import { describe, expect, it } from "vitest";
import { scrubSpeakerLines } from "./transcript-redaction";

describe("scrubSpeakerLines", () => {
  it("removes every line matching the given speaker label", () => {
    const transcript = [
      "[14:32:05] --- Session started (joined #general) ---",
      "[14:32:10] alice: hi there",
      "[14:32:15] Echo (Bot): hello!",
      "[14:32:20] alice: how are you?",
      "[14:32:25] --- Session ended ---",
    ].join("\n");

    const result = scrubSpeakerLines(transcript, "alice");

    expect(result).toBe(
      ["[14:32:05] --- Session started (joined #general) ---", "[14:32:15] Echo (Bot): hello!", "[14:32:25] --- Session ended ---"].join(
        "\n",
      ),
    );
  });

  it("leaves the transcript unchanged when the speaker never appears", () => {
    const transcript = ["[14:32:05] --- Session started (joined #general) ---", "[14:32:10] bob: hi"].join("\n");

    const result = scrubSpeakerLines(transcript, "alice");

    expect(result).toBe(transcript);
  });

  it("preserves the bot's own lines", () => {
    const transcript = ["[14:32:10] alice: hi", "[14:32:15] Echo (Bot): hello!"].join("\n");

    const result = scrubSpeakerLines(transcript, "alice");

    expect(result).toBe("[14:32:15] Echo (Bot): hello!");
  });

  it("preserves session start/end marker lines", () => {
    const transcript = [
      "[14:32:05] --- Session started (joined #general) ---",
      "[14:32:10] alice: hi",
      "[14:32:25] --- Session ended ---",
    ].join("\n");

    const result = scrubSpeakerLines(transcript, "alice");

    expect(result).toBe(["[14:32:05] --- Session started (joined #general) ---", "[14:32:25] --- Session ended ---"].join("\n"));
  });

  it("leaves other participants' lines untouched when scrubbing one speaker", () => {
    const transcript = ["[14:32:10] alice: hi", "[14:32:12] bob: hey"].join("\n");

    const result = scrubSpeakerLines(transcript, "alice");

    expect(result).toBe("[14:32:12] bob: hey");
  });
});
