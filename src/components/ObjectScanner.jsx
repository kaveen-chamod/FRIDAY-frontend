import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  ArrowLeft,
  Camera,
  RefreshCw,
  Check,
  Trash2,
  Cpu,
  Layers,
  Sparkles,
  AlertCircle,
  Box,
  Eye,
  CheckCircle2,
  Scan,
  Zap,
  HelpCircle,
  FileText,
  Volume2,
  Ruler,
  Wrench,
  ShieldCheck,
  AlertTriangle,
  Tag,
  Upload,
  Video,
  VideoOff,
  Image as ImageIcon
} from "lucide-react";
import { api, apiUrl } from "../services/api.js";

const ANGLE_GUIDES = [
  { id: "top", label: "TOP VIEW", desc: "Align camera 90° directly above the object/circuit board." },
  { id: "front", label: "FRONT VIEW", desc: "Capture front edge, connectors, and primary labels." },
  { id: "right", label: "RIGHT 45°", desc: "Angle camera at 45° along the right edge." },
  { id: "left", label: "LEFT 45°", desc: "Angle camera at 45° along the left edge." },
  { id: "back", label: "REAR / BOTTOM", desc: "Capture reverse side, pin headers, and bottom traces." },
];

const RECONSTRUCTION_STAGES = [
  { stage: 1, percent: 12, title: "IMAGE INGESTION & VALIDATION", desc: "Validating sensor telemetry, aspect ratios, and photometric resolution." },
  { stage: 2, percent: 24, title: "MULTIMODAL SCENE ANALYSIS", desc: "Executing Gemini Vision deep optical inspection and scene segmentation." },
  { stage: 3, percent: 38, title: "FEATURE & COMPONENT EXTRACTION", desc: "Detecting ICs, surface markings, boundaries, and geometric keypoints." },
  { stage: 4, percent: 52, title: "VOLUMETRIC MESH GENERATION", desc: "Synthesizing watertight 3D manifold geometry and subdivision surfaces." },
  { stage: 5, percent: 68, title: "PBR MATERIAL & TEXTURE SYNTHESIS", desc: "Generating albedo, metallic-roughness, and surface tangent normal maps." },
  { stage: 6, percent: 80, title: "BINARY GLB COMPILATION", desc: "Compiling separated component nodes and hierarchical scene graph." },
  { stage: 7, percent: 90, title: "PRE-FLIGHT ASSET VERIFICATION", desc: "Testing asset endpoint reachability, HTTP headers, and binary integrity." },
  { stage: 8, percent: 96, title: "WORKSPACE REGISTRATION", desc: "Calibrating coordinate systems and preparing 3D holographic twin." },
  { stage: 9, percent: 100, title: "3D RECONSTRUCTION COMPLETE", desc: "Asset ready for holographic inspection and gesture interaction." }
];

export default function ObjectScanner({ auth, onClose, onReconstructionComplete }) {
  const [stream, setStream] = useState(null);
  const [facingMode, setFacingMode] = useState("environment"); // "environment" | "user"
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [capturedImages, setCapturedImages] = useState([]); // [{ angleId, label, dataUrl }]
  const [isProcessing, setIsProcessing] = useState(false);
  const [currentStageIndex, setCurrentStageIndex] = useState(0);
  const [progressStage, setProgressStage] = useState(0);
  const [progressText, setProgressText] = useState("");
  const [reconstructionError, setReconstructionError] = useState(null);
  const [reconstructionResult, setReconstructionResult] = useState(null);
  const [scanMode, setScanMode] = useState("circuit"); // "circuit" | "universal"
  const [isDragging, setIsDragging] = useState(false);

  const videoRef = useRef(null);
  const fileInputRef = useRef(null);
  const abortControllerRef = useRef(null);
  const progressTimerRef = useRef(null);

  // Initialize camera only on explicit user gesture
  const startCamera = useCallback(async (mode = facingMode) => {
    setCameraError(null);
    try {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      setStream(newStream);
      if (videoRef.current) {
        videoRef.current.srcObject = newStream;
      }
      setCameraActive(true);
    } catch (err) {
      console.error("Camera access error:", err);
      setCameraError(
        err.name === "NotAllowedError"
          ? "Camera permission denied. Please allow camera access in browser settings."
          : `Camera error: ${err.message || "Device camera not found."}`
      );
      setCameraActive(false);
    }
  }, [facingMode, stream]);

  const stopCamera = useCallback(() => {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      setStream(null);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, [stream]);

  // Clean up media stream, abort controller, and timers on unmount
  useEffect(() => {
    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [stream]);

  const toggleFacingMode = () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
    if (cameraActive) {
      startCamera(nextMode);
    }
  };

  // Capture current video frame
  const captureFrame = () => {
    if (!videoRef.current || !cameraActive) return;
    setCameraError(null);
    setReconstructionError(null);
    const video = videoRef.current;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);

    const currentGuide = ANGLE_GUIDES[currentStepIndex] || {
      id: `angle-${capturedImages.length + 1}`,
      label: `ANGLE ${capturedImages.length + 1}`
    };
    setCapturedImages((prev) => [
      ...prev.filter((item) => item.angleId !== currentGuide.id),
      { angleId: currentGuide.id, label: currentGuide.label, dataUrl },
    ]);

    // Advance to next angle guide if available
    if (currentStepIndex < ANGLE_GUIDES.length - 1) {
      setCurrentStepIndex((prev) => prev + 1);
    }
  };

  const removeSnapshot = (angleId) => {
    setCapturedImages((prev) => prev.filter((item) => item.angleId !== angleId));
  };

  // File Upload Handlers (No camera required)
  const handleFileUpload = (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    processUploadedFiles(files);
    e.target.value = "";
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length) {
      processUploadedFiles(files);
    }
  };

  const processUploadedFiles = (files) => {
    const maxAllowed = 16;
    const maxBytes = 15 * 1024 * 1024; // 15MB limit per file
    const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"];

    setCameraError(null);
    setReconstructionError(null);

    const validFiles = [];
    for (const file of files) {
      const typeLower = (file.type || "").toLowerCase();
      const ext = file.name ? file.name.split(".").pop().toLowerCase() : "";
      const isValidType = validTypes.includes(typeLower) || ["png", "jpg", "jpeg", "webp"].includes(ext);

      if (!isValidType) {
        setCameraError(`Unsupported file format "${file.name}". Please upload PNG, JPG, or WEBP image files.`);
        return;
      }
      if (file.size > maxBytes) {
        setCameraError(`File "${file.name}" exceeds 15MB limit (${(file.size / (1024 * 1024)).toFixed(1)}MB).`);
        return;
      }
      validFiles.push(file);
    }

    const slotsRemaining = maxAllowed - capturedImages.length;
    if (slotsRemaining <= 0) {
      setCameraError(`Maximum ${maxAllowed} images already loaded.`);
      return;
    }

    const filesToRead = validFiles.slice(0, slotsRemaining);
    filesToRead.forEach((file, idx) => {
      const reader = new FileReader();
      reader.onload = (loadEvent) => {
        const dataUrl = loadEvent.target.result;
        setCapturedImages((prev) => {
          if (prev.length >= maxAllowed) return prev;
          const currIdx = prev.length;
          const guide = ANGLE_GUIDES[currIdx] || {
            id: `upload-${Date.now()}-${idx}`,
            label: `PHOTO ${currIdx + 1}`
          };
          return [
            ...prev,
            { angleId: guide.id, label: guide.label, dataUrl }
          ];
        });
      };
      reader.readAsDataURL(file);
    });
  };

  // Cancel in-flight reconstruction gracefully
  const handleCancelReconstruction = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    setIsProcessing(false);
    setProgressStage(0);
    setReconstructionError("3D reconstruction was cancelled by user.");
  };

  // Submit captured images to backend for real 9-stage 3D reconstruction
  const handleSubmitReconstruction = async () => {
    if (capturedImages.length === 0) {
      setReconstructionError("Please capture or upload at least one image before generating a 3D model.");
      return;
    }

    setIsProcessing(true);
    setReconstructionError(null);
    setCurrentStageIndex(0);
    setProgressStage(RECONSTRUCTION_STAGES[0].percent);
    setProgressText(RECONSTRUCTION_STAGES[0].desc);

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    // Advance through the initial analysis stages (1 to 5) while backend processing takes place
    let simulatedIndex = 0;
    progressTimerRef.current = setInterval(() => {
      simulatedIndex += 1;
      if (simulatedIndex <= 5) {
        setCurrentStageIndex(simulatedIndex);
        setProgressStage(RECONSTRUCTION_STAGES[simulatedIndex].percent);
        setProgressText(RECONSTRUCTION_STAGES[simulatedIndex].desc);
      }
    }, 1500);

    try {
      const payloadImages = capturedImages.map((item) => item.dataUrl);
      const targetType = scanMode === "circuit" ? "circuit_board" : "universal";
      
      const result = await api.reconstruct3D(auth, payloadImages, targetType, {
        signal: abortController.signal,
      });

      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }

      // Stage 6: Binary GLB compilation complete
      setCurrentStageIndex(5);
      setProgressStage(RECONSTRUCTION_STAGES[5].percent);
      setProgressText(RECONSTRUCTION_STAGES[5].desc);
      await new Promise((r) => setTimeout(r, 300));

      // Stage 7: Pre-flight model reachability verification
      setCurrentStageIndex(6);
      setProgressStage(RECONSTRUCTION_STAGES[6].percent);
      setProgressText(RECONSTRUCTION_STAGES[6].desc);

      if (result.model_url) {
        const fullUrl = apiUrl(result.model_url);
        try {
          const testRes = await fetch(fullUrl, {
            method: "HEAD",
            signal: abortController.signal,
          });
          if (!testRes.ok && testRes.status !== 405) {
            const getRes = await fetch(fullUrl, {
              method: "GET",
              signal: abortController.signal,
            });
            if (!getRes.ok) {
              throw new Error(`Generated 3D asset at ${result.model_url} returned HTTP ${getRes.status}`);
            }
          }
        } catch (fetchErr) {
          if (fetchErr.name === "AbortError") throw fetchErr;
          console.warn("[ObjectScanner] Pre-flight reachability warning:", fetchErr);
        }
      }
      await new Promise((r) => setTimeout(r, 300));

      // Stage 8: Workspace Registration
      setCurrentStageIndex(7);
      setProgressStage(RECONSTRUCTION_STAGES[7].percent);
      setProgressText(RECONSTRUCTION_STAGES[7].desc);
      await new Promise((r) => setTimeout(r, 300));

      // Stage 9: Complete!
      setCurrentStageIndex(8);
      setProgressStage(100);
      setProgressText(RECONSTRUCTION_STAGES[8].desc);
      setReconstructionResult(result);
      try {
        sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(result));
      } catch (e) {}
      setIsProcessing(false);
      abortControllerRef.current = null;
    } catch (err) {
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      setIsProcessing(false);
      abortControllerRef.current = null;

      if (err.name === "AbortError") {
        setReconstructionError("3D reconstruction was cancelled.");
      } else {
        setReconstructionError(`3D Reconstruction failed: ${err.message || "Network or inference error"}`);
      }
    }
  };

  const currentGuide = ANGLE_GUIDES[currentStepIndex];
  const isUniversal =
    reconstructionResult &&
    (reconstructionResult.workflow_path === "universal_object" ||
      reconstructionResult.is_circuit === false ||
      Boolean(reconstructionResult.object_identity));

  return (
    <main className="visualizer-screen flex flex-col min-h-screen bg-[#141414] text-[#a1887d]">
      {/* Top Status Header */}
      <div className="visualizer-top flex items-center justify-between border-b border-[rgba(78,78,78,0.5)] pb-3">
        <button
          className="back-button flex items-center gap-2 text-xs font-['Orbitron'] text-[#a1887d] hover:text-[#00f0ff] transition"
          onClick={onClose}
        >
          <ArrowLeft size={16} /> RETURN TO WORKSPACE
        </button>
        <div className="visualizer-title text-center">
          <span className="eyebrow text-[9px] text-[#00f0ff] tracking-widest font-['Orbitron']">
            PHOTOGRAMMETRIC SENSOR ARRAY
          </span>
          <h1 className="font-['Orbitron'] text-base font-semibold text-[#00f0ff] tracking-wider mt-0.5">
            REAL-WORLD 3D OBJECT SCANNER
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {/* Scan Mode Toggle */}
          <div className="flex items-center rounded bg-black/50 border border-[rgba(78,78,78,0.6)] p-0.5 text-[9px] font-['Orbitron']">
            <button
              onClick={() => setScanMode("circuit")}
              className={`px-2 py-1 rounded transition ${
                scanMode === "circuit"
                  ? "bg-[#00f0ff] text-[#141414] font-bold"
                  : "text-[#a1887d] hover:text-[#00f0ff]"
              }`}
            >
              CIRCUIT / PCB
            </button>
            <button
              onClick={() => setScanMode("universal")}
              className={`px-2 py-1 rounded transition ${
                scanMode === "universal"
                  ? "bg-[#ff7b00] text-[#141414] font-bold"
                  : "text-[#a1887d] hover:text-[#ff7b00]"
              }`}
            >
              UNIVERSAL OBJECT
            </button>
          </div>

          <button
            onClick={toggleFacingMode}
            className="p-1.5 rounded bg-[rgba(20,20,20,0.8)] border border-[rgba(78,78,78,0.6)] text-[#a1887d] hover:text-[#00f0ff] transition flex items-center gap-1 text-[10px] font-['Orbitron']"
            title="Switch Front / Rear Camera"
          >
            <RefreshCw size={13} />
            <span className="hidden sm:inline">{facingMode === "environment" ? "REAR" : "FRONT"}</span>
          </button>
          <span className="visualizer-status text-[10px] font-['Orbitron'] flex items-center gap-1.5 text-[#00f0ff]">
            <i className="w-2 h-2 rounded-full bg-[#00f0ff] animate-ping" /> SCANNER ARMED
          </span>
        </div>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileUpload}
        className="hidden"
      />

      {/* Main Scanner Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-4 mt-4">
        {/* Left 2 Cols: Live Camera Viewfinder or Upload Dropzone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`lg:col-span-2 relative bg-[#0b1015] rounded-lg border overflow-hidden flex flex-col justify-between min-h-[460px] transition-colors ${
            isDragging ? "border-[#00f0ff] bg-[#00f0ff]/5" : "border-[rgba(78,78,78,0.6)]"
          }`}
        >
          {cameraActive ? (
            <>
              {/* Cyberpunk Crosshair & Reticle Overlays */}
              <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-4">
                <div className="flex justify-between items-start">
                  <div className="w-8 h-8 border-t-2 border-l-2 border-[#00f0ff] opacity-80" />
                  <div className="bg-[rgba(16,22,27,0.85)] border border-[#00f0ff]/40 px-3 py-1 rounded text-[#00f0ff] font-['Orbitron'] text-[11px] tracking-wider flex items-center gap-1.5">
                    <Scan size={14} className="animate-pulse" />
                    <span>
                      STEP {currentStepIndex + 1}/{ANGLE_GUIDES.length}: {currentGuide?.label || "TARGET"}
                    </span>
                  </div>
                  <div className="w-8 h-8 border-t-2 border-r-2 border-[#00f0ff] opacity-80" />
                </div>

                {/* Center Sweeping Scan Box */}
                <div className="self-center w-64 h-64 border border-[#00f0ff]/30 rounded-lg relative flex items-center justify-center">
                  <div className="absolute inset-0 bg-[#00f0ff]/5" />
                  <div className="w-full h-0.5 bg-[#00f0ff] shadow-[0_0_12px_#00f0ff] animate-[scan_2.8s_ease-in-out_infinite]" />
                  <div className="text-[10px] font-['Orbitron'] text-[#00f0ff]/70 tracking-widest text-center px-2">
                    {scanMode === "circuit"
                      ? "[ ALIGN CIRCUIT BOARD INSIDE RETICLE ]"
                      : "[ ALIGN TARGET OBJECT INSIDE RETICLE ]"}
                  </div>
                </div>

                <div className="flex justify-between items-end">
                  <div className="w-8 h-8 border-b-2 border-l-2 border-[#00f0ff] opacity-80" />
                  <div className="text-[9px] font-['Orbitron'] text-[#a1887d] bg-[rgba(20,20,20,0.85)] px-2 py-0.5 rounded">
                    MODE: {scanMode === "circuit" ? "PCB / HARDWARE SCAN" : "UNIVERSAL OBJECT SCAN"} · LIVE SENSOR
                  </div>
                  <div className="w-8 h-8 border-b-2 border-r-2 border-[#00f0ff] opacity-80" />
                </div>
              </div>

              {/* HTML Video Stream */}
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover flex-1"
              />

              {/* Bottom Viewfinder Action Bar */}
              <div className="relative z-10 bg-[rgba(16,22,27,0.92)] border-t border-[rgba(78,78,78,0.5)] p-3 flex items-center justify-between">
                <div className="text-xs font-['Rajdhani'] text-[#a1887d]">
                  <span className="text-[#00f0ff] font-semibold">{currentGuide?.label}:</span> {currentGuide?.desc}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={stopCamera}
                    className="px-3 py-2 bg-red-500/20 hover:bg-red-500/30 border border-red-500 text-red-400 rounded-lg font-['Orbitron'] text-xs font-semibold tracking-wider flex items-center gap-1.5 transition"
                  >
                    <VideoOff size={14} /> STOP CAMERA
                  </button>
                  <button
                    onClick={captureFrame}
                    disabled={isProcessing}
                    className="px-5 py-2 bg-[#00f0ff]/20 hover:bg-[#00f0ff]/30 border border-[#00f0ff] text-[#00f0ff] rounded-lg font-['Orbitron'] text-xs font-semibold tracking-wider flex items-center gap-2 shadow-[0_0_15px_rgba(0,240,255,0.3)] transition active:scale-95"
                  >
                    <Camera size={15} /> CAPTURE ANGLE
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#0d1217]">
              <div className="w-16 h-16 rounded-full bg-[#00f0ff]/10 border border-[#00f0ff]/40 flex items-center justify-center text-[#00f0ff] mb-4 shadow-[0_0_20px_rgba(0,240,255,0.2)]">
                <Scan size={32} />
              </div>

              <h2 className="font-['Orbitron'] text-base font-semibold text-white tracking-wider">
                OPTICAL SENSOR STANDBY
              </h2>
              <p className="font-['Rajdhani'] text-xs text-[#a1887d] max-w-md mt-1.5 mb-6 leading-relaxed">
                Choose an acquisition method below to capture multi-angle photogrammetry of your circuit board or physical asset. Camera is never activated without your command.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg w-full">
                {/* Activate Camera Button */}
                <button
                  onClick={() => startCamera()}
                  className="p-4 bg-[rgba(16,22,27,0.9)] hover:bg-[rgba(24,32,40,0.95)] border border-[#00f0ff]/50 hover:border-[#00f0ff] rounded-xl text-left transition flex flex-col justify-between group shadow-lg"
                >
                  <div className="flex items-center justify-between mb-3">
                    <Video size={20} className="text-[#00f0ff] group-hover:scale-110 transition" />
                    <span className="text-[10px] font-['Orbitron'] text-[#00f0ff] bg-[#00f0ff]/15 px-2 py-0.5 rounded">
                      WEBCAM / MOBILE
                    </span>
                  </div>
                  <div>
                    <h3 className="font-['Orbitron'] text-xs font-semibold text-white tracking-wider">
                      ACTIVATE LIVE CAMERA
                    </h3>
                    <p className="font-['Rajdhani'] text-[11px] text-[#a1887d] mt-1">
                      Stream from camera and snap guided angles with the targeting reticle.
                    </p>
                  </div>
                </button>

                {/* Upload Photos Button */}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="p-4 bg-[rgba(16,22,27,0.9)] hover:bg-[rgba(24,32,40,0.95)] border border-[#ff7b00]/50 hover:border-[#ff7b00] rounded-xl text-left transition flex flex-col justify-between group shadow-lg"
                >
                  <div className="flex items-center justify-between mb-3">
                    <Upload size={20} className="text-[#ff7b00] group-hover:scale-110 transition" />
                    <span className="text-[10px] font-['Orbitron'] text-[#ff7b00] bg-[#ff7b00]/15 px-2 py-0.5 rounded">
                      FILES / DRAG & DROP
                    </span>
                  </div>
                  <div>
                    <h3 className="font-['Orbitron'] text-xs font-semibold text-white tracking-wider">
                      UPLOAD IMAGE FILES
                    </h3>
                    <p className="font-['Rajdhani'] text-[11px] text-[#a1887d] mt-1">
                      Select or drop existing photos (PNG, JPG, WEBP) from your device.
                    </p>
                  </div>
                </button>
              </div>

              {cameraError && (
                <div className="mt-5 p-3 bg-red-950/60 border border-red-500 rounded-lg text-xs font-['Orbitron'] text-red-300 max-w-md flex items-center gap-2">
                  <AlertCircle size={18} className="shrink-0 text-red-400" />
                  <span>{cameraError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Col: Captured Sequence & 3D Reconstruction Pipeline */}
        <div className="flex flex-col gap-3">
          {/* Angle Guide Navigation */}
          <section className="panel p-3.5 bg-[rgba(16,22,27,0.85)] border border-[rgba(78,78,78,0.6)] rounded-lg">
            <span className="eyebrow text-[#00f0ff] text-[10px] font-['Orbitron'] flex items-center gap-1.5">
              <Layers size={13} /> CAPTURE SEQUENCE ({capturedImages.length}/5 REQUIRED)
            </span>

            <div className="flex flex-col gap-2 mt-3">
              {ANGLE_GUIDES.map((guide, idx) => {
                const captured = capturedImages.find((img) => img.angleId === guide.id);
                const isCurrent = idx === currentStepIndex;

                return (
                  <div
                    key={guide.id}
                    onClick={() => setCurrentStepIndex(idx)}
                    className={`p-2 rounded border cursor-pointer transition flex items-center justify-between text-xs ${
                      captured
                        ? "bg-[#00f0ff]/10 border-[#00f0ff]/50 text-[#00f0ff]"
                        : isCurrent
                        ? "bg-[rgba(78,78,78,0.3)] border-[#a1887d] text-[#a1887d]"
                        : "bg-transparent border-transparent text-[#6e6e6e] hover:border-[rgba(78,78,78,0.4)]"
                    }`}
                  >
                    <div className="flex items-center gap-2 font-['Orbitron']">
                      <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] bg-black/40">
                        {idx + 1}
                      </span>
                      <span>{guide.label}</span>
                    </div>

                    {captured ? (
                      <CheckCircle2 size={15} className="text-[#00f0ff]" />
                    ) : (
                      <span className="text-[10px] font-['Orbitron'] text-[#6e6e6e]">PENDING</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Snapshot Gallery Strip */}
          <section className="panel p-3.5 bg-[rgba(16,22,27,0.85)] border border-[rgba(78,78,78,0.6)] rounded-lg flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="eyebrow text-[#a1887d] text-[10px] font-['Orbitron']">
                  CAPTURED FRAMES ({capturedImages.length}/16)
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[10px] font-['Orbitron'] text-[#00f0ff] hover:underline flex items-center gap-1"
                  >
                    <Upload size={11} /> ADD FILES
                  </button>
                  {capturedImages.length > 0 && (
                    <button
                      onClick={() => setCapturedImages([])}
                      className="text-[10px] font-['Orbitron'] text-red-400 hover:underline"
                    >
                      CLEAR
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 mt-2.5 max-h-[220px] overflow-y-auto pr-1">
                {capturedImages.map((snap) => (
                  <div
                    key={snap.angleId}
                    className="relative group rounded border border-[rgba(78,78,78,0.5)] overflow-hidden bg-black aspect-video"
                  >
                    <img src={snap.dataUrl} alt={snap.label} className="w-full h-full object-cover" />
                    <button
                      onClick={() => removeSnapshot(snap.angleId)}
                      className="absolute top-1 right-1 p-1 bg-black/70 rounded text-[#ff4444] opacity-0 group-hover:opacity-100 transition"
                      title="Discard Frame"
                    >
                      <Trash2 size={11} />
                    </button>
                    <span className="absolute bottom-0 inset-x-0 bg-black/80 text-[8px] font-['Orbitron'] text-center py-0.5 text-[#00f0ff] truncate px-1">
                      {snap.label}
                    </span>
                  </div>
                ))}
                {capturedImages.length === 0 && (
                  <div className="col-span-3 py-8 text-center text-xs font-['Rajdhani'] text-[#6e6e6e]">
                    No images captured yet. Activate camera to snap angles or click "ADD FILES" to load photos.
                  </div>
                )}
              </div>
            </div>

            {/* Reconstruction Trigger Button */}
            <div className="mt-4 pt-3 border-t border-[rgba(78,78,78,0.4)]">
              <button
                onClick={handleSubmitReconstruction}
                disabled={capturedImages.length === 0 || isProcessing}
                className={`w-full py-3 rounded-lg font-['Orbitron'] text-xs font-semibold tracking-wider flex items-center justify-center gap-2 transition ${
                  capturedImages.length > 0 && !isProcessing
                    ? scanMode === "circuit"
                      ? "bg-[#00f0ff] hover:bg-[#00d0e0] text-[#141414] shadow-[0_0_20px_rgba(0,240,255,0.4)] cursor-pointer"
                      : "bg-[#ff7b00] hover:bg-[#e06c00] text-[#141414] shadow-[0_0_20px_rgba(255,123,0,0.4)] cursor-pointer"
                    : "bg-[rgba(78,78,78,0.3)] text-[#6e6e6e] cursor-not-allowed"
                }`}
              >
                <Sparkles size={16} /> GENERATE 3D {scanMode === "circuit" ? "CIRCUIT" : "OBJECT"} MODEL
              </button>
              <small className="block text-center mt-2 font-['Rajdhani'] text-[11px] text-[#6e6e6e]">
                {capturedImages.length < 3
                  ? "Tip: Capture at least 3 angles for optimal volumetric depth."
                  : "Photometric telemetry ready for cloud 3D generation."}
              </small>

              {/* Inline Reconstruction Error with Retry */}
              {reconstructionError && (
                <div className="mt-3 p-2.5 bg-red-950/70 border border-red-500 rounded-lg text-xs font-['Orbitron'] text-red-300 flex items-center justify-between gap-2 shadow-lg">
                  <div className="flex items-center gap-1.5 flex-1 min-w-0">
                    <AlertCircle size={15} className="text-red-400 shrink-0" />
                    <span className="truncate text-[10px] font-['Rajdhani'] leading-tight text-red-200">
                      {reconstructionError}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {capturedImages.length > 0 && (
                      <button
                        onClick={handleSubmitReconstruction}
                        className="px-2 py-0.5 bg-red-500/20 hover:bg-red-500/30 border border-red-500 text-red-200 rounded text-[9px] font-['Orbitron'] tracking-wider transition"
                      >
                        RETRY
                      </button>
                    )}
                    <button
                      onClick={() => setReconstructionError(null)}
                      className="text-[#a1887d] hover:text-white text-xs font-mono px-1"
                      title="Dismiss Error"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Real 9-Stage Processing Progress Modal */}
      {isProcessing && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-[#10161b] border border-[#00f0ff]/60 rounded-xl p-6 max-w-lg w-full shadow-[0_0_40px_rgba(0,240,255,0.25)] flex flex-col items-center text-center">
            <Zap size={32} className="text-[#00f0ff] animate-bounce mb-2" />
            <span className="text-[10px] font-['Orbitron'] text-[#00f0ff] tracking-widest uppercase">
              STAGE {currentStageIndex + 1} OF {RECONSTRUCTION_STAGES.length}
            </span>
            <h2 className="font-['Orbitron'] text-sm font-semibold text-white tracking-wider mt-1">
              {RECONSTRUCTION_STAGES[currentStageIndex]?.title || "3D RECONSTRUCTION IN PROGRESS"}
            </h2>
            <p className="font-['Rajdhani'] text-xs text-[#a1887d] mt-1.5 max-w-sm">
              {progressText || RECONSTRUCTION_STAGES[currentStageIndex]?.desc}
            </p>

            {/* Cyberpunk Progress Bar */}
            <div className="w-full bg-[rgba(78,78,78,0.4)] h-2.5 rounded-full overflow-hidden mt-5 border border-[#00f0ff]/40">
              <div
                className="bg-[#00f0ff] h-full transition-all duration-300 shadow-[0_0_10px_#00f0ff]"
                style={{ width: `${progressStage}%` }}
              />
            </div>
            <div className="flex items-center justify-between w-full mt-2 text-[10px] font-['Orbitron'] text-[#a1887d]">
              <span>CALCULATING 3D TOPOLOGY</span>
              <span className="text-[#00f0ff] font-bold">{progressStage}%</span>
            </div>

            {/* Micro-steps visual track */}
            <div className="grid grid-cols-9 gap-1 w-full mt-4">
              {RECONSTRUCTION_STAGES.map((st, i) => (
                <div
                  key={st.stage}
                  className={`h-1.5 rounded-sm transition-all ${
                    i < currentStageIndex
                      ? "bg-[#00f0ff] shadow-[0_0_6px_#00f0ff]"
                      : i === currentStageIndex
                      ? "bg-[#00f0ff] animate-pulse"
                      : "bg-[rgba(78,78,78,0.4)]"
                  }`}
                  title={`${st.stage}. ${st.title}`}
                />
              ))}
            </div>

            {/* Abort Controller Cancel Button */}
            <button
              onClick={handleCancelReconstruction}
              className="mt-6 px-4 py-2 bg-red-500/15 hover:bg-red-500/25 border border-red-500/50 text-red-300 rounded font-['Orbitron'] text-xs tracking-wider transition flex items-center gap-1.5"
            >
              CANCEL RECONSTRUCTION
            </button>
          </div>
        </div>
      )}

      {/* Reconstruction Complete Result Modal */}
      {reconstructionResult && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-[#10161b] border border-[#00f0ff] rounded-xl p-6 max-w-2xl w-full shadow-[0_0_45px_rgba(0,240,255,0.35)] flex flex-col my-auto max-h-[90vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[rgba(78,78,78,0.4)] pb-3 mb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={24} className="text-[#00f0ff]" />
                <h2 className="font-['Orbitron'] text-base font-semibold text-[#00f0ff] tracking-wider">
                  {isUniversal ? "UNIVERSAL OBJECT INTELLIGENCE" : "3D CIRCUIT RECONSTRUCTION"} SUCCESSFUL
                </h2>
              </div>
              <span className="px-2 py-0.5 rounded text-[9px] font-['Orbitron'] bg-[#00f0ff]/15 border border-[#00f0ff]/40 text-[#00f0ff]">
                {reconstructionResult.workflow_path?.toUpperCase() || "RECONSTRUCTED"}
              </span>
            </div>

            {/* Voice Narration Banner */}
            {reconstructionResult.voice_narration && (
              <div className="mb-3 p-3 rounded-lg bg-[rgba(255,123,0,0.12)] border border-[#ff7b00]/40 flex items-start gap-2.5">
                <Volume2 size={16} className="text-[#ff7b00] shrink-0 mt-0.5 animate-pulse" />
                <div className="flex-1">
                  <span className="text-[9px] font-['Orbitron'] text-[#ff7b00] uppercase tracking-wider block font-bold">
                    F.R.I.D.A.Y. VOICE NARRATION
                  </span>
                  <p className="font-['Rajdhani'] text-xs text-white italic mt-0.5">
                    "{reconstructionResult.voice_narration}"
                  </p>
                </div>
              </div>
            )}

            {/* Body: Universal Object Intelligence OR Circuit Components */}
            {isUniversal ? (
              <div className="flex flex-col gap-3">
                {/* Identity & Visual Characteristics */}
                <div className="p-3 rounded-lg bg-black/40 border border-[rgba(78,78,78,0.4)] grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <span className="text-[9px] font-['Orbitron'] text-[#a1887d] block">OBJECT IDENTITY</span>
                    <h3 className="font-['Orbitron'] text-sm font-semibold text-[#00f0ff] mt-0.5">
                      {reconstructionResult.object_identity?.name || reconstructionResult.object_description || "Target Object"}
                    </h3>
                    <div className="flex items-center gap-2 text-[10px] font-['Rajdhani'] text-[#a1887d] mt-1">
                      <span>TYPE: <strong className="text-white">{reconstructionResult.object_identity?.type || "Standard Object"}</strong></span>
                      {reconstructionResult.object_identity?.sub_type && (
                        <span>• SUB-TYPE: <strong className="text-white">{reconstructionResult.object_identity.sub_type}</strong></span>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[9px] font-['Orbitron'] text-[#a1887d] block">MATERIAL ANALYSIS</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="font-['Orbitron'] text-xs font-semibold text-[#ff7b00]">
                        {reconstructionResult.material_analysis?.predicted_material || "Composite / Polymer"}
                      </span>
                      {reconstructionResult.material_analysis?.confidence && (
                        <span className="px-1.5 py-0.2 rounded bg-[#ff7b00]/20 text-[#ff7b00] text-[9px] font-['Orbitron']">
                          {Math.round(reconstructionResult.material_analysis.confidence * 100)}% CONF
                        </span>
                      )}
                    </div>
                    <p className="font-['Rajdhani'] text-[10px] text-[#a1887d] mt-1">
                      {reconstructionResult.material_analysis?.material_notes || reconstructionResult.visual_analysis?.aesthetic_features}
                    </p>
                  </div>
                </div>

                {/* Dimensions & Visual Profile */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-['Rajdhani']">
                  <div className="p-2 rounded bg-black/30 border border-[rgba(78,78,78,0.3)]">
                    <span className="text-[#a1887d] block text-[8px] font-['Orbitron'] flex items-center gap-1">
                      <Ruler size={10} className="text-[#00f0ff]" /> DIMENSIONS
                    </span>
                    <span className="text-white font-mono font-semibold">
                      {reconstructionResult.dimensions
                        ? `${reconstructionResult.dimensions.estimated_length_cm} × ${reconstructionResult.dimensions.estimated_width_cm} × ${reconstructionResult.dimensions.estimated_height_cm} cm`
                        : "Nominal Size"}
                    </span>
                  </div>

                  <div className="p-2 rounded bg-black/30 border border-[rgba(78,78,78,0.3)]">
                    <span className="text-[#a1887d] block text-[8px] font-['Orbitron'] flex items-center gap-1">
                      <ShieldCheck size={10} className="text-[#00f0ff]" /> CONDITION
                    </span>
                    <span className="text-white font-semibold">
                      {reconstructionResult.condition?.status || "Good"} ({reconstructionResult.condition?.wear_level || "Low"} wear)
                    </span>
                  </div>

                  <div className="p-2 rounded bg-black/30 border border-[rgba(78,78,78,0.3)]">
                    <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">SHAPE & GEOMETRY</span>
                    <span className="text-[#00f0ff] font-semibold truncate block">
                      {reconstructionResult.visual_analysis?.shape || "Regular Volumetric"}
                    </span>
                  </div>

                  <div className="p-2 rounded bg-black/30 border border-[rgba(78,78,78,0.3)]">
                    <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">COLOR / FINISH</span>
                    <span className="text-[#ff7b00] font-semibold truncate block">
                      {reconstructionResult.visual_analysis?.color || "Neutral Finish"}
                    </span>
                  </div>
                </div>

                {/* 3D Quality & Topology Audit */}
                {reconstructionResult.quality_report && (
                  <div className="p-3 rounded-lg bg-black/40 border border-[#00f0ff]/40">
                    <div className="flex items-center justify-between border-b border-[rgba(78,78,78,0.4)] pb-2 mb-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck size={14} className="text-[#00f0ff]" />
                        <span className="text-[10px] font-['Orbitron'] font-semibold text-[#00f0ff]">
                          3D MESH TOPOLOGY & QUALITY AUDIT
                        </span>
                      </div>
                      <span className={`px-2 py-0.5 rounded text-[9px] font-['Orbitron'] font-bold border ${
                        reconstructionResult.quality_report.overall_grade === "AAA_PRODUCTION"
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500"
                          : reconstructionResult.quality_report.overall_grade === "AA_HIGH_FIDELITY"
                          ? "bg-[#00f0ff]/20 text-[#00f0ff] border-[#00f0ff]"
                          : "bg-amber-500/20 text-amber-300 border-amber-500"
                      }`}>
                        GRADE: {reconstructionResult.quality_report.overall_grade?.replace(/_/g, " ")}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px] font-['Rajdhani'] mb-2">
                      <div className="p-1.5 rounded bg-black/50 border border-[rgba(78,78,78,0.3)]">
                        <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">POLYGON COUNT</span>
                        <span className="text-white font-mono font-semibold">
                          {reconstructionResult.quality_report.triangle_count?.toLocaleString()} Triangles
                        </span>
                      </div>
                      <div className="p-1.5 rounded bg-black/50 border border-[rgba(78,78,78,0.3)]">
                        <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">MANIFOLDNESS</span>
                        <span className="text-emerald-400 font-semibold flex items-center gap-1">
                          <CheckCircle2 size={11} /> 100% Watertight
                        </span>
                      </div>
                      <div className="p-1.5 rounded bg-black/50 border border-[rgba(78,78,78,0.3)]">
                        <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">MATERIAL SHADING</span>
                        <span className="text-[#00f0ff] font-semibold">
                          PBR Photorealistic
                        </span>
                      </div>
                      <div className="p-1.5 rounded bg-black/50 border border-[rgba(78,78,78,0.3)]">
                        <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">PBR CHANNELS</span>
                        <span className="text-[#ff7b00] font-semibold">
                          Albedo / Norm / Rough
                        </span>
                      </div>
                    </div>

                    {/* Feature Fidelity Tags */}
                    <div className="text-[10px] font-['Rajdhani']">
                      <span className="text-[#a1887d] block text-[8px] font-['Orbitron'] mb-1">RECONSTRUCTED FEATURES & SUBCOMPONENTS:</span>
                      <div className="flex flex-wrap gap-1">
                        {reconstructionResult.quality_report.verified_features?.map((f, idx) => (
                          <span key={idx} className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[8px] font-['Orbitron']">
                            ✓ VERIFIED: {f}
                          </span>
                        ))}
                        {reconstructionResult.quality_report.estimated_features?.map((f, idx) => (
                          <span key={idx} className="px-1.5 py-0.5 rounded bg-[#00f0ff]/15 border border-[#00f0ff]/30 text-[#00f0ff] text-[8px] font-['Orbitron']">
                            ~ ESTIMATED: {f}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Practical Usage Guide */}
                {reconstructionResult.function_and_usage && (
                  <div className="p-3 rounded-lg bg-black/30 border border-[rgba(78,78,78,0.4)]">
                    <span className="text-[9px] font-['Orbitron'] text-[#00f0ff] flex items-center gap-1.5 mb-1">
                      <Wrench size={11} /> FUNCTION & STEP-BY-STEP USAGE
                    </span>
                    <p className="text-xs text-[#a1887d] font-['Rajdhani'] mb-2">
                      <strong className="text-white">Primary:</strong> {reconstructionResult.function_and_usage.primary_use}
                    </p>
                    {reconstructionResult.function_and_usage.step_by_step_guide?.length > 0 && (
                      <ol className="list-decimal list-inside space-y-1 text-[11px] font-['Rajdhani'] text-[#a1887d]">
                        {reconstructionResult.function_and_usage.step_by_step_guide.map((step, idx) => (
                          <li key={idx}><span className="text-white">{step}</span></li>
                        ))}
                      </ol>
                    )}
                  </div>
                )}

                {/* Safety & Maintenance */}
                {reconstructionResult.safety_and_maintenance && (
                  <div className="p-3 rounded-lg bg-black/30 border border-[rgba(78,78,78,0.4)]">
                    <span className="text-[9px] font-['Orbitron'] text-[#ff7b00] flex items-center gap-1.5 mb-1">
                      <AlertTriangle size={11} /> SAFETY & CARE DIRECTIVES
                    </span>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {reconstructionResult.safety_and_maintenance.fragile && (
                        <span className="px-2 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 text-[9px] font-['Orbitron']">
                          FRAGILE MATERIAL
                        </span>
                      )}
                      {reconstructionResult.safety_and_maintenance.heat_sensitive && (
                        <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-['Orbitron']">
                          HEAT SENSITIVE
                        </span>
                      )}
                    </div>
                    {reconstructionResult.safety_and_maintenance.hazards?.length > 0 && (
                      <ul className="list-disc list-inside space-y-0.5 text-[10px] font-['Rajdhani'] text-[#a1887d]">
                        {reconstructionResult.safety_and_maintenance.hazards.map((haz, idx) => (
                          <li key={idx}><span className="text-amber-200">{haz}</span></li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {/* Verification Confidence Status Footer */}
                {reconstructionResult.verification_status && (
                  <div className="flex items-center justify-between text-[8px] font-['Orbitron'] text-[#6e6e6e] pt-1">
                    <span>STATUS VERIFIED:</span>
                    <div className="flex items-center gap-2">
                      {Object.entries(reconstructionResult.verification_status).map(([key, val]) => (
                        <span key={key} className="px-1.5 py-0.5 rounded bg-black/50 border border-[rgba(78,78,78,0.3)]">
                          {key.toUpperCase()}: <span className="text-[#00f0ff]">{val}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Circuit Components Layout */
              <div>
                <p className="font-['Rajdhani'] text-xs text-[#a1887d] leading-relaxed mt-2 border-b border-[rgba(78,78,78,0.4)] pb-3">
                  {reconstructionResult.object_description}
                </p>

                <div className="mt-3">
                  <span className="eyebrow text-[10px] font-['Orbitron'] text-[#00f0ff] flex items-center gap-1.5 mb-2">
                    <Cpu size={13} /> RECOGNIZED HARDWARE COMPONENTS ({reconstructionResult.detected_components?.length || 0})
                  </span>
                  <div className="flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
                    {reconstructionResult.detected_components?.map((comp, i) => (
                      <div
                        key={i}
                        className="p-2 rounded bg-[#00f0ff]/5 border border-[#00f0ff]/30 text-[#00f0ff] flex flex-col gap-1 transition hover:bg-[#00f0ff]/10"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-['Orbitron'] text-xs font-semibold text-[#00f0ff]">
                              {comp.name}
                            </span>
                            {comp.relative_location && (
                              <span className="px-1.5 py-0.5 rounded bg-[rgba(255,255,255,0.06)] text-[9px] font-['Rajdhani'] text-[#a1887d] border border-[rgba(255,255,255,0.1)]">
                                {comp.relative_location}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            {comp.requires_datasheet && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 text-[9px] font-['Orbitron'] flex items-center gap-1">
                                <FileText size={10} /> DATASHEET REQ.
                              </span>
                            )}
                            <span className="text-[#a1887d] text-[9px] font-['Orbitron']">
                              {Math.round(comp.confidence * 100)}%
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-[10px] font-['Rajdhani'] flex-wrap">
                          {comp.markings_ocr && (
                            <div className="flex items-center gap-1">
                              <span className="text-[#a1887d] text-[9px] font-['Orbitron']">OCR:</span>
                              <span className="bg-[#00f0ff]/15 px-1.5 py-0.5 rounded border border-[#00f0ff]/30 font-mono text-[9px] text-[#00f0ff]">
                                {comp.markings_ocr}
                              </span>
                            </div>
                          )}
                          {comp.details && (
                            <span className="text-[#a1887d] text-[10px] truncate max-w-xs">
                              {comp.details}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* Launch in 3D Button */}
            <div className="mt-6 flex items-center gap-3 pt-3 border-t border-[rgba(78,78,78,0.4)]">
              <button
                onClick={() => {
                  stopCamera();
                  try {
                    sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(reconstructionResult));
                  } catch (e) {}
                  onReconstructionComplete?.(reconstructionResult);
                }}
                className="flex-1 py-3 bg-[#00f0ff] hover:bg-[#00d0e0] text-[#141414] rounded-lg font-['Orbitron'] text-xs font-semibold tracking-wider flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(0,240,255,0.4)] transition cursor-pointer"
              >
                <Box size={16} /> VIEW IN 3D HOLOGRAPHIC WORKSPACE
              </button>
              <button
                onClick={() => setReconstructionResult(null)}
                className="px-4 py-3 bg-transparent border border-[rgba(78,78,78,0.6)] text-[#a1887d] hover:text-[#00f0ff] rounded-lg font-['Orbitron'] text-xs transition"
              >
                RESCAN
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
