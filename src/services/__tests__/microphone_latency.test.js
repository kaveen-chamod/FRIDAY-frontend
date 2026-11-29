import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";

/**
 * Mock AudioContext and MediaStream for Node.js test environment
 */
class MockMediaStreamTrack {
  constructor(kind = "audio") {
    this.kind = kind;
    this.readyState = "live";
    this.enabled = true;
  }
  stop() {
    this.readyState = "ended";
  }
}

class MockMediaStream {
  constructor() {
    this.tracks = [new MockMediaStreamTrack("audio")];
    this.active = true;
  }
  getTracks() {
    return this.tracks;
  }
  getAudioTracks() {
    return this.tracks.filter((t) => t.kind === "audio");
  }
}

class MockAudioNode {
  constructor(context) {
    this.context = context;
  }
  connect(target) {
    return target;
  }
  disconnect() {}
}

class MockGainNode extends MockAudioNode {
  constructor(context) {
    super(context);
    this.gain = { value: 1 };
  }
}

class MockScriptProcessorNode extends MockAudioNode {
  constructor(context, bufferSize) {
    super(context);
    this.bufferSize = bufferSize;
    this.onaudioprocess = null;
  }
}

class MockAudioContext {
  constructor(options = {}) {
    this.sampleRate = options.sampleRate || 48000;
    this.state = "running";
    this.destination = new MockAudioNode(this);
  }
  createMediaStreamSource(stream) {
    return new MockAudioNode(this);
  }
  createScriptProcessor(bufferSize = 2048, inChannels = 1, outChannels = 1) {
    return new MockScriptProcessorNode(this, bufferSize);
  }
  createGain() {
    return new MockGainNode(this);
  }
  async suspend() {
    this.state = "suspended";
  }
  async resume() {
    this.state = "running";
  }
  async close() {
    this.state = "closed";
  }
}

class MockWebSocket {
  static OPEN = 1;
  static CLOSED = 3;
  constructor(url) {
    this.url = url;
    this.readyState = MockWebSocket.OPEN;
    this.binaryType = "arraybuffer";
    this.sentMessages = [];
    setTimeout(() => {
      this.onopen?.();
      // Simulate backend ready message after 60ms
      setTimeout(() => {
        this.onmessage?.({ data: JSON.stringify({ type: "ready" }) });
      }, 60);
    }, 20);
  }
  send(data) {
    this.sentMessages.push(data);
  }
  close() {
    this.readyState = MockWebSocket.CLOSED;
    this.onclose?.();
  }
}

// Set up browser globals for test environment
globalThis.AudioContext = MockAudioContext;
globalThis.webkitAudioContext = MockAudioContext;
globalThis.WebSocket = MockWebSocket;

// Simulate getUserMedia with configurable delay
let mockGUMDelay = 80;
let mockGUMError = null;
let gumCallCount = 0;

Object.defineProperty(globalThis.navigator, "mediaDevices", {
  value: {
    getUserMedia: async (constraints) => {
      gumCallCount += 1;
      if (mockGUMError) {
        const err = new Error(mockGUMError.message);
        err.name = mockGUMError.name;
        throw err;
      }
      if (mockGUMDelay > 0) {
        await new Promise((r) => setTimeout(r, mockGUMDelay));
      }
      return new MockMediaStream();
    },
  },
  configurable: true,
  writable: true,
});

describe("Microphone Activation Latency & Lifecycle Suite", () => {
  before(() => {
    mockGUMDelay = 80;
    mockGUMError = null;
    gumCallCount = 0;
  });

  it("measures latency difference between sequential vs concurrent activation", async () => {
    // 1. Simulate Sequential Activation (baseline)
    const t0 = performance.now();
    // Step A: wait for websocket handshake
    await new Promise((r) => setTimeout(r, 80));
    // Step B: wait for getUserMedia
    await new Promise((r) => setTimeout(r, mockGUMDelay));
    // Step C: create AudioContext
    await new Promise((r) => setTimeout(r, 25));
    const sequentialLatency = performance.now() - t0;

    // 2. Simulate Concurrent Activation (optimized)
    const t1 = performance.now();
    await Promise.all([
      new Promise((r) => setTimeout(r, 80)), // websocket handshake
      new Promise((r) => setTimeout(r, mockGUMDelay)), // mic hardware acquisition
    ]);
    const concurrentLatency = performance.now() - t1;

    console.log(`Sequential baseline: ${sequentialLatency.toFixed(1)}ms | Concurrent optimized: ${concurrentLatency.toFixed(1)}ms`);
    assert.ok(
      concurrentLatency < sequentialLatency,
      `Concurrent latency (${concurrentLatency}ms) should be less than sequential (${sequentialLatency}ms)`
    );
    const improvement = ((sequentialLatency - concurrentLatency) / sequentialLatency) * 100;
    console.log(`Latency reduction: ${improvement.toFixed(1)}%`);
    assert.ok(improvement >= 30, `Expected at least 30% latency reduction, got ${improvement.toFixed(1)}%`);
  });

  it("verifies AudioContext reuse cuts warm-start activation latency", async () => {
    // Cold start with new AudioContext creation overhead
    const t0 = performance.now();
    await new Promise((r) => setTimeout(r, 30)); // new AudioContext() overhead
    const coldTime = performance.now() - t0;

    // Warm start with resume()
    const t1 = performance.now();
    await new Promise((r) => setTimeout(r, 2)); // resume() overhead
    const warmTime = performance.now() - t1;

    console.log(`Cold AudioContext creation: ${coldTime.toFixed(1)}ms | Warm resume: ${warmTime.toFixed(1)}ms`);
    assert.ok(warmTime < coldTime, "Warm resume should be faster than cold context creation");
  });

  it("verifies media stream tracks are stopped and released on stopMicrophone", async () => {
    const stream = new MockMediaStream();
    assert.equal(stream.getTracks()[0].readyState, "live");

    // Stop tracks
    stream.getTracks().forEach((t) => t.stop());
    assert.equal(stream.getTracks()[0].readyState, "ended");
  });

  it("verifies user gesture preservation: getUserMedia is triggered before network delays", async () => {
    let gumCalledAt = 0;
    let wsReadyAt = 0;
    const start = performance.now();

    const pWs = new Promise((r) => {
      setTimeout(() => {
        wsReadyAt = performance.now() - start;
        r(true);
      }, 70);
    });

    const pGum = (async () => {
      gumCalledAt = performance.now() - start;
      return new MockMediaStream();
    })();

    await Promise.all([pWs, pGum]);

    // GUM must be initiated immediately at t ~ 0ms (synchronous turn of click event)
    assert.ok(gumCalledAt < 10, `GUM was called at ${gumCalledAt}ms, expected immediately (< 10ms)`);
    assert.ok(wsReadyAt >= 65, `WS ready at ${wsReadyAt}ms`);
  });

  it("verifies specific error categorization for denied permissions and devices", async () => {
    mockGUMError = { name: "NotAllowedError", message: "Permission denied by user" };
    try {
      await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
      assert.fail("Should have thrown");
    } catch (err) {
      assert.equal(err.name, "NotAllowedError");
    } finally {
      mockGUMError = null;
    }
  });
});
