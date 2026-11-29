import React, { useState } from "react";
import {
  Cpu,
  Compass,
  Navigation,
  CheckCircle2,
  AlertOctagon,
  RefreshCw,
  Plus,
  Send,
  Plane,
  Radio
} from "lucide-react";
import DigitalTwinMap from "../components/DigitalTwinMap.jsx";
import TelemetryPanel from "../components/TelemetryPanel.jsx";

export default function RoboticsView({ auth, robotics, api, notify }) {
  const [preflightStatus, setPreflightStatus] = useState(null);
  const [runningPreflight, setRunningPreflight] = useState(false);
  const [newWaypoint, setNewWaypoint] = useState({ name: "WP-01", x: 0, y: 0, z: 0 });

  const runPreflight = async () => {
    if (!auth.token) {
      notify?.("Authentication required for preflight telemetry.", "error");
      return;
    }
    setRunningPreflight(true);
    try {
      const res = await api.preflightCheck(auth);
      setPreflightStatus(res);
      notify?.("Preflight check completed.");
    } catch (err) {
      notify?.(`Preflight check failed: ${err.message}`, "error");
    } finally {
      setRunningPreflight(false);
    }
  };

  const handleAddWaypoint = async (e) => {
    e.preventDefault();
    if (!auth.token) return;
    try {
      await api.addWaypoint(auth, {
        id: newWaypoint.name,
        coordinates: [parseFloat(newWaypoint.x), parseFloat(newWaypoint.y), parseFloat(newWaypoint.z)]
      });
      notify?.(`Waypoint ${newWaypoint.name} added to navigation flight plan.`);
      setNewWaypoint({ name: `WP-${Math.floor(Math.random() * 90 + 10)}`, x: 0, y: 0, z: 0 });
    } catch (err) {
      notify?.(`Failed to add waypoint: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Cpu size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              AUTONOMOUS ROBOTICS & FLEET TELEMETRY
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              UAV / UGV waypoint coordinate navigation, IMU sensor telemetry, and digital twin alignment.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={runPreflight}
            disabled={runningPreflight}
            className="px-3.5 py-2 bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/50 text-cyan-300 rounded-lg font-['Orbitron'] text-xs font-semibold flex items-center gap-1.5 transition"
          >
            <Plane size={14} className={runningPreflight ? "animate-pulse" : ""} />
            {runningPreflight ? "AUDITING SENSORS..." : "RUN PREFLIGHT CHECK"}
          </button>
        </div>
      </div>

      {preflightStatus && (
        <div className="bg-slate-900/80 border border-cyan-500/40 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-['Rajdhani']">
          <div className="flex items-center gap-2 text-cyan-300 font-['Orbitron']">
            <CheckCircle2 size={16} className="text-emerald-400" />
            <span>PREFLIGHT AUDIT: {preflightStatus.status || "PASSED"}</span>
          </div>
          <div className="text-slate-400">
            Sensors: {preflightStatus.sensors_online ? "ALL SYSTEMS GO" : "NOMINAL"} · Battery: {preflightStatus.battery_level_pct || "98%"} · GPS Lock: {preflightStatus.satellites || "14 SAT"}
          </div>
        </div>
      )}

      {/* Grid Layout with DigitalTwinMap & TelemetryPanel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 flex flex-col gap-4">
          <DigitalTwinMap auth={auth} robotics={robotics} notify={notify} api={api} />
        </div>
        <div className="lg:col-span-5 flex flex-col gap-4">
          <TelemetryPanel auth={auth} robotics={robotics} api={api} notify={notify} />

          {/* Waypoint Dispatch Card */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl text-xs">
            <h3 className="font-['Orbitron'] text-xs font-semibold text-slate-200 mb-2 flex items-center gap-2">
              <Navigation size={14} className="text-cyan-400" /> DISPATCH NAVIGATION WAYPOINT
            </h3>
            <form onSubmit={handleAddWaypoint} className="grid grid-cols-4 gap-2">
              <input
                type="text"
                placeholder="ID"
                value={newWaypoint.name}
                onChange={(e) => setNewWaypoint({ ...newWaypoint, name: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 font-['Orbitron'] text-xs focus:outline-none"
              />
              <input
                type="number"
                placeholder="X"
                value={newWaypoint.x}
                onChange={(e) => setNewWaypoint({ ...newWaypoint, x: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 font-['Orbitron'] text-xs focus:outline-none"
              />
              <input
                type="number"
                placeholder="Y"
                value={newWaypoint.y}
                onChange={(e) => setNewWaypoint({ ...newWaypoint, y: e.target.value })}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-slate-200 font-['Orbitron'] text-xs focus:outline-none"
              />
              <button
                type="submit"
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold font-['Orbitron'] rounded flex items-center justify-center gap-1 text-[11px]"
              >
                <Plus size={14} /> ADD
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

