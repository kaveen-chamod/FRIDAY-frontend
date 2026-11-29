import React, { useRef, useEffect, useState, useCallback } from "react";
import {
  Hand,
  Eye,
  EyeOff,
  X,
  Zap,
  Minimize2,
  Maximize2,
  Sliders,
  Play,
  Pause,
  RefreshCw,
  Layers,
  ZoomIn,
  Compass
} from "lucide-react";
import { HandTracker } from "../services/handTracker.js";
import { GestureController } from "../services/gestureController.js";
import { gestureAdapter } from "../services/gestureAdapter.js";
import { OPEN, FIST, PEACE, POINT, NONE } from "../services/gestures.js";

// Skeleton bone connections for 21 MediaPipe hand landmarks
const HAND_EDGES = [
  [0, 1], [1, 2], [2, 3], [3, 4],        // Thumb
  [0, 5], [5, 6], [6, 7], [7, 8],        // Index
  [5, 9], [9, 10], [10, 11], [11, 12],   // Middle
  [9, 13], [13, 14], [14, 15], [15, 16], // Ring
  [13, 17], [17, 18], [18, 19], [19, 20],// Pinky
  [0, 17]                                // Palm base
];

const POSE_INFO = {
  [OPEN]: { label: "OPEN HAND", icon: "✋", color: "#00f0ff", action: "EXPLODING VIEW" },
  [FIST]: { label: "FIST", icon: "✊", color: "#ffd166", action: "ASSEMBLE" },
  [PEACE]: { label: "PEACE", icon: "✌", color: "#ff6bd6", action: "CYCLE VIEW" },
  [POINT]: { label: "POINTING", icon: "☝", color: "#7dff9b", action: "SELECT COMPONENT" },
  pinch: { label: "PINCH", icon: "👌", color: "#ff9f43", action: "PULL OUT / INSPECT" },
  snap: { label: "SNAP", icon: "💥", color: "#ff3333", action: "SUMMON / DISMISS" },
  [NONE]: { label: "STANDBY", icon: "·", color: "#6e6e6e", action: "ACQUIRING HAND" },
  other: { label: "MOVING", icon: "🤚", color: "#a1887d", action: "ROTATING" }
};

export default function HandGestureController({
  onGesture,
  onClose,
  active = true,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const trackerRef = useRef(null);
  const controllerRef = useRef(null);
  const animFrameRef = useRef(null);
  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;

  const [statusText, setStatusText] = useState("INITIALIZING...");
  const [cameraError, setCameraError] = useState(null);
  const [isTracking, setIsTracking] = useState(false);
  const [handCount, setHandCount] = useState(0);
  const [currentPose, setCurrentPose] = useState(NONE);
  const [currentOpenness, setCurrentOpenness] = useState(0);
  const [isPinching, setIsPinching] = useState(false);
  const [delegate, setDelegate] = useState("GPU");
  const [fps, setFps] = useState(0);
  const [detectLatencyMs, setDetectLatencyMs] = useState(0);
  const [sensitivity, setSensitivity] = useState("standard");
  const [minimized, setMinimized] = useState(false);
  const [showPreview, setShowPreview] = useState(true);
  const [isPaused, setIsPaused] = useState(false);

  // Initialize MediaPipe Tracker & Controller
  useEffect(() => {
    if (!active) return;
    let isCancelled = false;

    const controller = new GestureController(4);
    controllerRef.current = controller;

    async function initTracker() {
      try {
        setCameraError(null);
        const tracker = new HandTracker(videoRef.current);
        trackerRef.current = tracker;

        const result = await tracker.start((msg) => {
          if (!isCancelled) setStatusText(msg);
        });

        if (isCancelled) {
          tracker.stop();
          return;
        }

        setDelegate(result?.delegate || "GPU");
        setStatusText("");

        gestureAdapter.emitGesture({
          type: "gesture:camera-ready",
          delegate: result?.delegate || "GPU",
        });

        // Polling loop for VIDEO mode
        const loop = () => {
          if (isCancelled) return;

          if (!isPaused && trackerRef.current && controllerRef.current) {
            const hands = trackerRef.current.poll();
            if (hands !== undefined) {
              const nowSec = performance.now() / 1000;
              const snapped = controllerRef.current.onHands(hands, nowSec);

              const tracking = controllerRef.current.handVisible(nowSec);
              const numHands = (hands && hands.length) || 0;
              const primaryLm = controllerRef.current.landmarks;
              const pinching = controllerRef.current.pinch;
              const pose = controllerRef.current.pose;
              const openVal = controllerRef.current.openness;

              setIsTracking(tracking);
              setHandCount(numHands);
              setIsPinching(pinching);
              setCurrentPose(snapped ? "snap" : pinching ? "pinch" : pose);
              setCurrentOpenness(openVal);
              setFps(Math.round(trackerRef.current.fps || 0));
              setDetectLatencyMs(Math.round(trackerRef.current.detectMs || 0));

              // Legacy onGesture callback support
              if (tracking && primaryLm) {
                const indexTip = primaryLm[8];
                const thumbTip = primaryLm[4];
                onGestureRef.current?.({
                  isTracking: true,
                  deltaX: controllerRef.current.handX - 0.5,
                  deltaY: controllerRef.current.handY - 0.5,
                  zoomDelta: controllerRef.current.prevSpread ? 0.05 : 0,
                  isPinching: pinching,
                  openness: openVal,
                  roll: controllerRef.current.roll,
                  pose: pose,
                });
              } else {
                onGestureRef.current?.({
                  isTracking: false,
                  deltaX: 0,
                  deltaY: 0,
                  zoomDelta: 0,
                  isPinching: false,
                });
              }

              // Draw Cyberpunk Hand Skeleton Overlay
              drawReticle(
                canvasRef.current,
                primaryLm,
                controllerRef.current.secondVisible(nowSec) ? controllerRef.current.second : null,
                pinching,
                pose,
                controllerRef.current.aspect
              );
            }
          }

          animFrameRef.current = requestAnimationFrame(loop);
        };

        animFrameRef.current = requestAnimationFrame(loop);
      } catch (err) {
        console.error("[HandGestureController] Tracker start error:", err);
        if (!isCancelled) {
          setCameraError(err.message || "Camera access or MediaPipe model initialization failed.");
          gestureAdapter.emitGesture({
            type: "gesture:tracking-error",
            error: err.message,
          });
        }
      }
    }

    initTracker();

    return () => {
      isCancelled = true;
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (trackerRef.current) {
        trackerRef.current.stop();
        trackerRef.current = null;
      }
      if (controllerRef.current) {
        controllerRef.current.reset();
        controllerRef.current = null;
      }
      gestureAdapter.emitGesture({
        type: "gesture:camera-stopped",
      });
      onGestureRef.current?.({
        isTracking: false,
        deltaX: 0,
        deltaY: 0,
        zoomDelta: 0,
        isPinching: false,
      });
    };
  }, [active, isPaused]);

  // Cyberpunk Hand Skeleton Overlay Renderer
  const drawReticle = (canvas, primaryLm, secondaryLm, pinching, pose, aspect = 1.0) => {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const W = canvas.width;
    const H = canvas.height;

    // Helper to map normalized [0..1] coordinates to screen pixels
    const toPx = (p) => [p[0] * W, p[1] * H];

    // Draw Primary Hand
    if (primaryLm && primaryLm.length >= 21) {
      const color = pinching ? "#ff9f43" : POSE_INFO[pose]?.color || "#00f0ff";
      ctx.lineWidth = 2.0;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.globalAlpha = 0.85;

      // Draw bones
      ctx.beginPath();
      for (const [a, b] of HAND_EDGES) {
        const p1 = toPx(primaryLm[a]);
        const p2 = toPx(primaryLm[b]);
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
      }
      ctx.stroke();

      // Draw landmark joints
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1.0;
      for (let i = 0; i < primaryLm.length; i++) {
        const [x, y] = toPx(primaryLm[i]);
        const isTip = i === 4 || i === 8 || i === 12 || i === 16 || i === 20;
        ctx.beginPath();
        ctx.arc(x, y, isTip ? 3.5 : 2.0, 0, Math.PI * 2);
        ctx.fillStyle = isTip ? color : "#ffffff";
        ctx.fill();
      }

      // If pointing, draw pointer crosshair reticle on index fingertip
      if (pose === POINT) {
        const [ix, iy] = toPx(primaryLm[8]);
        ctx.strokeStyle = "#7dff9b";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ix, iy, 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      // If pinching, connect thumb & index with energetic line
      if (pinching) {
        const [tx, ty] = toPx(primaryLm[4]);
        const [ix, iy] = toPx(primaryLm[8]);
        ctx.strokeStyle = "#ff3333";
        ctx.lineWidth = 3.0;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(ix, iy);
        ctx.stroke();
      }
    }

    // Draw Secondary Hand (Lavender) & Zoom Bridge Line
    if (secondaryLm && secondaryLm.length >= 21) {
      const color = "#b69cff";
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.globalAlpha = 0.75;

      ctx.beginPath();
      for (const [a, b] of HAND_EDGES) {
        const p1 = toPx(secondaryLm[a]);
        const p2 = toPx(secondaryLm[b]);
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
      }
      ctx.stroke();

      // Zoom Bridge: Dashed line connecting primary middle MCP to secondary middle MCP
      if (primaryLm && primaryLm.length >= 21) {
        const pA = toPx(primaryLm[9]);
        const pB = toPx(secondaryLm[9]);
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = "#b69cff";
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(pA[0], pA[1]);
        ctx.lineTo(pB[0], pB[1]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Label zoom distance
        ctx.fillStyle = "#e8dcff";
        ctx.font = "9px 'Orbitron', monospace";
        ctx.textAlign = "center";
        ctx.fillText("2-HAND ZOOM", (pA[0] + pB[0]) / 2, (pA[1] + pB[1]) / 2 - 8);
      }
    }
  };

  const handleSensitivityChange = (e) => {
    const val = e.target.value;
    setSensitivity(val);
    if (controllerRef.current) {
      controllerRef.current.setGestureSensitivity(val);
    }
  };

  if (!active) return null;

  const currentPoseMeta = POSE_INFO[currentPose] || POSE_INFO[NONE];

  return (
    <div
      className={`absolute top-16 right-3 z-30 transition-all duration-300 rounded-lg overflow-hidden border ${
        isPinching
          ? "border-[#ff9f43] shadow-[0_0_24px_rgba(255,159,67,0.5)]"
          : isTracking
          ? "border-[#00f0ff] shadow-[0_0_24px_rgba(0,240,255,0.4)]"
          : "border-[rgba(78,78,78,0.7)] bg-black/90"
      } bg-[#10161b]/95 backdrop-blur-md`}
      style={{ width: minimized ? "200px" : "280px" }}
    >
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-2.5 py-1.5 bg-[rgba(20,20,20,0.92)] border-b border-[rgba(78,78,78,0.5)]">
        <div className="flex items-center gap-1.5">
          <Hand
            size={13}
            className={isPinching ? "text-[#ff9f43]" : isTracking ? "text-[#00f0ff]" : "text-[#a1887d]"}
          />
          <span className="font-['Orbitron'] text-[9px] font-semibold tracking-wider text-[#00f0ff]">
            WONDERSNAP GESTURE ENGINE
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsPaused((p) => !p)}
            className="p-1 text-[#a1887d] hover:text-[#00f0ff] transition"
            title={isPaused ? "Resume Gesture Engine" : "Pause Gesture Engine"}
          >
            {isPaused ? <Play size={11} className="text-emerald-400" /> : <Pause size={11} />}
          </button>
          <button
            onClick={() => setShowPreview((v) => !v)}
            className="p-1 text-[#a1887d] hover:text-[#00f0ff] transition"
            title={showPreview ? "Hide Camera Feed" : "Show Camera Feed"}
          >
            {showPreview ? <Eye size={11} /> : <EyeOff size={11} />}
          </button>
          <button
            onClick={() => setMinimized((v) => !v)}
            className="p-1 text-[#a1887d] hover:text-[#00f0ff] transition"
            title={minimized ? "Maximize View" : "Minimize View"}
          >
            {minimized ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 text-[#a1887d] hover:text-[#ff4444] transition"
              title="Close Gesture Controller"
            >
              <X size={11} />
            </button>
          )}
        </div>
      </div>

      {/* Main Viewport */}
      {!minimized && (
        <div className="flex flex-col">
          {/* Video & Tracking Canvas Viewport */}
          <div className="relative aspect-[4/3] w-full bg-black overflow-hidden">
            <video
              ref={videoRef}
              className={`w-full h-full object-cover transform -scale-x-100 ${
                showPreview ? "opacity-50" : "opacity-0"
              }`}
              playsInline
              muted
              autoPlay
            />
            <canvas
              ref={canvasRef}
              width={280}
              height={210}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />

            {/* Error or Status Messages */}
            {cameraError ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-3 text-center bg-black/90">
                <span className="text-[10px] font-['Rajdhani'] text-[#ff4444] leading-relaxed">
                  {cameraError}
                </span>
              </div>
            ) : statusText ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center bg-black/70">
                <RefreshCw size={16} className="text-[#00f0ff] animate-spin mb-1.5" />
                <span className="font-['Orbitron'] text-[9px] text-[#00f0ff] tracking-wider animate-pulse">
                  {statusText}
                </span>
              </div>
            ) : !isTracking ? (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-2 text-center pointer-events-none">
                <span className="font-['Orbitron'] text-[9px] text-[#00f0ff]/70 tracking-widest animate-pulse">
                  [ SENSOR READY · PRESENT HAND ]
                </span>
                <span className="font-['Rajdhani'] text-[8px] text-[#a1887d] mt-1">
                  Snap: Summon/Dismiss | Open: Explode | Fist: Assemble | Point: Pick
                </span>
              </div>
            ) : null}

            {/* In-Canvas Telemetry Badges */}
            <div className="absolute top-1.5 left-2 right-2 flex items-center justify-between pointer-events-none text-[8px] font-['Orbitron']">
              <span className={`px-1.5 py-0.5 rounded border ${
                isTracking
                  ? "bg-[#00f0ff]/15 border-[#00f0ff]/40 text-[#00f0ff]"
                  : "bg-black/40 border-[rgba(78,78,78,0.4)] text-[#6e6e6e]"
              }`}>
                {isTracking ? `HANDS: ${handCount}` : "NO HAND"}
              </span>

              <span className="px-1.5 py-0.5 rounded bg-black/50 border border-[rgba(78,78,78,0.4)] text-[#a1887d]">
                {fps} FPS · {detectLatencyMs}ms ({delegate})
              </span>
            </div>

            {/* Bottom Recognized Pose Overlay */}
            <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between pointer-events-none text-[9px] font-['Orbitron']">
              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-black/70 border border-[rgba(78,78,78,0.5)]">
                <span className="text-base">{currentPoseMeta.icon}</span>
                <span style={{ color: currentPoseMeta.color }} className="font-bold">
                  {currentPoseMeta.label}
                </span>
              </div>

              {currentPoseMeta.action && (
                <span className="text-[8px] text-[#a1887d] bg-black/60 px-1.5 py-0.5 rounded">
                  {currentPoseMeta.action}
                </span>
              )}
            </div>
          </div>

          {/* Continuous Interaction Telemetry & Settings Panel */}
          <div className="p-2.5 bg-[#0b1015] border-t border-[rgba(78,78,78,0.5)] flex flex-col gap-2">
            {/* Continuous Hand Openness Meter */}
            <div>
              <div className="flex items-center justify-between text-[8px] font-['Orbitron'] mb-1">
                <span className="text-[#a1887d] flex items-center gap-1">
                  <Layers size={10} className="text-[#00f0ff]" /> EXPLODED VIEW OPENNESS
                </span>
                <span className="text-[#00f0ff] font-mono">
                  {Math.round(currentOpenness * 100)}%
                </span>
              </div>
              <div className="w-full bg-[rgba(78,78,78,0.4)] h-1.5 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#00f0ff] transition-all duration-150 shadow-[0_0_8px_#00f0ff]"
                  style={{ width: `${Math.min(100, Math.max(0, currentOpenness * 100))}%` }}
                />
              </div>
            </div>

            {/* Gesture Sensitivity Profile Selector */}
            <div className="flex items-center justify-between pt-1 border-t border-[rgba(78,78,78,0.3)] text-[8px] font-['Orbitron']">
              <span className="text-[#a1887d] flex items-center gap-1">
                <Sliders size={10} /> PROFILE
              </span>
              <select
                value={sensitivity}
                onChange={handleSensitivityChange}
                className="bg-black/60 border border-[rgba(78,78,78,0.5)] rounded px-1.5 py-0.5 text-[#00f0ff] text-[8px] font-['Orbitron'] focus:outline-none"
              >
                <option value="standard">STANDARD</option>
                <option value="forgiving">FORGIVING (TOLERANT)</option>
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
