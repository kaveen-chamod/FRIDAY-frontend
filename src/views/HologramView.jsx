import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  ArrowLeft,
  Box,
  Camera,
  CircuitBoard,
  Sparkles,
  RotateCcw,
  RefreshCw,
  Layers,
  Info
} from "lucide-react";
import HolographicWorkspace from "../components/HolographicWorkspace.jsx";
import ObjectScanner from "../components/ObjectScanner.jsx";
import CircuitVisualizer from "../components/CircuitVisualizer.jsx";

export default function HologramView({
  auth,
  onNavigate,
  scannedData = null,
  onScannedDataChange = null,
  externalTransform = null,
}) {
  const [activeData, setActiveData] = useState(() => {
    if (scannedData) return scannedData;
    try {
      const saved = sessionStorage.getItem("friday_scanned_3d_data");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const [showScanner, setShowScanner] = useState(false);
  const [viewMode, setViewMode] = useState("3D"); // "3D" | "2D"
  const [activeComponent, setActiveComponent] = useState(null);

  // Sync prop changes when new scan data arrives from App or VisionView
  useEffect(() => {
    if (scannedData) {
      setActiveData(scannedData);
      try {
        sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(scannedData));
      } catch (e) {}
    }
  }, [scannedData]);

  const modelUrl = useMemo(() => {
    return activeData?.model_url || activeData?.modelUrl || null;
  }, [activeData]);

  const objectName = useMemo(() => {
    return (
      activeData?.object_name ||
      activeData?.object_identity?.name ||
      activeData?.category ||
      (modelUrl ? "3D Reconstructed Object" : "Procedural Digital Twin")
    );
  }, [activeData, modelUrl]);

  const handleScanComplete = useCallback((result) => {
    setActiveData(result);
    try {
      sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(result));
    } catch (e) {}
    onScannedDataChange?.(result);
    setShowScanner(false);
    setViewMode("3D");
  }, [onScannedDataChange]);

  const handleResetToProcedural = useCallback(() => {
    setActiveData(null);
    try {
      sessionStorage.removeItem("friday_scanned_3d_data");
    } catch (e) {}
    onScannedDataChange?.(null);
  }, [onScannedDataChange]);

  if (showScanner) {
    return (
      <div className="w-full h-full flex flex-col max-w-7xl mx-auto">
        <ObjectScanner
          auth={auth}
          onClose={() => setShowScanner(false)}
          onReconstructionComplete={handleScanComplete}
        />
      </div>
    );
  }

  // If 2D schematic is selected and it is a circuit board
  if (viewMode === "2D" && activeData?.is_circuit) {
    return (
      <div className="w-full h-full flex flex-col max-w-7xl mx-auto">
        <CircuitVisualizer
          auth={auth}
          onClose={() => setViewMode("3D")}
          onConfirm={() => onNavigate?.("dashboard")}
          externalTransform={externalTransform}
          initialScannedData={activeData}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col max-w-7xl mx-auto gap-3">
      {/* Top Navigation & Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-[rgba(16,22,27,0.85)] border border-[rgba(78,78,78,0.5)] rounded-lg backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate?.("dashboard")}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[rgba(20,20,20,0.8)] border border-[rgba(78,78,78,0.6)] text-[#a1887d] hover:text-[#00f0ff] hover:border-[#00f0ff]/50 font-['Orbitron'] text-xs font-semibold tracking-wider transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>RETURN TO HUD</span>
          </button>

          <div>
            <span className="text-[9px] font-['Orbitron'] text-[#a1887d] tracking-widest uppercase block">
              HOLOGRAPHIC LAB · REV 04
            </span>
            <h1 className="font-['Orbitron'] text-sm sm:text-base font-semibold text-[#00f0ff] tracking-wider truncate max-w-md">
              {String(objectName).toUpperCase()}
            </h1>
          </div>
        </div>

        {/* Action Controls & Mode Switcher */}
        <div className="flex items-center gap-2">
          {activeData?.is_circuit && (
            <div className="bg-[rgba(20,20,20,0.85)] border border-[rgba(78,78,78,0.6)] p-0.5 rounded flex items-center">
              <button
                onClick={() => setViewMode("3D")}
                className={`px-2.5 py-1 text-[9px] font-['Orbitron'] tracking-wider rounded transition flex items-center gap-1.5 ${
                  viewMode === "3D"
                    ? "bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/50 font-semibold shadow-[0_0_8px_rgba(0,240,255,0.2)]"
                    : "text-[#a1887d] hover:text-[#00f0ff]"
                }`}
              >
                <Box size={12} />
                <span>3D TWIN</span>
              </button>
              <button
                onClick={() => setViewMode("2D")}
                className={`px-2.5 py-1 text-[9px] font-['Orbitron'] tracking-wider rounded transition flex items-center gap-1.5 ${
                  viewMode === "2D"
                    ? "bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/50 font-semibold shadow-[0_0_8px_rgba(0,240,255,0.2)]"
                    : "text-[#a1887d] hover:text-[#00f0ff]"
                }`}
              >
                <CircuitBoard size={12} />
                <span>2D SCHEMATIC</span>
              </button>
            </div>
          )}

          {activeData && (
            <button
              onClick={handleResetToProcedural}
              className="px-2.5 py-1 text-[9px] font-['Orbitron'] tracking-wider rounded transition flex items-center gap-1 bg-black/40 border border-[rgba(78,78,78,0.5)] text-[#a1887d] hover:text-[#ff7b00] hover:border-[#ff7b00]/50"
              title="Reset to default procedural twin"
            >
              <RotateCcw size={11} />
              <span className="hidden sm:inline">RESET PROCEDURAL</span>
            </button>
          )}

          <button
            onClick={() => setShowScanner(true)}
            className="px-3 py-1.5 rounded transition flex items-center gap-1.5 bg-[#00f0ff]/15 border border-[#00f0ff]/60 text-[#00f0ff] hover:bg-[#00f0ff]/25 font-['Orbitron'] text-xs font-semibold tracking-wider shadow-[0_0_12px_rgba(0,240,255,0.25)] cursor-pointer"
            title="Scan new real-world physical object using camera or upload"
          >
            <Camera size={13} />
            <span>3D SCANNER</span>
          </button>
        </div>
      </div>

      {/* Main 3D Holographic Workspace */}
      <div className="w-full flex-1 min-h-[560px] relative rounded-lg overflow-hidden border border-[rgba(78,78,78,0.5)] shadow-2xl">
        <HolographicWorkspace
          modelUrl={modelUrl}
          reconstructionData={activeData}
          externalTransform={externalTransform}
          onComponentSelect={setActiveComponent}
        />
      </div>
    </div>
  );
}
