import { useState, useEffect } from "react";
import {
  ArrowLeft,
  Check,
  CircuitBoard,
  Cpu,
  Zap,
  Box,
  Layers,
  Sparkles,
  Info,
  Camera
} from "lucide-react";
import HolographicWorkspace from "./HolographicWorkspace.jsx";
import ObjectScanner from "./ObjectScanner.jsx";

const connections = [
  { from: "GPIO 18", to: "LED ANODE", color: "wire-orange", path: "M150 72 C245 72 225 120 316 120", desc: "Status output signal via 220Ω in-line resistor" },
  { from: "GND", to: "GND RAIL", color: "wire-chestnut", path: "M150 170 C245 170 225 120 316 120", desc: "Common ground reference return line" },
  { from: "GPIO 21", to: "SDA", color: "wire-muted", path: "M150 267 C245 267 220 222 316 222", desc: "I2C Serial Data Bus communication channel" },
  { from: "GPIO 22", to: "SCL", color: "wire-orange", path: "M150 328 C245 328 220 222 316 222", desc: "I2C Serial Clock synchronization signal" },
];

export default function CircuitVisualizer({
  auth,
  onClose,
  onConfirm,
  externalTransform = null,
  isOverheating = false,
  initialScannedData = null,
}) {
  const [viewMode, setViewMode] = useState("3D"); // "3D" | "2D"
  const [activeComponent, setActiveComponent] = useState(null);
  const [showScanner, setShowScanner] = useState(false);
  const [scannedModelUrl, setScannedModelUrl] = useState(
    initialScannedData?.model_url || initialScannedData?.modelUrl || null
  );
  const [scannedData, setScannedData] = useState(initialScannedData || null);

  // Synchronize when a new 3D model is scanned from VisionView
  useEffect(() => {
    if (initialScannedData) {
      const url = initialScannedData.model_url || initialScannedData.modelUrl || null;
      setScannedModelUrl(url);
      setScannedData(initialScannedData);
      setViewMode("3D");
    }
  }, [initialScannedData]);

  if (showScanner) {
    return (
      <ObjectScanner
        auth={auth}
        onClose={() => setShowScanner(false)}
        onReconstructionComplete={(result) => {
          const url = result?.model_url || result?.modelUrl || null;
          setScannedModelUrl(url);
          setScannedData(result);
          setViewMode("3D");
          setShowScanner(false);
        }}
      />
    );
  }

  return (
    <main className="visualizer-screen">
      {/* Top Navigation & Status Bar */}
      <div className="visualizer-top">
        <button className="back-button" onClick={onClose}>
          <ArrowLeft size={16} /> RETURN TO HUD
        </button>

        <div className="visualizer-title">
          <span className="eyebrow">HOLOGRAPHIC LAB · REV 03</span>
          <h1>CIRCUIT & DIGITAL TWIN WORKSPACE</h1>
        </div>

        {/* View Mode & Scanner Switcher */}
        <div className="flex items-center gap-2 justify-self-end">
          <button
            onClick={() => setShowScanner(true)}
            className="px-2.5 py-1 text-[9px] font-['Orbitron'] tracking-wider rounded transition flex items-center gap-1.5 bg-[#ff6600]/15 border border-[#ff6600]/60 text-[#ff6600] hover:bg-[#ff6600]/25"
            title="Scan Real-World Object using Camera"
          >
            <Camera size={12} />
            <span>3D SCANNER</span>
          </button>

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
              <span>3D HOLOGRAPHIC</span>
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
          <span className="visualizer-status">
            <i /> {viewMode === "3D" ? "3D TWIN ONLINE" : "LIVE SCHEMATIC"}
          </span>
        </div>
      </div>

      <div className="circuit-layout">
        {/* Main Center Canvas: 3D Hologram or 2D Schematic */}
        <section className="panel circuit-canvas p-0 relative overflow-hidden flex flex-col">
          {viewMode === "3D" ? (
            <div className="w-full h-full min-h-[520px] flex-1 relative">
              <HolographicWorkspace
                modelUrl={scannedModelUrl}
                onComponentSelect={setActiveComponent}
                externalTransform={externalTransform}
                isOverheating={isOverheating}
                reconstructionData={scannedData}
              />
            </div>
          ) : (
            <div className="p-4 flex flex-col h-full">
              <div className="circuit-canvas-top mb-3">
                <span><CircuitBoard size={16} /> 2D WIRING TOPOLOGY / REV 02</span>
                <span>ESP32 · 3V3 LOGIC COMPLIANT</span>
              </div>
              <svg viewBox="0 0 640 390" role="img" aria-label="Animated circuit schematic" className="w-full flex-1">
                <defs>
                  <pattern id="circuitGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                    <path d="M20 0H0V20" fill="none" stroke="#4e4e4e" strokeWidth=".55" />
                  </pattern>
                </defs>
                <rect width="640" height="390" fill="url(#circuitGrid)" opacity=".8" />
                <rect x="28" y="46" width="122" height="316" rx="8" className="board-block" />
                <text x="89" y="198" className="board-title" textAnchor="middle">ESP32</text>
                <text x="89" y="217" className="board-subtitle" textAnchor="middle">DEV KIT V1</text>
                {["GPIO 18", "GND", "GPIO 21", "GPIO 22"].map((pin, index) => {
                  const y = [72, 170, 267, 328][index];
                  return (
                    <g key={pin}>
                      <rect x="28" y={y - 10} width="12" height="20" className="pin-pad" />
                      <text x="51" y={y + 4} className="pin-label">{pin}</text>
                    </g>
                  );
                })}
                <rect x="316" y="75" width="108" height="88" rx="7" className="component-block" />
                <text x="370" y="111" textAnchor="middle" className="component-title">STATUS LED</text>
                <text x="370" y="132" textAnchor="middle" className="component-sub">220Ω INLINE</text>
                <rect x="316" y="184" width="108" height="76" rx="7" className="component-block" />
                <text x="370" y="218" textAnchor="middle" className="component-title">I²C BUS</text>
                <text x="370" y="239" textAnchor="middle" className="component-sub">SENSOR ARRAY</text>
                {connections.map((connection) => (
                  <g key={connection.from}>
                    <path d={connection.path} className={`circuit-wire ${connection.color}`} />
                    <circle r="4" className={`wire-pulse ${connection.color}`}>
                      <animateMotion dur="2.8s" repeatCount="indefinite" path={connection.path} />
                    </circle>
                  </g>
                ))}
                <circle cx="478" cy="119" r="13" className="terminal-dot" />
                <circle cx="478" cy="222" r="13" className="terminal-dot" />
                <text x="502" y="115" className="pin-label">OUTPUT</text>
                <text x="502" y="133" className="component-sub">INDICATOR</text>
                <text x="502" y="218" className="pin-label">INPUT</text>
                <text x="502" y="236" className="component-sub">TELEMETRY</text>
                <path d="M424 119H465M424 222H465" className="circuit-wire wire-muted" />
              </svg>
              <div className="circuit-legend mt-2">
                <span><i className="legend-orange" />GPIO OUTPUT</span>
                <span><i className="legend-chestnut" />GROUND / RETURN</span>
                <span><i className="legend-muted" />I²C BUS</span>
              </div>
            </div>
          )}
        </section>

        {/* Right Side Control & Assembly Panel */}
        <aside className="circuit-side flex flex-col gap-3">
          {/* Scanned Object Information (if available) */}
          {scannedData && (
            <section className="panel p-3 border-[#00f0ff]/50 bg-[rgba(16,22,27,0.9)]">
              <span className="eyebrow text-[#00f0ff] flex items-center gap-1.5">
                <Sparkles size={13} /> 3D SCANNED TELEMETRY
              </span>
              <p className="font-['Rajdhani'] text-xs text-[#00f0ff] mt-1 font-semibold">
                {scannedData.object_description}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {scannedData.detected_components?.slice(0, 4).map((c, i) => (
                  <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-[#00f0ff]/15 border border-[#00f0ff]/30 text-[#00f0ff]">
                    {c.name}
                  </span>
                ))}
              </div>
              <button
                onClick={() => setScannedModelUrl(null)}
                className="mt-2 text-[9px] text-[#ff6600] underline font-['Orbitron']"
              >
                Reset to Procedural Digital Twin
              </button>
            </section>
          )}

          {/* Active 3D Component Inspection Card */}
          {activeComponent && !scannedData && (
            <section className="panel p-3 border-[#00f0ff]/40 bg-[rgba(16,22,27,0.85)]">
              <span className="eyebrow text-[#00f0ff] flex items-center gap-1.5">
                <Info size={13} /> 3D INSPECTION FOCUS
              </span>
              <h3 className="font-['Orbitron'] text-sm font-semibold text-[#00f0ff] mt-1">
                {activeComponent.label || activeComponent.name}
              </h3>
              <p className="font-['Rajdhani'] text-xs text-[#a1887d] mt-1">
                {activeComponent.sub || "Component calibrated for physical simulation."}
              </p>
            </section>
          )}

          {/* Connection Guide */}
          <section className="panel circuit-instructions">
            <span className="eyebrow">ASSEMBLY SEQUENCE</span>
            <h2>CONNECTION GUIDE</h2>
            {connections.map((item, index) => (
              <div className="connection-item" key={item.from}>
                <span className="connection-index">{String(index + 1).padStart(2, "0")}</span>
                <span>
                  <b>{item.from}</b>
                  <small>CONNECT TO {item.to}</small>
                </span>
                <span className={`connection-line ${item.color}`} />
              </div>
            ))}
            <div className="voltage-warning">
              <Zap size={15} />
              <span>
                POWER DOWN BEFORE WIRING
                <small>Verify polarity and prevent shorts before applying 3V3 rail power.</small>
              </span>
            </div>
          </section>

          {/* Verification Checkpoint */}
          <section className="panel circuit-confirm">
            <span className="confirm-kicker">
              <Cpu size={15} /> CHECKPOINT
            </span>
            <p>Connections complete and ready for physical verification?</p>
            <button className="primary-button confirm-install flex items-center justify-center gap-2" onClick={onConfirm}>
              <Check size={16} /> ඔව්, සම්බන්ධ කළා! (VERIFIED)
            </button>
            <small>Confirmation returns telemetry verification to the HUD.</small>
          </section>
        </aside>
      </div>
    </main>
  );
}
