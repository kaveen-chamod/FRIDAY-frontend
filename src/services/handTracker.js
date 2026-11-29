/**
 * F.R.I.D.A.Y. MediaPipe Hand Tracker Service
 * 
 * Powered by @mediapipe/tasks-vision HandLandmarker and models/hand_landmarker.task.
 * Supports GPU acceleration with CPU fallback, up to 2 hands, mirrored selfie view,
 * and strictly increasing timestamps in VIDEO running mode.
 */

import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

const LOCAL_WASM_PATH = "/wasm";
const CDN_WASM_PATH = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.17/wasm";
const MODEL_ASSET_PATH = "/models/hand_landmarker.task";

export class HandTracker {
  constructor(videoElement) {
    this.video = videoElement;
    this.landmarker = null;
    this.stream = null;
    this.running = false;
    this.delegate = "GPU";
    this.lastVideoTime = -1;
    this.lastTs = 0;
    this.frames = 0;
    this.fps = 0;
    this.detectMs = 0;
    this._fpsCount = 0;
    this._lastFpsTime = performance.now();
    this.newFrame = false;
  }

  async start(onStatus = () => {}) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access not supported by browser (getUserMedia missing).");
    }

    onStatus("REQUESTING CAMERA ACCESS...");
    this.stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        facingMode: "user",
        frameRate: { ideal: 30 },
      },
      audio: false,
    });

    if (this.video) {
      this.video.srcObject = this.stream;
      this.video.muted = true;
      this.video.playsInline = true;
      await this.video.play();
    }

    onStatus("INITIALIZING MEDIAPIPE HAND LANDMARKER...");

    // Try local wasm first, then CDN if local fetch is unavailable
    let fileset;
    try {
      fileset = await FilesetResolver.forVisionTasks(LOCAL_WASM_PATH);
    } catch (wasmErr) {
      console.warn("[HandTracker] Local wasm failed, falling back to CDN:", wasmErr);
      fileset = await FilesetResolver.forVisionTasks(CDN_WASM_PATH);
    }

    const createLandmarker = (delegate) =>
      HandLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: MODEL_ASSET_PATH,
          delegate: delegate,
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });

    try {
      this.landmarker = await createLandmarker("GPU");
      this.delegate = "GPU";
    } catch (gpuErr) {
      console.warn("[HandTracker] GPU delegate failed, falling back to CPU:", gpuErr);
      this.landmarker = await createLandmarker("CPU");
      this.delegate = "CPU";
    }

    this.running = true;
    onStatus("");
    return { delegate: this.delegate };
  }

  /**
   * Polls the video stream for hand landmarks.
   * Runs detection only when a new frame is ready.
   * Returns: list of hands, each containing 21 normalized [x, y] coordinates (mirrored for selfie view).
   */
  poll() {
    const v = this.video;
    if (!this.running || !this.landmarker || !v || v.readyState < 2 || v.currentTime === this.lastVideoTime) {
      return undefined;
    }

    this.lastVideoTime = v.currentTime;
    this.newFrame = true;

    // MediaPipe VIDEO mode requires strictly increasing timestamps
    const nowMs = Math.round(performance.now());
    const ts = Math.max(nowMs, this.lastTs + 1);
    this.lastTs = ts;

    const t0 = performance.now();
    const result = this.landmarker.detectForVideo(v, ts);
    this.detectMs = performance.now() - t0;

    this.frames++;
    this._fpsCount++;

    const now = performance.now();
    if (now - this._lastFpsTime >= 1000) {
      this.fps = (this._fpsCount * 1000) / (now - this._lastFpsTime);
      this._fpsCount = 0;
      this._lastFpsTime = now;
    }

    if (!result || !result.landmarks) {
      return [];
    }

    // Mirror X coordinates for natural selfie perspective: [1 - p.x, p.y]
    return result.landmarks.map((hand) => hand.map((p) => [1 - p.x, p.y]));
  }

  stop() {
    this.running = false;
    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    if (this.landmarker?.close) {
      try {
        this.landmarker.close();
      } catch (err) {
        console.warn("[HandTracker] Error closing landmarker:", err);
      }
      this.landmarker = null;
    }
  }
}

export default HandTracker;

