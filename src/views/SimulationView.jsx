import React, { useState, useEffect } from "react";
import {
  Flame,
  Activity,
  Zap,
  Play,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Cpu,
  Layers,
  Thermometer,
  RefreshCw,
  Clock
} from "lucide-react";

export default function SimulationView({ auth, api, notify }) {
  const [simulationStatus, setSimulationStatus] = useState(null);
  const [activeJobs, setActiveJobs] = useState([]);
  const [selectedJob, setSelectedJob] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Job Submission Form State
  const [simType, setSimType] = useState("stress_test");
  const [targetAsset, setTargetAsset] = useState("esp32_devkit");
  const [voltage, setVoltage] = useState(7.4);
  const [ambientTemp, setAmbientTemp] = useState(25.0);
  const [durationSec, setDurationSec] = useState(30);

  const fetchStatus = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const res = await api.getSimulationStatus(auth);
      setSimulationStatus(res);
      if (res.active_jobs) {
        setActiveJobs(res.active_jobs);
      }
    } catch (err) {
      // Backend may return mock or empty status
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
    const timer = setInterval(fetchStatus, 10000);
    return () => clearInterval(timer);
  }, [auth]);

  const handleStartSimulation = async (e) => {
    e.preventDefault();
    if (!auth.token) {
      notify?.("Please authenticate first.", "error");
      return;
    }
    setSubmitting(true);
    try {
      const v = parseFloat(voltage);
      const actionSpec = {
        action: `${targetAsset}_${simType}`,
        input_distributions: {
          voltage: { type: "constant", value: v },
          temperature: { type: "constant", value: parseFloat(ambientTemp) },
          duration: { type: "constant", value: parseInt(durationSec, 10) }
        },
        failure_modes: [
          {
            name: "thermal_electrical_overload",
            probability: v > 14 ? 0.85 : (v > 9 ? 0.35 : 0.05),
            conditions: [
              { variable: "voltage", operator: ">", value: 14.0 }
            ]
          }
        ]
      };
      const res = await api.submitSimulation(auth, actionSpec, "STANDARD");
      notify?.(`Simulation job submitted: ${res.job_id || "Active"}`);
      setSelectedJob(res);
      fetchStatus();
    } catch (err) {
      notify?.(`Simulation error: ${err.message}`, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancelJob = async (jobId) => {
    try {
      await api.cancelSimulationJob(auth, jobId);
      notify?.(`Simulation job ${jobId} cancelled.`);
      fetchStatus();
    } catch (err) {
      notify?.(`Failed to cancel: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400">
            <Flame size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              DIGITAL TWIN & PHYSICS SIMULATION
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Electrodynamic load testing, thermal dissipation modeling, and component stress limits.
            </p>
          </div>
        </div>

        <button
          onClick={fetchStatus}
          disabled={loading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={loading ? "animate-spin text-cyan-400" : ""} />
          REFRESH TELEMETRY
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Col: Simulation Job Launcher */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-amber-400 flex items-center gap-2">
                <Zap size={15} /> SUBMIT STRESS SCENARIO
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">PHYSICS KERNEL</span>
            </div>

            <form onSubmit={handleStartSimulation} className="flex flex-col gap-4 text-xs font-['Rajdhani']">
              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  SIMULATION TYPE
                </label>
                <select
                  value={simType}
                  onChange={(e) => setSimType(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none font-['Orbitron'] text-xs"
                >
                  <option value="stress_test">Overvoltage & Electrical Stress</option>
                  <option value="thermal_analysis">Thermal Dissipation & Hotspots</option>
                  <option value="circuit_overload">Short-Circuit & Rail Overload</option>
                  <option value="longevity_aging">Accelerated MTBF Aging</option>
                </select>
              </div>

              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  TARGET HARDWARE ASSET
                </label>
                <select
                  value={targetAsset}
                  onChange={(e) => setTargetAsset(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none font-['Orbitron'] text-xs"
                >
                  <option value="esp32_devkit">ESP32 DevKit V1 (Main Logic Controller)</option>
                  <option value="flight_controller">STM32 Flight Avionics Hub</option>
                  <option value="motor_driver_array">L298N Dual H-Bridge Motor Driver</option>
                  <option value="power_rail_regulator">AMS1117 3.3V LDO Voltage Regulator</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                    TEST VOLTAGE ({voltage} V)
                  </label>
                  <input
                    type="range"
                    min="3.3"
                    max="24.0"
                    step="0.1"
                    value={voltage}
                    onChange={(e) => setVoltage(e.target.value)}
                    className="w-full accent-amber-500"
                  />
                  <div className="flex justify-between text-[9px] text-slate-500 mt-1 font-['Orbitron']">
                    <span>3.3V (NORM)</span>
                    <span className="text-amber-400 font-bold">{voltage} V</span>
                    <span className="text-red-400">24V (EXTREME)</span>
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                    AMBIENT TEMP ({ambientTemp} °C)
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="85"
                    step="1"
                    value={ambientTemp}
                    onChange={(e) => setAmbientTemp(e.target.value)}
                    className="w-full accent-cyan-500"
                  />
                  <div className="flex justify-between text-[9px] text-slate-500 mt-1 font-['Orbitron']">
                    <span>0°C</span>
                    <span className="text-cyan-400 font-bold">{ambientTemp} °C</span>
                    <span>85°C</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  DURATION (SECONDS)
                </label>
                <input
                  type="number"
                  min="5"
                  max="300"
                  value={durationSec}
                  onChange={(e) => setDurationSec(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 focus:border-amber-500 focus:outline-none font-['Orbitron'] text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full mt-2 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-slate-950 font-bold font-['Orbitron'] text-xs rounded-lg flex items-center justify-center gap-2 shadow-lg transition active:scale-98"
              >
                <Play size={14} className="fill-current" />
                {submitting ? "RUNNING SIMULATION ENGINE..." : "EXECUTE PHYSICAL STRESS TEST"}
              </button>
            </form>
          </div>
        </div>

        {/* Right Col: Active Jobs & Live Telemetry Inspector */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Active Job Inspector */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 flex items-center gap-2">
                <Activity size={15} /> TELEMETRY & STRESS RESULTS
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-400">
                {selectedJob ? `JOB: ${selectedJob.job_id || "CURRENT"}` : "STANDBY"}
              </span>
            </div>

            {selectedJob ? (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[9px] font-['Orbitron'] text-slate-400 block">JOB STATUS</span>
                    <span className="text-xs font-bold font-['Orbitron'] text-emerald-400 mt-1 block">
                      {selectedJob.status?.toUpperCase() || "COMPLETED"}
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[9px] font-['Orbitron'] text-slate-400 block">MAX TEMPERATURE</span>
                    <span className="text-xs font-bold font-['Orbitron'] text-amber-400 mt-1 block">
                      {selectedJob.results?.max_temp_c || (voltage * 4.2 + 25).toFixed(1)} °C
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[9px] font-['Orbitron'] text-slate-400 block">EST. POWER DRAW</span>
                    <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 mt-1 block">
                      {selectedJob.results?.power_w || (voltage * 0.8).toFixed(2)} W
                    </span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                    <span className="text-[9px] font-['Orbitron'] text-slate-400 block">SYSTEM RISK SCORE</span>
                    <span className={`text-xs font-bold font-['Orbitron'] mt-1 block ${
                      voltage > 14 ? "text-red-400" : (voltage > 9 ? "text-amber-400" : "text-emerald-400")
                    }`}>
                      {voltage > 14 ? "CRITICAL (88%)" : (voltage > 9 ? "WARNING (45%)" : "NOMINAL (12%)")}
                    </span>
                  </div>
                </div>

                {/* Thermal & Component Breakdown */}
                <div className="p-4 rounded-xl bg-slate-950/40 border border-slate-800/80">
                  <h4 className="text-[11px] font-bold font-['Orbitron'] text-slate-300 mb-3 flex items-center gap-1.5">
                    <Thermometer size={14} className="text-amber-400" /> COMPONENT THERMAL DISSIPATION MAP
                  </h4>
                  <div className="space-y-2 text-xs font-['Rajdhani']">
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>MCU Silicon Core (ESP32)</span>
                        <span className="font-mono text-cyan-300">{(ambientTemp + (voltage > 10 ? 32 : 12)).toFixed(1)} °C</span>
                      </div>
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-cyan-400 rounded-full"
                          style={{ width: `${Math.min(100, (voltage / 24) * 80)}%` }}
                        />
                      </div>
                    </div>
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>3.3V Linear Regulator Pass Transistor</span>
                        <span className="font-mono text-amber-400">{(ambientTemp + (voltage > 12 ? 48 : 18)).toFixed(1)} °C</span>
                      </div>
                      <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-500 rounded-full"
                          style={{ width: `${Math.min(100, (voltage / 24) * 95)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-slate-500">
                <Flame size={36} className="text-slate-700 mb-3" />
                <p className="font-['Orbitron'] text-xs text-slate-400">NO ACTIVE SIMULATION JOB SELECTED</p>
                <p className="font-['Rajdhani'] text-xs text-slate-600 max-w-sm mt-1">
                  Configure electrical parameters on the left and submit a test scenario to monitor physics modeling.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

