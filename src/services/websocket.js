const WS_BASE = (import.meta.env.VITE_WS_BASE_URL || "ws://127.0.0.1:8000").replace(/\/+$/, "");

function authenticatedUrl(path, token) {
  const url = new URL(`${WS_BASE}${path}`);
  if (token) url.searchParams.set("token", token);
  return url.toString();
}

function downsampleTo16k(float32, sourceRate) {
  if (sourceRate === 16000) return float32;
  const ratio = sourceRate / 16000;
  const length = Math.floor(float32.length / ratio);
  const result = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const start = Math.floor(i * ratio);
    const end = Math.min(Math.floor((i + 1) * ratio), float32.length);
    let sum = 0;
    for (let j = start; j < end; j += 1) sum += float32[j];
    result[i] = sum / Math.max(1, end - start);
  }
  return result;
}

function toPcm16(float32) {
  const pcm = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, float32[i]));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return pcm;
}

export class FridaySockets {
  constructor(auth, callbacks = {}) {
    this.auth = auth;
    this.callbacks = callbacks;
    this.live = null;
    this.telemetry = null;
    this.mediaStream = null;
    this.micAudioContext = null;
    this.playbackContext = null;
    this.sourceNode = null;
    this.processor = null;
    this.silentOutput = null;
    this.playbackAt = 0;
    this.micEnabled = false;
    this.micActivationPromise = null;
    this.sessionStartingPromise = null;
    this._lastLevelTime = 0;
  }

  ensurePlaybackContext() {
    if (!this.playbackContext || this.playbackContext.state === "closed") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.playbackContext = new AudioCtx({ sampleRate: 24000 });
    }
    if (this.playbackContext.state === "suspended") {
      void this.playbackContext.resume();
    }
    return this.playbackContext;
  }

  ensureMicAudioContext() {
    if (!this.micAudioContext || this.micAudioContext.state === "closed") {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.micAudioContext = new AudioCtx();
    }
    if (this.micAudioContext.state === "suspended") {
      void this.micAudioContext.resume();
    }
    return this.micAudioContext;
  }

  connectTelemetry() {
    if (this.telemetry?.readyState === WebSocket.OPEN) return;
    const socket = new WebSocket(authenticatedUrl("/ws/telemetry", this.auth.token));
    this.telemetry = socket;
    socket.onopen = () => this.callbacks.onTelemetryState?.("connected");
    socket.onclose = () => this.callbacks.onTelemetryState?.("disconnected");
    socket.onerror = () => this.callbacks.onTelemetryState?.("error");
    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        this.callbacks.onTelemetryEvent?.(message);
      } catch {
        this.callbacks.onTelemetryEvent?.({ type: "malformed" });
      }
    };
  }

  connectLive(client = "web") {
    this.ensurePlaybackContext();
    return new Promise((resolve, reject) => {
      const url = authenticatedUrl("/ws/live", this.auth.token);
      const parsedUrl = new URL(url);
      const localHost = ["localhost", "127.0.0.1", "::1"].includes(parsedUrl.hostname);
      if (this.auth.masterPassphrase && parsedUrl.protocol !== "wss:" && !localHost) {
        reject(new Error("Master-authorized voice tools require a secure WSS connection."));
        return;
      }
      const socket = new WebSocket(url);
      socket.binaryType = "arraybuffer";
      this.live = socket;
      const timeout = window.setTimeout(() => {
        socket.close();
        reject(new Error("Live voice connection timed out."));
      }, 12000);

      socket.onopen = () => {
        socket.send(JSON.stringify({
          client,
          sample_rate: 16000,
          channels: 1,
          format: "s16le",
          ...(this.auth.speakerToken ? { speaker_token: this.auth.speakerToken } : {}),
          ...(this.auth.masterPassphrase ? { master_passphrase: this.auth.masterPassphrase } : {}),
        }));
      };

      socket.onmessage = (event) => {
        if (typeof event.data !== "string") {
          this.playPcm(event.data);
          return;
        }
        let message;
        try {
          message = JSON.parse(event.data);
        } catch {
          return;
        }
        if (message.type === "ready") {
          window.clearTimeout(timeout);
          this.callbacks.onLiveState?.("connected");
          resolve(message);
        } else {
          this.callbacks.onLiveEvent?.(message);
        }
      };

      socket.onerror = () => {
        window.clearTimeout(timeout);
        this.callbacks.onLiveState?.("error");
        reject(new Error("Could not connect to the live voice service."));
      };

      socket.onclose = () => {
        window.clearTimeout(timeout);
        this.stopMicrophone();
        this.callbacks.onLiveState?.("disconnected");
        reject(new Error("Live voice connection was closed before setup completed."));
      };
    });
  }

  async acquireMediaStream(timeoutMs = 10000) {
    if (this.mediaStream && this.mediaStream.active) {
      return this.mediaStream;
    }

    const constraints = {
      audio: {
        channelCount: 1,
        sampleRate: 16000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    };

    let timer;
    const timeoutPromise = new Promise((_, reject) => {
      timer = window.setTimeout(() => {
        const err = new Error("Microphone activation timed out. Please check hardware permissions.");
        err.name = "TimeoutError";
        reject(err);
      }, timeoutMs);
    });

    try {
      const stream = await Promise.race([
        navigator.mediaDevices.getUserMedia(constraints),
        timeoutPromise,
      ]);
      window.clearTimeout(timer);
      this.mediaStream = stream;
      return stream;
    } catch (err) {
      window.clearTimeout(timer);
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        throw new Error("Microphone access was denied. Please allow microphone permissions in your browser.");
      } else if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        throw new Error("No microphone device was detected on this system.");
      } else if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        throw new Error("Microphone hardware is busy or in use by another application.");
      } else if (err.name === "TimeoutError") {
        throw new Error("Microphone request timed out. Please check your system audio settings.");
      }
      throw err;
    }
  }

  attachMicrophoneStream(stream) {
    const ctx = this.ensureMicAudioContext();
    this.mediaStream = stream;

    // Disconnect stale nodes before connecting new source
    this.sourceNode?.disconnect();
    this.processor?.disconnect();
    this.silentOutput?.disconnect();

    this.sourceNode = ctx.createMediaStreamSource(stream);
    // Buffer size 2048 samples cuts buffer delay from 85.3ms down to 42.6ms at 48kHz
    this.processor = ctx.createScriptProcessor(2048, 1, 1);
    this.silentOutput = ctx.createGain();
    this.silentOutput.gain.value = 0;

    let lastLevelTime = 0;
    this.processor.onaudioprocess = (event) => {
      if (!this.micEnabled || this.live?.readyState !== WebSocket.OPEN) return;
      const samples = downsampleTo16k(
        event.inputBuffer.getChannelData(0),
        ctx.sampleRate,
      );
      const pcm = toPcm16(samples);
      if (pcm.byteLength) {
        this.live.send(pcm.buffer);
      }

      // Throttle input level calculation and notification to ~35ms (~28fps) to prevent React state thrashing
      const now = performance.now();
      if (now - lastLevelTime >= 35) {
        lastLevelTime = now;
        let sum = 0;
        for (let i = 0; i < samples.length; i += 8) {
          sum += samples[i] * samples[i];
        }
        this.callbacks.onInputLevel?.(Math.sqrt(sum / Math.max(1, Math.ceil(samples.length / 8))));
      }
    };

    this.sourceNode.connect(this.processor);
    this.processor.connect(this.silentOutput);
    this.silentOutput.connect(ctx.destination);

    this.micEnabled = true;
    this.callbacks.onListening?.(true);
  }

  /**
   * High-Performance Concurrent Session Initiation:
   * Concurrently connects WebSocket channel and acquires microphone stream
   * while pre-warming Web Audio contexts in the synchronous user-gesture turn.
   */
  async startLiveSession(client = "web") {
    if (this.sessionStartingPromise) {
      return this.sessionStartingPromise;
    }

    this.sessionStartingPromise = (async () => {
      // 1. Immediately warm AudioContexts during user gesture turn
      this.ensurePlaybackContext();
      this.ensureMicAudioContext();

      // 2. Concurrently initiate WebSocket connection and Microphone acquisition
      const [_, stream] = await Promise.all([
        this.connectLive(client),
        this.acquireMediaStream(),
      ]);

      // 3. Attach acquired stream to the already-warmed audio graph
      this.attachMicrophoneStream(stream);
      return true;
    })();

    try {
      return await this.sessionStartingPromise;
    } finally {
      this.sessionStartingPromise = null;
    }
  }

  async startMicrophone() {
    if (!this.live || this.live.readyState !== WebSocket.OPEN) {
      throw new Error("Connect to live voice before enabling the microphone.");
    }
    if (this.micEnabled) return;
    if (this.micActivationPromise) return this.micActivationPromise;

    this.micActivationPromise = (async () => {
      this.ensurePlaybackContext();
      this.ensureMicAudioContext();

      const stream = await this.acquireMediaStream();
      this.attachMicrophoneStream(stream);
    })();

    try {
      await this.micActivationPromise;
    } finally {
      this.micActivationPromise = null;
    }
  }

  stopMicrophone() {
    this.micEnabled = false;
    if (this.live?.readyState === WebSocket.OPEN) {
      this.live.send(JSON.stringify({ type: "audio_end" }));
    }
    this.callbacks.onListening?.(false);
    this.callbacks.onInputLevel?.(0);

    // Disconnect audio processing nodes
    this.sourceNode?.disconnect();
    this.sourceNode = null;
    this.processor?.disconnect();
    this.processor = null;
    this.silentOutput?.disconnect();
    this.silentOutput = null;

    // Stop and release all microphone hardware tracks immediately
    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    // Suspend audio context instead of closing to allow near-zero-latency warm re-enable
    if (this.micAudioContext && this.micAudioContext.state === "running") {
      void this.micAudioContext.suspend();
    }
  }

  sendText(text) {
    if (this.live?.readyState !== WebSocket.OPEN) throw new Error("Live voice is not connected.");
    this.ensurePlaybackContext();
    this.live.send(JSON.stringify({ type: "text", text }));
  }

  playPcm(buffer) {
    if (!buffer || buffer.byteLength === 0) return;
    const ctx = this.ensurePlaybackContext();

    const samples = new Int16Array(buffer);
    if (samples.length === 0) return;

    const audio = ctx.createBuffer(1, samples.length, 24000);
    const channel = audio.getChannelData(0);
    for (let i = 0; i < samples.length; i += 1) {
      channel[i] = samples[i] / 32768.0;
    }

    const source = ctx.createBufferSource();
    source.buffer = audio;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    if (this.playbackAt < now) {
      this.playbackAt = now + 0.04;
    }

    source.start(this.playbackAt);
    this.playbackAt += audio.duration;
    this.callbacks.onSpeaking?.(true);

    source.onended = () => {
      if (this.playbackContext && this.playbackContext.currentTime >= this.playbackAt - 0.05) {
        this.callbacks.onSpeaking?.(false);
      }
    };
  }

  close() {
    this.stopMicrophone();
    if (this.micAudioContext && this.micAudioContext.state !== "closed") {
      void this.micAudioContext.close();
    }
    this.micAudioContext = null;
    if (this.playbackContext && this.playbackContext.state !== "closed") {
      void this.playbackContext.close();
    }
    this.playbackContext = null;
    this.live?.close();
    this.telemetry?.close();
    this.callbacks.onLiveState?.("disconnected");
  }
}