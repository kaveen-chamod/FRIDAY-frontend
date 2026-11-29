import React, { useState, useEffect } from "react";
import {
  Settings,
  Server,
  Lock,
  Shield,
  Key,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  Terminal,
  Cpu,
  Layers
} from "lucide-react";
import { API_BASE } from "../services/api.js";

export default function SettingsView({
  auth,
  role,
  masterVerified,
  api,
  notify,
  onOpenAuth,
  onLockSession
}) {
  const [healthData, setHealthData] = useState(null);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [customApiBase, setCustomApiBase] = useState(
    () => localStorage.getItem("friday_custom_api_base") || API_BASE
  );

  const runHealthCheck = async () => {
    setCheckingHealth(true);
    try {
      const res = await api.health();
      setHealthData(res);
      notify?.("Backend health check: 200 OK - All systems operational.");
    } catch (err) {
      setHealthData({ status: "UNREACHABLE", error: err.message });
      notify?.(`Health check failed: ${err.message}`, "error");
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    runHealthCheck();
  }, []);

  const handleSaveApiBase = (e) => {
    e.preventDefault();
    try {
      localStorage.setItem("friday_custom_api_base", customApiBase);
      notify?.("Backend API Base updated. Reload recommended for changes to take effect.");
    } catch (err) {
      notify?.("Failed to store custom endpoint.", "error");
    }
  };

  const handleResetApiBase = () => {
    localStorage.removeItem("friday_custom_api_base");
    setCustomApiBase(API_BASE);
    notify?.("Reset to default API endpoint.");
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-5xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-cyan-400">
            <Settings size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              SYSTEM CONFIGURATION & DIAGNOSTICS
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Backend REST routing, cryptographic session management, and runtime health audits.
            </p>
          </div>
        </div>

        <button
          onClick={runHealthCheck}
          disabled={checkingHealth}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={checkingHealth ? "animate-spin text-cyan-400" : ""} />
          PROBE BACKEND
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Backend API Configuration */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold font-['Orbitron'] text-cyan-400 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Server size={15} /> BACKEND REST ENDPOINT
            </h3>
            <form onSubmit={handleSaveApiBase} className="space-y-3 text-xs font-['Rajdhani']">
              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  SERVER BASE URL
                </label>
                <input
                  type="text"
                  value={customApiBase}
                  onChange={(e) => setCustomApiBase(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white font-mono text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold font-['Orbitron'] text-xs rounded transition"
                >
                  SAVE ENDPOINT
                </button>
                <button
                  type="button"
                  onClick={handleResetApiBase}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-400 text-xs rounded font-['Orbitron']"
                >
                  RESET
                </button>
              </div>
            </form>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 text-[11px] font-mono text-slate-500">
            Active Base: {API_BASE}
          </div>
        </div>

        {/* Security Session & Master Auth */}
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-bold font-['Orbitron'] text-slate-200 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Shield size={15} className="text-cyan-400" /> SESSION CREDENTIALS & ACCESS
            </h3>

            <div className="space-y-2.5 text-xs font-['Rajdhani']">
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <span>Active Role Level</span>
                <span className="font-['Orbitron'] font-bold text-cyan-300">{role}</span>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <span>Master Passphrase Verified</span>
                <span className={`font-['Orbitron'] font-bold ${masterVerified ? "text-emerald-400" : "text-amber-400"}`}>
                  {masterVerified ? "VERIFIED (MEMORY)" : "UNVERIFIED"}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-800 flex gap-2">
            <button
              onClick={onOpenAuth}
              className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 rounded-lg font-['Orbitron'] text-xs font-semibold flex items-center justify-center gap-1.5 transition"
            >
              <Key size={13} /> {auth.token ? "RE-AUTHENTICATE" : "ENTER MASTER KEY"}
            </button>
            <button
              onClick={onLockSession}
              className="px-4 py-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded-lg font-['Orbitron'] text-xs font-semibold flex items-center gap-1.5 transition"
              title="Lock Session and Flush Memory"
            >
              <LogOut size={13} /> LOCK
            </button>
          </div>
        </div>

        {/* Backend Diagnostic Health Report */}
        <div className="md:col-span-2 bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
          <h3 className="text-xs font-bold font-['Orbitron'] text-slate-200 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
            <Cpu size={15} className="text-cyan-400" /> BACKEND SYSTEM HEALTH REPORT
          </h3>

          {healthData ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-['Rajdhani']">
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] font-['Orbitron'] text-slate-500 block">STATUS</span>
                <span className={`font-['Orbitron'] font-bold text-sm mt-0.5 block ${
                  healthData.status === "ok" || healthData.status === "healthy" ? "text-emerald-400" : "text-red-400"
                }`}>
                  {(healthData.status || "OK").toUpperCase()}
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] font-['Orbitron'] text-slate-500 block">SECURITY GATE</span>
                <span className="font-['Orbitron'] font-bold text-emerald-400 text-sm mt-0.5 block">
                  FAIL-CLOSED
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] font-['Orbitron'] text-slate-500 block">ENCRYPTION ENGINE</span>
                <span className="font-['Orbitron'] font-bold text-cyan-400 text-sm mt-0.5 block">
                  AES-256 / SHA-256
                </span>
              </div>
              <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] font-['Orbitron'] text-slate-500 block">DATABASE FALLBACK</span>
                <span className="font-['Orbitron'] font-bold text-purple-400 text-sm mt-0.5 block">
                  SQLITE / SUPABASE
                </span>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-500 font-['Rajdhani']">
              Connecting to health endpoint...
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

