import { describe, it, expect } from "vitest";
import { createInitialState } from "../src/core/contracts.js";
import { createAudio } from "../src/audio/index.js";

describe("audio (headless)", () => {
  it("constructs, updates, resumes and disposes without an AudioContext", async () => {
    const state = createInitialState();
    const audio = createAudio(state);
    expect(typeof audio.update).toBe("function");
    expect(typeof audio.resume).toBe("function");
    expect(typeof audio.dispose).toBe("function");
    // No window/AudioContext in the node test env: both must be safe no-ops.
    audio.update(0.016, state);
    await expect(audio.resume()).resolves.toBeUndefined();
    audio.update(0.016, { ...state, speed: 20, throttle: 1, weather: "rain" });
    audio.dispose();
    audio.dispose();
    audio.update(0.016, state);
  });
});
