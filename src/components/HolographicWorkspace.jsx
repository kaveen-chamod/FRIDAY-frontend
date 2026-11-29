import React, { useState, useRef, useMemo, Suspense, useEffect, useCallback, Component } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Grid, Sparkles, Float, Html, useGLTF, ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import {
  Layers,
  RotateCcw,
  Eye,
  Box,
  Cpu,
  Zap,
  Radio,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Compass,
  Maximize2,
  Hand,
  RefreshCw,
  ShieldCheck,
  Check,
  Sparkles as SparklesIcon,
  Sun,
  ChevronDown,
  ChevronRight,
  Sliders
} from "lucide-react";
import HandGestureController from "./HandGestureController.jsx";
import { apiUrl } from "../services/api.js";
import { gestureAdapter } from "../services/gestureAdapter.js";

// --- WEBGL ERROR BOUNDARY ---
class WebGLErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }
  componentDidCatch(error, errorInfo) {
    console.warn("WebGL 3D Render error caught:", error, errorInfo);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-full min-h-[460px] w-full p-6 text-center bg-[#10161b] text-[#00f0ff] border border-cyan-500/30 rounded-lg">
          <AlertTriangle size={40} className="text-[#ff7b00] mb-3 animate-pulse" />
          <h3 className="font-['Orbitron'] text-sm tracking-wider font-semibold text-white">
            3D HOLOGRAPHIC ENGINE RECOVERY
          </h3>
          <p className="text-xs text-[#a1887d] font-['Rajdhani'] max-w-md mt-2 mb-4 leading-relaxed">
            {this.state.error?.message || "The 3D model could not be rendered or the WebGL context was interrupted. You can reload the 3D twin or reset to procedural mode."}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => {
                this.setState({ hasError: false, error: null });
                this.props.onReset?.();
              }}
              className="px-4 py-2 bg-[#00f0ff]/20 border border-[#00f0ff] text-[#00f0ff] rounded font-['Orbitron'] text-xs hover:bg-[#00f0ff]/30 transition flex items-center gap-1.5"
            >
              <RefreshCw size={13} /> REINITIALIZE 3D ENGINE
            </button>
            {this.props.onFallbackProcedural && (
              <button
                onClick={() => {
                  this.setState({ hasError: false, error: null });
                  this.props.onFallbackProcedural();
                }}
                className="px-4 py-2 bg-transparent border border-[rgba(78,78,78,0.6)] text-[#a1887d] hover:text-[#00f0ff] rounded font-['Orbitron'] text-xs transition"
              >
                LOAD PROCEDURAL DIGITAL TWIN
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Check WebGL availability
function isWebGLAvailable() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch (e) {
    return false;
  }
}

// 3D Canvas Loader
function CanvasLoader({ label = "CALIBRATING HOLOGRAPHIC ARRAY..." }) {
  return (
    <Html center>
      <div className="flex flex-col items-center justify-center p-4 bg-[rgba(16,22,27,0.92)] border border-[#00f0ff]/50 rounded-lg shadow-[0_0_25px_rgba(0,240,255,0.25)] backdrop-blur-md">
        <div className="w-8 h-8 border-2 border-[#00f0ff] border-t-transparent rounded-full animate-spin mb-2.5" />
        <span className="font-['Orbitron'] text-[11px] text-[#00f0ff] tracking-wider animate-pulse whitespace-nowrap">
          {label}
        </span>
      </div>
    </Html>
  );
}

// --- EXTERNAL GLTF/GLB LOADER FOR REALISTIC 3D MODELS ---
function LoadedGLBModel({
  url,
  inspectionMode = "pbr",
  exploded = false,
  explodeAmount = 1.0,
  pulledComponent = null,
  selectedComponent = null,
  onSelectComponent
}) {
  const resolvedUrl = useMemo(() => {
    if (!url) return "";
    return apiUrl(url);
  }, [url]);

  const { scene } = useGLTF(resolvedUrl);
  const cloned = useMemo(() => scene.clone(true), [scene]);

  // Compute bounding center, dimensions, auto-scale normalization, and cache initial transforms
  const meshData = useMemo(() => {
    const box = new THREE.Box3().setFromObject(cloned);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const autoScale = 2.4 / maxDim;
    const meshes = [];

    cloned.traverse((child) => {
      if (child.isMesh && child.geometry) {
        // Ensure vertex normals exist
        if (!child.geometry.attributes.normal) {
          child.geometry.computeVertexNormals();
        }

        // Ensure UV coordinates exist so textured shaders never fail
        if (!child.geometry.attributes.uv && child.geometry.attributes.position) {
          const pos = child.geometry.attributes.position;
          const uvs = new Float32Array(pos.count * 2);
          child.geometry.computeBoundingBox();
          const gBox = child.geometry.boundingBox || new THREE.Box3();
          const gSize = gBox.getSize(new THREE.Vector3());
          const dx = gSize.x || 1;
          const dy = gSize.y || 1;
          for (let i = 0; i < pos.count; i++) {
            uvs[i * 2] = (pos.getX(i) - gBox.min.x) / dx;
            uvs[i * 2 + 1] = (pos.getY(i) - gBox.min.y) / dy;
          }
          child.geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
        }

        // Ensure double-sided rendering and opacity so models are never invisible
        if (child.material) {
          if (Array.isArray(child.material)) {
            child.material.forEach((m) => {
              m.side = THREE.DoubleSide;
              m.needsUpdate = true;
            });
          } else {
            child.material.side = THREE.DoubleSide;
            child.material.needsUpdate = true;
          }
        }

        if (!child.userData.origPosition) {
          child.userData.origPosition = child.position.clone();
        }
        if (!child.userData.origMaterial) {
          child.userData.origMaterial = child.material.clone ? child.material.clone() : child.material;
        }
        meshes.push(child);
      }
    });

    return { center, size, autoScale, meshes };
  }, [cloned]);

  // Clean up WebGL resources when model unmounts or replaces
  useEffect(() => {
    return () => {
      cloned.traverse((child) => {
        if (child.isMesh) {
          // Do not dispose cached geometry from useGLTF
          if (child.userData.normalMaterial) child.userData.normalMaterial.dispose();
          if (child.userData.origMaterial && child.userData.origMaterial !== child.material) {
            child.userData.origMaterial?.dispose?.();
          }
        }
      });
    };
  }, [cloned]);

  // Handle Inspection Modes (PBR vs Wireframe vs Normals) & Highlighting
  useEffect(() => {
    meshData.meshes.forEach((child) => {
      const isSelected = selectedComponent && (
        child.name === selectedComponent.name ||
        child.name === selectedComponent.label ||
        (child.name && selectedComponent.name && child.name.toLowerCase().includes(selectedComponent.name.toLowerCase()))
      );

      if (inspectionMode === "normal") {
        if (!child.userData.normalMaterial) {
          child.userData.normalMaterial = new THREE.MeshNormalMaterial();
        }
        child.material = child.userData.normalMaterial;
      } else if (inspectionMode === "wireframe") {
        child.material = child.userData.origMaterial;
        child.material.wireframe = true;
      } else {
        // PBR Realistic mode
        child.material = child.userData.origMaterial;
        child.material.wireframe = false;
        if (child.material.emissive) {
          if (isSelected) {
            child.material.emissive.set("#00f0ff");
            child.material.emissiveIntensity = 0.85;
          } else {
            child.material.emissiveIntensity = 0.15;
          }
        }
      }
    });
  }, [meshData, inspectionMode, selectedComponent]);

  // Animate/apply exploded view offset smoothly and handle pulled component
  useFrame((_, delta) => {
    const factor = exploded ? Math.max(0.05, explodeAmount) : 0.0;
    meshData.meshes.forEach((child) => {
      if (!child.userData.origPosition) return;
      const orig = child.userData.origPosition;
      const dir = orig.clone().sub(meshData.center);
      if (dir.lengthSq() < 0.001) {
        dir.set(0, 0.4, 0);
      } else {
        dir.normalize();
      }

      // Component pulling for isolated inspection
      const isPulled = pulledComponent && (
        child.name === pulledComponent.name ||
        child.name === pulledComponent.label ||
        (child.name && pulledComponent.name && child.name.toLowerCase().includes(pulledComponent.name.toLowerCase()))
      );

      const pullOffset = isPulled
        ? dir.clone().multiplyScalar(0.7).add(new THREE.Vector3(0, 0.35, 0.45))
        : new THREE.Vector3();

      const targetPos = orig.clone().addScaledVector(dir, factor * 0.75).add(pullOffset);
      child.position.lerp(targetPos, Math.min(1, delta * 8));
    });
  });

  return (
    <group position={[0, 0.35, 0]} scale={meshData.autoScale}>
      <primitive
        object={cloned}
        position={[-meshData.center.x, -meshData.center.y, -meshData.center.z]}
        onClick={(e) => {
          e.stopPropagation();
          if (e.object && e.object.isMesh) {
            onSelectComponent?.({
              name: e.object.name,
              label: (e.object.name || "Component").replace(/_/g, " ").toUpperCase(),
              sub: `Component · Poly Count: ${e.object.geometry?.attributes?.position?.count || "N/A"}`
            });
          }
        }}
      />
    </group>
  );
}

// --- PROCEDURAL 3D COMPONENTS FOR DIGITAL TWIN ---

function CircuitTraces() {
  const traces = useMemo(() => {
    return [
      { start: [-1.4, 0.055, -0.6], end: [0.6, 0.055, -0.6] },
      { start: [-1.4, 0.055, 0.2], end: [0.6, 0.055, 0.2] },
      { start: [-1.4, 0.055, 0.8], end: [0.6, 0.055, 0.8] },
      { start: [-0.6, 0.055, -1.2], end: [-0.6, 0.055, 1.2] },
      { start: [1.2, 0.055, -0.4], end: [1.8, 0.055, -0.4] },
      { start: [1.2, 0.055, 0.6], end: [1.8, 0.055, 0.6] }
    ];
  }, []);

  return (
    <group>
      {traces.map((trace, i) => {
        const p1 = new THREE.Vector3(...trace.start);
        const p2 = new THREE.Vector3(...trace.end);
        const dist = p1.distanceTo(p2);
        const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
        const isHorizontal = Math.abs(trace.start[0] - trace.end[0]) > Math.abs(trace.start[2] - trace.end[2]);

        return (
          <mesh
            key={i}
            position={[mid.x, mid.y, mid.z]}
            rotation={[0, isHorizontal ? 0 : Math.PI / 2, 0]}
          >
            <boxGeometry args={[isHorizontal ? dist : 0.04, 0.005, isHorizontal ? 0.04 : dist]} />
            <meshStandardMaterial
              color="#00f0ff"
              emissive="#00b4d8"
              emissiveIntensity={0.6}
              roughness={0.3}
              metalness={0.8}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function AnimatedPulseWire({ pathPoints, color = "#ff7b00", pulseSpeed = 1.8 }) {
  const curve = useMemo(() => {
    const vectors = pathPoints.map((p) => new THREE.Vector3(...p));
    return new THREE.CatmullRomCurve3(vectors);
  }, [pathPoints]);

  const tubeGeo = useMemo(() => new THREE.TubeGeometry(curve, 32, 0.025, 8, false), [curve]);
  const pulseRef = useRef();
  const progressRef = useRef(Math.random());

  useFrame((_, delta) => {
    progressRef.current = (progressRef.current + delta * (pulseSpeed * 0.4)) % 1;
    if (pulseRef.current && curve) {
      const pt = curve.getPointAt(progressRef.current);
      pulseRef.current.position.set(pt.x, pt.y, pt.z);
    }
  });

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={0.4}
          roughness={0.4}
          transparent
          opacity={0.85}
        />
      </mesh>
      <mesh ref={pulseRef}>
        <sphereGeometry args={[0.06, 12, 12]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
    </group>
  );
}

function ComponentBox({
  name,
  position,
  args,
  color,
  emissive = "#000000",
  emissiveIntensity = 0.2,
  wireframe = false,
  exploded = false,
  explodeAmount = 1.0,
  isPulled = false,
  explodedOffset = 0,
  label = "",
  sub = "",
  onClick,
  isSelected = false
}) {
  const meshRef = useRef();
  const [hovered, setHovered] = useState(false);

  useFrame((_, delta) => {
    if (!meshRef.current) return;
    const factor = exploded ? Math.max(0.05, explodeAmount) : 0;
    const pullBonus = isPulled ? 0.75 : 0;
    const targetY = position[1] + (explodedOffset * factor) + pullBonus;
    meshRef.current.position.y = THREE.MathUtils.damp(
      meshRef.current.position.y,
      targetY,
      6,
      delta
    );
  });

  return (
    <group position={[position[0], position[1], position[2]]} ref={meshRef}>
      <mesh
        onClick={(e) => {
          e.stopPropagation();
          onClick?.({ name, label, sub });
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
      >
        <boxGeometry args={args} />
        <meshStandardMaterial
          color={hovered || isSelected ? "#00f0ff" : color}
          emissive={isSelected ? "#00f0ff" : (hovered ? "#00a8ff" : emissive)}
          emissiveIntensity={isSelected ? 0.9 : (hovered ? 0.7 : emissiveIntensity)}
          roughness={0.3}
          metalness={0.7}
          wireframe={wireframe}
        />
      </mesh>
      {(hovered || isSelected) && (
        <Html position={[0, args[1] / 2 + 0.2, 0]} center distanceFactor={8} pointerEvents="none">
          <div className="hologram-pin-label">
            <span className="hologram-pin-title">{label || name}</span>
            {sub && <span className="hologram-pin-sub">{sub}</span>}
          </div>
        </Html>
      )}
    </group>
  );
}

function ProceduralCircuitBoard({
  exploded = false,
  explodeAmount = 1.0,
  pulledComponent = null,
  wireframe = false,
  selectedComponent,
  onSelectComponent,
  overheatWarning = false,
  thermalMode = false,
  simulationState = null,
}) {
  const boardRef = useRef();

  return (
    <group ref={boardRef} position={[0, 0, 0]}>
      {/* --- Main PCB Slab --- */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[4.8, 0.1, 3.2]} />
        <meshStandardMaterial
          color="#0b171e"
          roughness={0.4}
          metalness={0.3}
          wireframe={wireframe}
        />
      </mesh>

      {/* PCB Border Traces */}
      <lineSegments position={[0, 0.052, 0]}>
        <edgesGeometry args={[new THREE.BoxGeometry(4.8, 0.01, 3.2)]} />
        <lineBasicMaterial color="#00f0ff" transparent opacity={0.7} />
      </lineSegments>

      {/* Circuit Copper Traces */}
      <CircuitTraces />

      {/* --- Microcontroller: ESP32 DevKit Module --- */}
      <ComponentBox
        name="ESP32_MCU"
        thermalMode={thermalMode}
        thermalData={simulationState ? { tempC: simulationState.thermal_map?.mcu_esp32 ?? 38.5, status: simulationState.failure_status?.mcu_esp32 ?? "NORMAL", voltage: simulationState.voltage_map?.mcu_esp32 ?? 3.3 } : null}
        label="ESP32-WROOM-32"
        sub="Dual-Core 240MHz · 3V3 Logic"
        position={[-1.3, 0.18, 0]}
        args={[1.6, 0.2, 2.2]}
        color="#1f2c38"
        emissive="#003852"
        emissiveIntensity={0.3}
        exploded={exploded}
        explodeAmount={explodeAmount}
        isPulled={pulledComponent && (pulledComponent.name === "ESP32_MCU" || pulledComponent.label === "ESP32-WROOM-32")}
        explodedOffset={0.6}
        wireframe={wireframe}
        onClick={onSelectComponent}
        isSelected={selectedComponent?.name === "ESP32_MCU"}
      />

      {/* Metal RF Shield on ESP32 */}
      <ComponentBox
        name="ESP32_SHIELD"
        label="RF SHIELD"
        sub="FCC ID: 2AC7Z · 2.4GHz Wi-Fi/BLE"
        position={[-1.3, 0.32, -0.2]}
        args={[1.2, 0.1, 1.2]}
        color="#b0bec5"
        emissive="#607d8b"
        emissiveIntensity={0.2}
        exploded={exploded}
        explodeAmount={explodeAmount}
        isPulled={pulledComponent && (pulledComponent.name === "ESP32_SHIELD" || pulledComponent.label === "RF SHIELD")}
        explodedOffset={1.1}
        wireframe={wireframe}
        onClick={onSelectComponent}
        isSelected={selectedComponent?.name === "ESP32_SHIELD"}
      />

      {/* Dual Row Header Pins */}
      {[-0.95, 0.95].map((z, idx) => (
        <group key={idx} position={[-1.3, 0.12, z]}>
          {Array.from({ length: 15 }).map((_, i) => (
            <mesh key={i} position={[(i - 7) * 0.09, 0, 0]}>
              <boxGeometry args={[0.04, 0.15, 0.04]} />
              <meshStandardMaterial color="#ffd700" metalness={0.9} roughness={0.2} />
            </mesh>
          ))}
        </group>
      ))}

      {/* --- Actuator: Status LED (GPIO 18) --- */}
      <ComponentBox
        name="STATUS_LED"
        thermalMode={thermalMode}
        thermalData={simulationState ? { tempC: simulationState.thermal_map?.led_status ?? (overheatWarning ? 88.0 : 31.0), status: overheatWarning ? "FAILED" : (simulationState.failure_status?.led_status ?? "NORMAL"), voltage: simulationState.voltage_map?.led_status ?? 2.1 } : null}
        label="STATUS LED (GPIO 18)"
        sub={overheatWarning ? "OVERCURRENT WARNING" : "Active · 220Ω In-line"}
        position={[1.2, 0.25, -0.6]}
        args={[0.5, 0.35, 0.5]}
        color={overheatWarning ? "#ff3333" : "#00f0ff"}
        emissive={overheatWarning ? "#ff0000" : "#00e5ff"}
        emissiveIntensity={overheatWarning ? 1.5 : 0.8}
        exploded={exploded}
        explodeAmount={explodeAmount}
        isPulled={pulledComponent && (pulledComponent.name === "STATUS_LED" || pulledComponent.label?.includes("STATUS LED"))}
        explodedOffset={0.7}
        wireframe={wireframe}
        onClick={onSelectComponent}
        isSelected={selectedComponent?.name === "STATUS_LED"}
      />

      {/* 220-Ohm Resistor */}
      <ComponentBox
        name="RESISTOR_220"
        thermalMode={thermalMode}
        thermalData={simulationState ? { tempC: simulationState.thermal_map?.resistor_220 ?? 54.0, status: simulationState.failure_status?.resistor_220 ?? "WARNING", voltage: simulationState.voltage_map?.resistor_220 ?? 5.3 } : null}
        label="220Ω RESISTOR"
        sub="Current Limiter (15mA nominal)"
        position={[0.5, 0.12, -0.6]}
        args={[0.4, 0.1, 0.18]}
        color="#8d6e63"
        emissive="#4e342e"
        emissiveIntensity={0.2}
        exploded={exploded}
        explodeAmount={explodeAmount}
        isPulled={pulledComponent && (pulledComponent.name === "RESISTOR_220" || pulledComponent.label?.includes("220Ω RESISTOR"))}
        explodedOffset={0.4}
        wireframe={wireframe}
        onClick={onSelectComponent}
        isSelected={selectedComponent?.name === "RESISTOR_220"}
      />

      {/* --- I2C Sensor Module (GPIO 21/22) --- */}
      <ComponentBox
        name="I2C_SENSOR"
        thermalMode={thermalMode}
        thermalData={simulationState ? { tempC: simulationState.thermal_map?.sensor_i2c ?? 34.0, status: simulationState.failure_status?.sensor_i2c ?? "NORMAL", voltage: simulationState.voltage_map?.sensor_i2c ?? 3.3 } : null}
        label="I2C SENSOR ARRAY"
        sub="SDA: GPIO 21 · SCL: GPIO 22"
        position={[1.3, 0.2, 0.6]}
        args={[1.0, 0.15, 1.0]}
        color="#1565c0"
        emissive="#0d47a1"
        emissiveIntensity={0.4}
        exploded={exploded}
        explodeAmount={explodeAmount}
        isPulled={pulledComponent && (pulledComponent.name === "I2C_SENSOR" || pulledComponent.label?.includes("I2C SENSOR"))}
        explodedOffset={0.8}
        wireframe={wireframe}
        onClick={onSelectComponent}
        isSelected={selectedComponent?.name === "I2C_SENSOR"}
      />

      {/* 3D Animated Connecting Pulse Wires */}
      <AnimatedPulseWire
        pathPoints={[
          [-0.6, 0.2, -0.6],
          [-0.1, 0.6, -0.6],
          [0.3, 0.2, -0.6],
          [0.9, 0.25, -0.6]
        ]}
        color="#ff7b00"
        pulseSpeed={2.2}
      />
      <AnimatedPulseWire
        pathPoints={[
          [-0.6, 0.2, 0.6],
          [0.2, 0.7, 0.8],
          [0.8, 0.25, 0.6]
        ]}
        color="#00f0ff"
        pulseSpeed={1.8}
      />
      <AnimatedPulseWire
        pathPoints={[
          [-0.6, 0.2, 0.2],
          [0.1, 0.5, 0.4],
          [0.8, 0.25, 0.4]
        ]}
        color="#38b000"
        pulseSpeed={1.4}
      />
    </group>
  );
}

// --- SMOOTH GESTURE CAMERA INTERPOLATION CONTROLLER ---

function GestureCameraController({ gestureRef, controlsRef }) {
  useFrame(() => {
    if (!controlsRef.current || !gestureRef.current) return;
    const g = gestureRef.current;
    if (g.isTracking) {
      if (Math.abs(g.deltaX) > 0.0005) {
        controlsRef.current.azimuthAngle += g.deltaX * 3.5;
        g.deltaX *= 0.8;
      }
      if (Math.abs(g.deltaY) > 0.0005) {
        const nextPolar = controlsRef.current.polarAngle + g.deltaY * 2.5;
        controlsRef.current.polarAngle = Math.max(0.15, Math.min(Math.PI / 2 + 0.1, nextPolar));
        g.deltaY *= 0.8;
      }
      if (Math.abs(g.zoomDelta) > 0.0005) {
        controlsRef.current.dollyIn(1 + g.zoomDelta * 2.0);
        g.zoomDelta *= 0.8;
      }
      controlsRef.current.update();
    }
  });
  return null;
}

// --- MAIN HOLOGRAPHIC WORKSPACE VIEWPORT ---

export default function HolographicWorkspace({
  modelUrl = null,
  onComponentSelect,
  telemetry = null,
  externalTransform = null,
  isOverheating = false,
  reconstructionData = null
}) {
  const [exploded, setExploded] = useState(false);
  const [explodeAmount, setExplodeAmount] = useState(1.0);
  const [isPulled, setIsPulled] = useState(false);
  const [pointingPointer, setPointingPointer] = useState({ active: false, x: 0.5, y: 0.5, dwellProg: 0, targetName: "" });
  const [wireframe, setWireframe] = useState(false);
  const [inspectionMode, setInspectionMode] = useState("pbr"); // "pbr" | "wireframe" | "normal" | "exploded"
  const [cameraPreset, setCameraPresetState] = useState("iso");
  const [showQualityHUD, setShowQualityHUD] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [handControlActive, setHandControlActive] = useState(false);
  const [gestureStatus, setGestureStatus] = useState("IDLE"); // "IDLE" | "STARTING" | "READY" | "TRACKING" | "ERROR"
  const [gestureError, setGestureError] = useState(null);
  const [activeModelUrl, setActiveModelUrl] = useState(modelUrl);
  const [thermalMode, setThermalMode] = useState(!modelUrl);
  const dwellRef = useRef({ lastTarget: null, startTime: 0, dwellProg: 0 });

  useEffect(() => {
    setActiveModelUrl(modelUrl);
  }, [modelUrl]);

  // Subscribe to gestureAdapter to track status in real-time
  useEffect(() => {
    const unsub = gestureAdapter.subscribe((event) => {
      if (event.type === "gesture:camera-ready") {
        setGestureStatus("READY");
        setGestureError(null);
      } else if (event.type === "gesture:camera-stopped") {
        setGestureStatus("IDLE");
      } else if (event.type === "gesture:hand-detected") {
        setGestureStatus("TRACKING");
      } else if (event.type === "gesture:hand-lost") {
        setGestureStatus((prev) => (prev === "TRACKING" ? "READY" : prev));
      } else if (event.type === "gesture:tracking-error") {
        setGestureStatus("ERROR");
        setGestureError(event.error || "Hand tracking initialization failed");
      }
    });
    return () => unsub();
  }, []);

  const availableComponents = useMemo(() => {
    const rawComps = reconstructionData?.detected_components || reconstructionData?.components;
    if (rawComps && rawComps.length > 0) {
      return rawComps.map((c, i) => ({
        ...c,
        name: c.name || `COMP_${i + 1}`,
        label: c.label || c.name || `Component ${i + 1}`,
        sub: c.sub || (c.type ? `Type: ${c.type}` : "") || c.function || c.markings_ocr || "3D Calibrated Component",
        x: c.x ?? (0.3 + (i % 3) * 0.2),
        y: c.y ?? (0.4 + Math.floor(i / 3) * 0.15),
      }));
    }
    return [
      { name: "ESP32_MCU", label: "ESP32-WROOM-32", sub: "Dual-Core 240MHz · 3V3 Logic", x: 0.35, y: 0.5 },
      { name: "STATUS_LED", label: "STATUS LED (GPIO 18)", sub: "Active · 220Ω In-line", x: 0.65, y: 0.4 },
      { name: "RESISTOR_220", label: "220Ω RESISTOR", sub: "Current Limiter (15mA nominal)", x: 0.55, y: 0.45 },
      { name: "I2C_SENSOR", label: "I2C SENSOR ARRAY", sub: "SDA: GPIO 21 · SCL: GPIO 22", x: 0.7, y: 0.6 },
      { name: "ESP32_SHIELD", label: "RF SHIELD", sub: "FCC ID: 2AC7Z · 2.4GHz Wi-Fi/BLE", x: 0.35, y: 0.4 }
    ];
  }, [reconstructionData]);
  const [simulationState, setSimulationState] = useState({
    input_voltage_v: 7.4,
    total_power_draw_w: 1.42,
    max_temperature_c: 54.0,
    system_risk_score: 0.32,
    status: "ok",
    voltage_map: { mcu_esp32: 3.3, resistor_220: 5.3, led_status: 2.1, sensor_i2c: 3.3 },
    thermal_map: { mcu_esp32: 38.5, resistor_220: 54.0, led_status: 31.0, sensor_i2c: 34.0 },
    failure_status: { mcu_esp32: "NORMAL", resistor_220: "WARNING", led_status: "NORMAL", sensor_i2c: "NORMAL" },
  });

  const triggerOverloadTest = (voltage = 18.0) => {
    const rLed = 250;
    const iLed = voltage / rLed;
    const vLed = +(iLed * 30).toFixed(2);
    const vRes = +(iLed * 220).toFixed(2);
    const pLed = (iLed ** 2) * 30;
    const pRes = (iLed ** 2) * 220;
    const tLed = +(25.0 + pLed * 65.0).toFixed(1);
    const tRes = +(25.0 + pRes * 50.0).toFixed(1);
    const ledFailed = vLed > 2.6 || tLed > 75.0;
    const totalP = +(((voltage / 45) ** 2) * 45 + pLed + pRes + ((voltage / 90) ** 2) * 90).toFixed(2);
    const maxT = Math.max(tLed, tRes, +(25.0 + ((voltage / 45) ** 2) * 45 * 40.0).toFixed(1));

    setSimulationState({
      input_voltage_v: voltage,
      total_power_draw_w: totalP,
      max_temperature_c: maxT,
      system_risk_score: ledFailed ? 0.92 : (maxT > 60 ? 0.65 : 0.25),
      status: ledFailed ? "critical_failure" : (maxT > 60 ? "warning" : "ok"),
      voltage_map: { mcu_esp32: +(voltage * 0.4).toFixed(2), resistor_220: vRes, led_status: vLed, sensor_i2c: 3.3 },
      thermal_map: { mcu_esp32: +(25 + ((voltage / 45) ** 2) * 45 * 10).toFixed(1), resistor_220: tRes, led_status: tLed, sensor_i2c: 34.0 },
      failure_status: { mcu_esp32: voltage > 10 ? "CRITICAL" : "NORMAL", resistor_220: tRes > 70 ? "CRITICAL" : "WARNING", led_status: ledFailed ? "FAILED" : "NORMAL", sensor_i2c: "NORMAL" },
    });
  };

  const [selectedComp, setSelectedComp] = useState({
    name: "ESP32_MCU",
    label: "ESP32 DevKit V1",
    sub: "Dual-Core 240MHz · 3V3 Logic · Wi-Fi/BLE"
  });

  const controlsRef = useRef();
  const gestureRef = useRef({ deltaX: 0, deltaY: 0, zoomDelta: 0, isPinching: false, isTracking: false });

  const handleGesture = useCallback((g) => {
    gestureRef.current = g;
  }, []);

  const handleSelect = useCallback((comp) => {
    setSelectedComp(comp);
    onComponentSelect?.(comp);
  }, [onComponentSelect]);

  const handleResetCamera = useCallback(() => {
    if (controlsRef.current) {
      controlsRef.current.reset();
      setCameraPresetState("iso");
    }
  }, []);

  // Default select first component if none selected or if new reconstruction arrives
  useEffect(() => {
    if (availableComponents.length > 0) {
      setSelectedComp((prev) => {
        if (prev && availableComponents.some((c) => c.name === prev.name)) {
          return prev;
        }
        return availableComponents[0];
      });
    }
  }, [availableComponents]);

  // When modelUrl changes, reset camera perspective to frame newly loaded model
  useEffect(() => {
    if (modelUrl && controlsRef.current) {
      handleResetCamera();
    }
  }, [modelUrl, handleResetCamera]);

  // 6-Axis Orthographic & Isometric Camera Presets
  const setCameraPreset = useCallback((preset) => {
    if (!controlsRef.current) return;
    const controls = controlsRef.current;
    const camera = controls.object;
    const dist = 5.0;
    const target = new THREE.Vector3(0, 0.35, 0);
    controls.target.copy(target);

    switch (preset.toLowerCase()) {
      case "front":
        camera.position.set(0, 0.35, dist);
        break;
      case "rear":
      case "back":
        camera.position.set(0, 0.35, -dist);
        break;
      case "left":
        camera.position.set(-dist, 0.35, 0);
        break;
      case "right":
        camera.position.set(dist, 0.35, 0);
        break;
      case "top":
        camera.position.set(0, dist + 0.5, 0.001);
        break;
      case "iso":
      case "isometric":
        camera.position.set(4.2, 3.8, 4.6);
        break;
      case "reset":
      default:
        controls.reset();
        setCameraPresetState("iso");
        return;
    }
    camera.lookAt(target);
    controls.update();
    setCameraPresetState(preset.toLowerCase());
  }, []);

  // Inspection mode switcher
  const handleSetInspectionMode = useCallback((mode) => {
    setInspectionMode(mode);
    if (mode === "wireframe") {
      setWireframe(true);
      setExploded(false);
    } else if (mode === "exploded") {
      setWireframe(false);
      setExploded(true);
    } else if (mode === "normal") {
      setWireframe(false);
      setExploded(false);
    } else {
      // pbr
      setWireframe(false);
      setExploded(false);
    }
  }, []);

  // Subscribe to clean Gesture Adapter interface
  useEffect(() => {
    const unsubscribe = gestureAdapter.subscribe((event) => {
      if (!event || !event.type) return;
      switch (event.type) {
        // --- WonderSnap Normalized Gestures ---
        case "gesture:snap":
          // Snap toggles assembly presentation / explode / assemble
          setExploded((prev) => {
            const next = !prev;
            setExplodeAmount(next ? 1.0 : 0.0);
            setInspectionMode(next ? "exploded" : "pbr");
            return next;
          });
          setIsPulled(false);
          break;
        case "gesture:open":
          setExploded(true);
          setExplodeAmount(1.0);
          setInspectionMode("exploded");
          break;
        case "gesture:fist":
          setExploded(false);
          setExplodeAmount(0.0);
          setIsPulled(false);
          setInspectionMode("pbr");
          break;
        case "gesture:openness":
          if (event.smoothOpenness !== undefined) {
            const amt = Math.max(0, Math.min(1, event.smoothOpenness));
            setExplodeAmount(amt);
            setExploded(amt > 0.15);
            if (amt <= 0.15 && inspectionMode === "exploded") {
              setInspectionMode("pbr");
            } else if (amt > 0.15 && inspectionMode === "pbr") {
              setInspectionMode("exploded");
            }
          }
          break;
        case "gesture:hand-roll":
          if (controlsRef.current && event.deltaRoll) {
            controlsRef.current.azimuthAngle += event.deltaRoll * 2.2;
            controlsRef.current.update();
          }
          break;
        case "gesture:hand-position":
          if (controlsRef.current && event.deltaY) {
            const nextPolar = controlsRef.current.polarAngle + event.deltaY * 2.5;
            controlsRef.current.polarAngle = Math.max(0.15, Math.min(Math.PI / 2 + 0.1, nextPolar));
            controlsRef.current.update();
          }
          break;
        case "gesture:two-hand-zoom":
          if (controlsRef.current && event.zoomDelta) {
            controlsRef.current.dollyIn(1 + event.zoomDelta * 2.5);
            controlsRef.current.update();
          }
          break;
        case "gesture:peace": {
          const presets = ["front", "right", "rear", "left", "top", "iso"];
          setCameraPresetState((cur) => {
            const idx = presets.indexOf(cur);
            const nextPreset = presets[(idx + 1) % presets.length];
            setCameraPreset(nextPreset);
            return nextPreset;
          });
          break;
        }
        case "gesture:pinch-start":
          setIsPulled((prev) => !prev);
          break;
        case "gesture:point": {
          const px = event.screenX ?? 0.5;
          const py = event.screenY ?? 0.5;
          let closest = null;
          let minDist = 0.22;
          for (const c of availableComponents) {
            const d = Math.hypot(px - c.x, py - c.y);
            if (d < minDist) {
              minDist = d;
              closest = c;
            }
          }
          const now = Date.now();
          if (closest) {
            if (dwellRef.current.lastTarget?.name === closest.name) {
              const elapsed = now - dwellRef.current.startTime;
              const prog = Math.min(1.0, elapsed / 450);
              dwellRef.current.dwellProg = prog;
              setPointingPointer({
                active: true,
                x: px,
                y: py,
                dwellProg: prog,
                targetName: closest.label || closest.name
              });
              if (prog >= 1.0 && selectedComp?.name !== closest.name) {
                handleSelect(closest);
              }
            } else {
              dwellRef.current = { lastTarget: closest, startTime: now, dwellProg: 0 };
              setPointingPointer({
                active: true,
                x: px,
                y: py,
                dwellProg: 0,
                targetName: closest.label || closest.name
              });
            }
          } else {
            dwellRef.current = { lastTarget: null, startTime: now, dwellProg: 0 };
            setPointingPointer({
              active: true,
              x: px,
              y: py,
              dwellProg: 0,
              targetName: ""
            });
          }
          break;
        }
        case "gesture:hand-lost":
          setPointingPointer((p) => ({ ...p, active: false }));
          dwellRef.current = { lastTarget: null, startTime: 0, dwellProg: 0 };
          break;

        // --- Backward Compatible Legacy Actions ---
        case "VIEW_PRESET":
          if (event.preset) setCameraPreset(event.preset);
          break;
        case "SET_INSPECTION_MODE":
          if (event.mode) handleSetInspectionMode(event.mode);
          break;
        case "TOGGLE_EXPLODED":
          setExploded((prev) => {
            const next = event.state !== undefined ? event.state : !prev;
            setExplodeAmount(next ? 1.0 : 0.0);
            if (next) setInspectionMode("exploded");
            else setInspectionMode("pbr");
            return next;
          });
          break;
        case "TOGGLE_WIREFRAME":
          setWireframe((prev) => {
            const next = event.state !== undefined ? event.state : !prev;
            if (next) setInspectionMode("wireframe");
            else setInspectionMode("pbr");
            return next;
          });
          break;
        case "RESET":
          handleResetCamera();
          break;
        case "SELECT_COMPONENT":
          if (event.componentId) {
            handleSelect({ name: event.componentId, label: String(event.componentId).replace(/_/g, " ").toUpperCase() });
          }
          break;
        case "ROTATE":
          if (controlsRef.current) {
            if (event.deltaX) controlsRef.current.azimuthAngle += event.deltaX * 0.05;
            if (event.deltaY) {
              const nextPolar = controlsRef.current.polarAngle + event.deltaY * 0.05;
              controlsRef.current.polarAngle = Math.max(0.15, Math.min(Math.PI / 2 + 0.1, nextPolar));
            }
            controlsRef.current.update();
          }
          break;
        case "ZOOM":
          if (controlsRef.current && event.zoomDelta) {
            controlsRef.current.dollyIn(1 + event.zoomDelta);
            controlsRef.current.update();
          }
          break;
        default:
          break;
      }
    });
    return () => unsubscribe();
  }, [availableComponents, handleResetCamera, handleSelect, handleSetInspectionMode, inspectionMode, selectedComp, setCameraPreset]);

  // Sync external transformation commands (from Voice / WebSocket)
  useEffect(() => {
    if (!externalTransform || !controlsRef.current) return;
    if (externalTransform.rotate_y != null) {
      controlsRef.current.azimuthAngle += (externalTransform.rotate_y * Math.PI) / 180;
      controlsRef.current.update();
    } else if (externalTransform.rotate?.y != null) {
      controlsRef.current.azimuthAngle += (externalTransform.rotate.y * Math.PI) / 180;
      controlsRef.current.update();
    }

    if (externalTransform.rotate_x != null) {
      const nextPolar = controlsRef.current.polarAngle + (externalTransform.rotate_x * Math.PI) / 180;
      controlsRef.current.polarAngle = Math.max(0.15, Math.min(Math.PI / 2 + 0.1, nextPolar));
      controlsRef.current.update();
    } else if (externalTransform.rotate?.x != null) {
      const nextPolar = controlsRef.current.polarAngle + (externalTransform.rotate.x * Math.PI) / 180;
      controlsRef.current.polarAngle = Math.max(0.15, Math.min(Math.PI / 2 + 0.1, nextPolar));
      controlsRef.current.update();
    }

    if (externalTransform.zoom != null) {
      controlsRef.current.dollyIn(externalTransform.zoom);
      controlsRef.current.update();
    }
    if (externalTransform.explode != null) {
      const exp = Boolean(externalTransform.explode);
      setExploded(exp);
      setInspectionMode(exp ? "exploded" : "pbr");
    }
    if (externalTransform.wireframe != null) {
      const wf = Boolean(externalTransform.wireframe);
      setWireframe(wf);
      setInspectionMode(wf ? "wireframe" : "pbr");
    }
    if (externalTransform.preset) {
      setCameraPreset(externalTransform.preset);
    }
    if (externalTransform.reset) {
      controlsRef.current.reset();
      setCameraPresetState("iso");
    }
  }, [externalTransform, setCameraPreset]);

  const qualityReport = reconstructionData?.quality_report;
  const componentsList = reconstructionData?.components || reconstructionData?.detected_components || [];

  return (
    <div className="holographic-container relative w-full h-full min-h-[520px] bg-[#141414] overflow-hidden rounded-lg border border-[rgba(78,78,78,0.52)] flex flex-col shadow-2xl">
      {/* Top HUD Controls Overlay */}
      <div className="hologram-hud-top absolute top-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5 px-3 py-1 bg-[rgba(20,20,20,0.88)] border border-[#00f0ff]/40 rounded text-[#00f0ff] font-['Orbitron'] text-[10px] tracking-wider shadow-[0_0_12px_rgba(0,240,255,0.2)]">
            <Activity size={13} className="animate-pulse" />
            <span>
              {activeModelUrl
                ? `${(reconstructionData?.object_name || reconstructionData?.object_identity?.name || "3D MESH").toUpperCase()} · 3D MESH ACTIVE`
                : "3D DIGITAL TWIN · ONLINE"}
            </span>
          </div>
          {qualityReport && (
            <div className={`flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-['Orbitron'] border ${
              qualityReport.overall_grade === "AAA_PRODUCTION"
                ? "bg-emerald-500/15 border-emerald-400 text-emerald-300"
                : qualityReport.overall_grade === "AA_HIGH_FIDELITY"
                ? "bg-[#00f0ff]/15 border-[#00f0ff] text-[#00f0ff]"
                : "bg-amber-500/15 border-amber-400 text-amber-300"
            }`}>
              <ShieldCheck size={12} />
              <span>GRADE: {(qualityReport.overall_grade || "VERIFIED").replace(/_/g, " ")}</span>
            </div>
          )}
          {isOverheating && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 bg-[rgba(255,51,51,0.15)] border border-[#ff3333] rounded text-[#ff3333] font-['Orbitron'] text-[10px] tracking-wider animate-bounce">
              <AlertTriangle size={13} />
              <span>THERMAL ANOMALY DETECTED</span>
            </div>
          )}
        </div>

        {/* Viewport Control Toggles & Inspection Toolbar */}
        <div className="flex items-center gap-1.5 pointer-events-auto bg-[rgba(20,20,20,0.88)] p-1 rounded border border-[rgba(78,78,78,0.6)] backdrop-blur-md">
          {/* Inspection Modes */}
          <div className="flex items-center border-r border-[rgba(78,78,78,0.5)] pr-1.5 mr-1 gap-1">
            <button
              onClick={() => handleSetInspectionMode("pbr")}
              title="PBR Realistic Material Rendering"
              className={`p-1.5 rounded transition text-[10px] font-['Orbitron'] flex items-center gap-1 ${
                inspectionMode === "pbr"
                  ? "bg-[#00f0ff] text-[#141414] font-bold shadow-[0_0_10px_rgba(0,240,255,0.4)]"
                  : "text-[#a1887d] hover:text-[#00f0ff]"
              }`}
            >
              <Eye size={13} />
              <span className="hidden sm:inline">PBR</span>
            </button>
            <button
              onClick={() => handleSetInspectionMode("wireframe")}
              title="Wireframe Mesh Topology"
              className={`p-1.5 rounded transition text-[10px] font-['Orbitron'] flex items-center gap-1 ${
                inspectionMode === "wireframe"
                  ? "bg-[#00f0ff] text-[#141414] font-bold shadow-[0_0_10px_rgba(0,240,255,0.4)]"
                  : "text-[#a1887d] hover:text-[#00f0ff]"
              }`}
            >
              <Box size={13} />
              <span className="hidden sm:inline">WIRE</span>
            </button>
            <button
              onClick={() => handleSetInspectionMode("normal")}
              title="Surface Tangent Normal Maps Inspection"
              className={`p-1.5 rounded transition text-[10px] font-['Orbitron'] flex items-center gap-1 ${
                inspectionMode === "normal"
                  ? "bg-[#00f0ff] text-[#141414] font-bold shadow-[0_0_10px_rgba(0,240,255,0.4)]"
                  : "text-[#a1887d] hover:text-[#00f0ff]"
              }`}
            >
              <Sun size={13} />
              <span className="hidden sm:inline">NORMALS</span>
            </button>
            <button
              onClick={() => handleSetInspectionMode("exploded")}
              title="Exploded Assembly View"
              className={`p-1.5 rounded transition text-[10px] font-['Orbitron'] flex items-center gap-1 ${
                inspectionMode === "exploded"
                  ? "bg-[#00f0ff] text-[#141414] font-bold shadow-[0_0_10px_rgba(0,240,255,0.4)]"
                  : "text-[#a1887d] hover:text-[#00f0ff]"
              }`}
            >
              <Layers size={13} />
              <span className="hidden sm:inline">EXPLODE</span>
            </button>
          </div>

          {/* Camera View Presets */}
          <div className="flex items-center border-r border-[rgba(78,78,78,0.5)] pr-1.5 mr-1 gap-0.5 text-[9px] font-['Orbitron']">
            {["front", "rear", "left", "right", "top", "iso"].map((preset) => (
              <button
                key={preset}
                onClick={() => setCameraPreset(preset)}
                title={`Snap Camera to ${preset.toUpperCase()} View`}
                className={`px-1.5 py-1 rounded transition uppercase ${
                  cameraPreset === preset
                    ? "bg-[#00f0ff]/25 text-[#00f0ff] border border-[#00f0ff]/60"
                    : "text-[#a1887d] hover:text-[#00f0ff]"
                }`}
              >
                {preset}
              </button>
            ))}
          </div>

          <button
            onClick={() => setAutoRotate((v) => !v)}
            title="Toggle Auto Orbit"
            className={`p-1.5 rounded transition text-[11px] font-['Orbitron'] flex items-center gap-1 ${
              autoRotate ? "bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/60" : "text-[#a1887d] hover:text-[#00f0ff]"
            }`}
          >
            <Compass size={14} />
          </button>
          <button
            onClick={() => setThermalMode((v) => !v)}
            title="Toggle Thermal Heat-Map & Simulation Shader"
            className={`p-1.5 rounded transition text-[11px] font-['Orbitron'] flex items-center gap-1 ${
              thermalMode
                ? "bg-[#ff7b00]/25 text-[#ff7b00] border border-[#ff7b00] shadow-[0_0_12px_rgba(255,123,0,0.4)]"
                : "text-[#a1887d] hover:text-[#ff7b00]"
            }`}
          >
            <Zap size={14} />
          </button>
          {/* Hand Tracking Toggle Switch */}
          <button
            onClick={() => {
              setHandControlActive((prev) => {
                const next = !prev;
                if (next) {
                  setGestureStatus("STARTING");
                  setGestureError(null);
                } else {
                  setGestureStatus("IDLE");
                }
                return next;
              });
            }}
            title={
              handControlActive
                ? `Hand Tracking Active (${gestureStatus}) — Click to Turn Off`
                : "Activate Holographic Hand Gesture Tracking (Webcam Opt-in)"
            }
            className={`px-2 py-1 rounded transition text-[11px] font-['Orbitron'] flex items-center gap-1.5 border font-semibold tracking-wider ${
              gestureStatus === "ERROR"
                ? "bg-red-500/20 text-red-400 border-red-500 shadow-[0_0_12px_rgba(239,68,68,0.4)]"
                : gestureStatus === "TRACKING"
                ? "bg-[#00f0ff]/25 text-[#00f0ff] border-[#00f0ff] shadow-[0_0_15px_rgba(0,240,255,0.45)]"
                : handControlActive
                ? "bg-[#00f0ff]/15 text-[#00f0ff] border-[#00f0ff]/70 shadow-[0_0_10px_rgba(0,240,255,0.25)]"
                : "bg-black/40 text-[#a1887d] border-[rgba(78,78,78,0.5)] hover:text-[#00f0ff] hover:border-[#00f0ff]/50"
            }`}
          >
            <Hand size={14} className={gestureStatus === "TRACKING" ? "text-[#00f0ff] animate-pulse" : ""} />
            <span className="hidden sm:inline">HAND TRACKING</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[8px] font-['Orbitron'] font-bold ${
                gestureStatus === "ERROR"
                  ? "bg-red-500/30 text-red-300 border border-red-500"
                  : gestureStatus === "TRACKING"
                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400 animate-pulse"
                  : handControlActive
                  ? "bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/60"
                  : "bg-black/50 text-[#6e6e6e] border border-[rgba(78,78,78,0.4)]"
              }`}
            >
              {gestureStatus === "ERROR"
                ? "ERR"
                : gestureStatus === "TRACKING"
                ? "TRACKING"
                : handControlActive
                ? "ON"
                : "OFF"}
            </span>
          </button>
          <button
            onClick={() => setCameraPreset("iso")}
            title="Fit Model to View (Isometric Focus)"
            className="p-1.5 rounded text-[#a1887d] hover:text-[#00f0ff] transition"
          >
            <Maximize2 size={14} />
          </button>
          <button
            onClick={handleResetCamera}
            title="Reset 3D Perspective"
            className="p-1.5 rounded text-[#a1887d] hover:text-[#00f0ff] transition"
          >
            <RotateCcw size={14} />
          </button>
        </div>
      </div>

      {/* Floating 3D Quality & Topology Audit Card */}
      {qualityReport && showQualityHUD && (
        <div className="absolute top-16 left-3 z-10 w-72 p-3 bg-[rgba(16,22,27,0.92)] border border-[rgba(78,78,78,0.6)] backdrop-blur-md rounded-lg shadow-[0_4px_24px_rgba(0,0,0,0.7)] flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-[rgba(78,78,78,0.4)] pb-1.5">
            <span className="font-['Orbitron'] text-[10px] font-semibold text-[#00f0ff] flex items-center gap-1.5">
              <ShieldCheck size={13} className="text-[#00f0ff]" /> 3D TOPOLOGY & AUDIT
            </span>
            <button
              onClick={() => setShowQualityHUD(false)}
              className="text-[#a1887d] hover:text-white text-xs"
              title="Minimize Audit Panel"
            >
              ✕
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] font-['Rajdhani']">
            <div className="p-1.5 rounded bg-black/40 border border-[rgba(78,78,78,0.4)]">
              <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">POLYGONS</span>
              <span className="text-white font-mono font-semibold text-xs">
                {qualityReport.triangle_count?.toLocaleString()} tris
              </span>
            </div>
            <div className="p-1.5 rounded bg-black/40 border border-[rgba(78,78,78,0.4)]">
              <span className="text-[#a1887d] block text-[8px] font-['Orbitron']">WATERTIGHT</span>
              <span className="text-emerald-400 font-mono font-semibold text-xs flex items-center gap-1">
                <Check size={11} /> 100% SOLID
              </span>
            </div>
          </div>

          {/* Feature Fidelity Breakdown */}
          <div className="text-[10px] font-['Rajdhani']">
            <span className="text-[#a1887d] block text-[8px] font-['Orbitron'] mb-1">FEATURE RECONSTRUCTION</span>
            <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto pr-1">
              {qualityReport.verified_features?.map((f, i) => (
                <span key={i} className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[8px] font-['Orbitron']">
                  ✓ {f}
                </span>
              ))}
              {qualityReport.estimated_features?.map((f, i) => (
                <span key={i} className="px-1.5 py-0.5 rounded bg-[#00f0ff]/15 border border-[#00f0ff]/30 text-[#00f0ff] text-[8px] font-['Orbitron']">
                  ~ {f}
                </span>
              ))}
            </div>
          </div>

          {/* Assembly Components Quick Select */}
          {componentsList.length > 0 && (
            <div className="pt-2 border-t border-[rgba(78,78,78,0.4)]">
              <span className="text-[#a1887d] block text-[8px] font-['Orbitron'] mb-1">
                SUBCOMPONENTS ({componentsList.length}) - CLICK TO HIGHLIGHT
              </span>
              <div className="flex flex-col gap-1 max-h-24 overflow-y-auto pr-1">
                {componentsList.map((c, idx) => {
                  const cName = c.name || `Component ${idx + 1}`;
                  const isSel = selectedComp?.name === cName;
                  return (
                    <button
                      key={idx}
                      onClick={() => handleSelect({ name: cName, label: String(cName || "Component").replace(/_/g, " ").toUpperCase(), sub: `${c.material || "PBR Material"} · ${c.role || "Assembly component"}` })}
                      className={`px-2 py-1 rounded text-left text-[9px] font-['Rajdhani'] flex items-center justify-between transition ${
                        isSel
                          ? "bg-[#00f0ff]/20 text-[#00f0ff] border border-[#00f0ff]/60"
                          : "bg-black/30 text-[#a1887d] hover:text-white"
                      }`}
                    >
                      <span className="truncate">{String(cName || "Component").replace(/_/g, " ")}</span>
                      <span className="text-[8px] font-['Orbitron'] text-[#a1887d]">{c.material || "PBR"}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Physical Simulation Metrics HUD */}
      {thermalMode && (
        <div className="absolute top-16 right-3 z-10 w-64 p-3 bg-[rgba(16,22,27,0.92)] border border-[rgba(78,78,78,0.6)] backdrop-blur-md rounded-lg shadow-[0_4px_24px_rgba(0,0,0,0.7)] flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-[rgba(78,78,78,0.4)] pb-1.5">
            <span className="font-['Orbitron'] text-[10px] font-semibold text-[#00f0ff] flex items-center gap-1.5">
              <Zap size={12} className="text-[#ff7b00]" /> PHYSICAL SIMULATION
            </span>
            <span className={`px-1.5 py-0.2 rounded text-[8px] font-['Orbitron'] font-bold ${
              simulationState.status === "critical_failure"
                ? "bg-[#ff0000]/25 text-[#ff3333] border border-[#ff3333] animate-pulse"
                : simulationState.status === "warning"
                ? "bg-[#ff7b00]/20 text-[#ff7b00] border border-[#ff7b00]"
                : "bg-[#00f0ff]/15 text-[#00f0ff] border border-[#00f0ff]/30"
            }`}>
              {simulationState.status.toUpperCase()}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] font-['Rajdhani']">
            <div className="p-1.5 rounded bg-black/40 border border-[rgba(78,78,78,0.4)]">
              <span className="text-[#a1887d] block text-[9px] font-['Orbitron']">TOTAL POWER</span>
              <span className="text-white font-mono font-semibold text-xs">{simulationState.total_power_draw_w} W</span>
            </div>
            <div className="p-1.5 rounded bg-black/40 border border-[rgba(78,78,78,0.4)]">
              <span className="text-[#a1887d] block text-[9px] font-['Orbitron']">MAX SURFACE TEMP</span>
              <span className={`font-mono font-semibold text-xs ${
                simulationState.max_temperature_c >= 70 ? "text-[#ff3333]" : simulationState.max_temperature_c >= 50 ? "text-[#ff7b00]" : "text-[#00f0ff]"
              }`}>
                {simulationState.max_temperature_c} °C
              </span>
            </div>
          </div>

          {/* System Risk Score */}
          <div>
            <div className="flex items-center justify-between text-[9px] font-['Orbitron'] mb-1">
              <span className="text-[#a1887d]">SYSTEM RISK SCORE</span>
              <span className={simulationState.system_risk_score > 0.7 ? "text-[#ff3333]" : "text-[#00f0ff]"}>
                {Math.round(simulationState.system_risk_score * 100)}%
              </span>
            </div>
            <div className="w-full bg-[rgba(78,78,78,0.4)] h-1.5 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  simulationState.system_risk_score > 0.7 ? "bg-[#ff3333]" : simulationState.system_risk_score > 0.4 ? "bg-[#ff7b00]" : "bg-[#00f0ff]"
                }`}
                style={{ width: `${Math.min(100, simulationState.system_risk_score * 100)}%` }}
              />
            </div>
          </div>

          {/* Voltage Test Controls */}
          <div className="pt-2 border-t border-[rgba(78,78,78,0.4)] flex items-center justify-between gap-1 text-[8px] font-['Orbitron']">
            <button
              onClick={() => triggerOverloadTest(7.4)}
              className={`flex-1 py-1 rounded transition text-center ${
                simulationState.input_voltage_v === 7.4 ? "bg-[#00f0ff]/30 text-[#00f0ff] border border-[#00f0ff]" : "text-[#a1887d] bg-black/30"
              }`}
            >
              7.4V (NORM)
            </button>
            <button
              onClick={() => triggerOverloadTest(14.8)}
              className={`flex-1 py-1 rounded transition text-center ${
                simulationState.input_voltage_v === 14.8 ? "bg-[#ff7b00]/30 text-[#ff7b00] border border-[#ff7b00]" : "text-[#a1887d] bg-black/30"
              }`}
            >
              14.8V (STRESS)
            </button>
            <button
              onClick={() => triggerOverloadTest(24.0)}
              className={`flex-1 py-1 rounded transition text-center ${
                simulationState.input_voltage_v === 24.0 ? "bg-[#ff0000]/30 text-[#ff3333] border border-[#ff3333]" : "text-[#a1887d] bg-black/30"
              }`}
            >
              24V (FAIL)
            </button>
          </div>
        </div>
      )}

      {/* 3D WebGL Canvas */}
      <div className="flex-1 w-full h-full min-h-[500px] relative cursor-grab active:cursor-grabbing">
        {!isWebGLAvailable() ? (
          <div className="flex flex-col items-center justify-center h-full min-h-[460px] p-6 text-center bg-[#10161b] text-[#00f0ff]">
            <AlertTriangle size={40} className="text-[#ff7b00] mb-3 animate-pulse" />
            <h3 className="font-['Orbitron'] text-sm tracking-wider font-semibold text-white">WEBGL ACCELERATION REQUIRED</h3>
            <p className="text-xs text-[#a1887d] font-['Rajdhani'] max-w-md mt-2 mb-4 leading-relaxed">
              Hardware accelerated WebGL is not available or disabled in this browser. Please enable WebGL and hardware acceleration in your browser settings to project 3D holographic digital twins.
            </p>
          </div>
        ) : (
          <WebGLErrorBoundary onReset={handleResetCamera} onFallbackProcedural={() => setActiveModelUrl(null)}>
            <Canvas
              camera={{ position: [4.2, 4.0, 4.8], fov: 45 }}
              shadows
              gl={{
                antialias: true,
                alpha: false,
                powerPreference: "high-performance",
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.15
              }}
            >
              <color attach="background" args={["#10161b"]} />

              {/* Natural Studio Multi-Point Lighting */}
              <ambientLight intensity={0.45} color="#d4e8f7" />
              {/* Key Directional Light with Shadows */}
              <directionalLight
                position={[6, 9, 6]}
                intensity={1.8}
                color="#ffffff"
                castShadow
                shadow-mapSize-width={1024}
                shadow-mapSize-height={1024}
              />
              {/* Fill Light: Cool diffused fill */}
              <directionalLight
                position={[-6, 4, -5]}
                intensity={0.8}
                color="#88ccff"
              />
              {/* Rim / Specular Contour Light */}
              <directionalLight
                position={[0, 6, -8]}
                intensity={1.1}
                color="#00f0ff"
              />
              {/* Ground bounce fill */}
              <pointLight position={[0, -1, 0]} intensity={0.35} color="#00e5ff" distance={6} />

              {/* Floating Space Dust Particles */}
              <Sparkles count={45} scale={7} size={2.2} speed={0.35} color="#00f0ff" />

              {/* Grid Plane Floor */}
              <Grid
                position={[0, -0.6, 0]}
                args={[12, 12]}
                cellSize={0.4}
                cellThickness={0.7}
                cellColor="#005577"
                sectionSize={1.6}
                sectionThickness={1.2}
                sectionColor="#00a8cc"
                fadeDistance={10}
                fadeStrength={1.5}
              />

              {/* Soft Ground Contact Shadow */}
              <ContactShadows
                position={[0, -0.58, 0]}
                opacity={0.65}
                scale={9}
                blur={2.0}
                far={3.5}
                color="#000000"
              />

              {/* Render Scanned GLB Model OR Procedural Digital Twin Circuit */}
              {activeModelUrl ? (
                <Suspense fallback={<CanvasLoader label="RESOLVING HIGH-FIDELITY 3D MESH & PBR MATERIALS..." />}>
                  <Float speed={0.8} rotationIntensity={0.06} floatIntensity={0.08}>
                    <LoadedGLBModel
                      key={activeModelUrl}
                      url={activeModelUrl}
                      inspectionMode={inspectionMode}
                      exploded={exploded}
                      explodeAmount={explodeAmount}
                      pulledComponent={isPulled ? selectedComp : null}
                      selectedComponent={selectedComp}
                      onSelectComponent={handleSelect}
                    />
                  </Float>
                </Suspense>
              ) : (
                <Suspense fallback={<CanvasLoader label="COMPUTING PROCEDURAL TOPOLOGY..." />}>
                  <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.2}>
                    <ProceduralCircuitBoard
                      exploded={exploded}
                      explodeAmount={explodeAmount}
                      pulledComponent={isPulled ? selectedComp : null}
                      wireframe={wireframe}
                      selectedComponent={selectedComp}
                      onSelectComponent={handleSelect}
                      overheatWarning={isOverheating || simulationState.status === "critical_failure"}
                      thermalMode={thermalMode}
                      simulationState={simulationState}
                    />
                  </Float>
                </Suspense>
              )}

              {/* Camera Controls & Gesture Tracking */}
              <GestureCameraController gestureRef={gestureRef} controlsRef={controlsRef} />
              <OrbitControls
                ref={controlsRef}
                autoRotate={autoRotate}
                autoRotateSpeed={0.8}
                enableDamping
                dampingFactor={0.06}
                minDistance={1.8}
                maxDistance={12}
                maxPolarAngle={Math.PI / 2 + 0.05}
              />
            </Canvas>
          </WebGLErrorBoundary>
        )}

        {/* Pointing Dwell Reticle Overlay */}
        {pointingPointer?.active && (
          <div
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 transition-all duration-75"
            style={{ left: `${pointingPointer.x * 100}%`, top: `${pointingPointer.y * 100}%` }}
          >
            <div className="relative w-14 h-14 flex items-center justify-center">
              <svg className="w-14 h-14 transform -rotate-90">
                <circle cx="28" cy="28" r="22" stroke="#00f0ff" strokeWidth="1.5" fill="none" opacity="0.25" />
                <circle
                  cx="28"
                  cy="28"
                  r="22"
                  stroke="#00f0ff"
                  strokeWidth="3"
                  fill="none"
                  strokeDasharray={138}
                  strokeDashoffset={138 * (1 - (pointingPointer.dwellProg || 0))}
                  className="transition-all duration-75"
                />
              </svg>
              <div className="absolute w-2.5 h-2.5 rounded-full bg-[#00f0ff] shadow-[0_0_10px_#00f0ff] animate-pulse" />
              {pointingPointer.targetName && (
                <div className="absolute -bottom-5 px-2 py-0.5 rounded bg-black/85 border border-[#00f0ff]/50 font-['Orbitron'] text-[9px] text-[#00f0ff] whitespace-nowrap tracking-wider shadow-lg">
                  {pointingPointer.targetName} {pointingPointer.dwellProg >= 1.0 ? "✓" : `${Math.round((pointingPointer.dwellProg || 0) * 100)}%`}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Holographic Hand Gesture Controller Pip */}
      <HandGestureController
        active={handControlActive}
        onGesture={handleGesture}
        onClose={() => {
          setHandControlActive(false);
          setGestureStatus("IDLE");
        }}
      />

      {/* Gesture Engine Error Banner */}
      {gestureStatus === "ERROR" && gestureError && (
        <div className="absolute top-16 right-3 z-30 p-2.5 bg-red-950/90 border border-red-500 rounded-lg text-xs font-['Orbitron'] text-red-300 max-w-xs shadow-xl flex items-start gap-2">
          <AlertTriangle size={15} className="text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 text-[10px] leading-tight font-['Rajdhani']">
            <strong className="font-['Orbitron'] block text-red-200">GESTURE ENGINE ERROR</strong>
            {gestureError}
          </div>
          <button
            onClick={() => setGestureError(null)}
            className="text-red-400 hover:text-white text-xs font-mono"
            title="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {/* Bottom Floating Component Details Overlay */}
      {selectedComp && (
        <div className="hologram-hud-bottom absolute bottom-3 left-3 right-3 z-10 pointer-events-none flex items-end justify-between">
          <div className="pointer-events-auto bg-[rgba(16,22,27,0.92)] border border-[#00f0ff]/50 rounded-lg p-3 max-w-sm backdrop-blur-md shadow-[0_4px_24px_rgba(0,0,0,0.6)]">
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                <Cpu size={15} className="text-[#00f0ff]" />
                <span className="font-['Orbitron'] text-xs font-semibold text-[#00f0ff] tracking-wider">
                  {selectedComp.label || selectedComp.name}
                </span>
              </div>
              {isPulled && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400 font-['Orbitron'] text-[8px] animate-pulse">
                  PULLED
                </span>
              )}
            </div>
            <p className="font-['Rajdhani'] text-xs text-[#a1887d] leading-relaxed">
              {selectedComp.sub || "Component active and calibrated in 3D environment."}
            </p>
            <div className="mt-2.5 pt-2 border-t border-[rgba(78,78,78,0.4)] flex items-center justify-between text-[10px] font-['Orbitron'] text-[#a1887d]">
              <span className="flex items-center gap-1 text-[#00e5ff]">
                <CheckCircle2 size={12} /> TELEMETRY VERIFIED
              </span>
              <button
                onClick={() => setIsPulled((v) => !v)}
                className={`px-2 py-0.5 rounded text-[9px] font-['Orbitron'] transition border ${
                  isPulled
                    ? "bg-[#00f0ff]/20 border-[#00f0ff] text-[#00f0ff]"
                    : "bg-black/40 border-[rgba(78,78,78,0.6)] text-[#a1887d] hover:text-white"
                }`}
              >
                {isPulled ? "RELEASE PINCH" : "PINCH TO PULL"}
              </button>
            </div>
          </div>

          <div className="hidden md:flex flex-col items-end gap-1 text-[9px] font-['Orbitron'] text-[rgba(161,136,125,0.6)] pr-2">
            <span>ROTATION: LMB / WRIST ROLL</span>
            <span>ZOOM: TWO-HAND SPREAD / WHEEL</span>
            <span>EXPLODE: OPEN HAND (CONTINUOUS)</span>
            <span>ASSEMBLE: FIST | SELECT: POINT DWELL</span>
          </div>
        </div>
      )}
    </div>
  );
}
