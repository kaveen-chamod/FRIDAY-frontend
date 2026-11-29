import React, { useState, useEffect } from "react";
import {
  Lock,
  Heart,
  UserCheck,
  ShieldAlert,
  RotateCcw,
  RefreshCw,
  Clock,
  Key,
  Shield,
  Plus,
  ShieldCheck,
  AlertTriangle
} from "lucide-react";

export default function SuccessionView({ auth, api, notify, onOpenAuth }) {
  const [status, setStatus] = useState(null);
  const [loading, setLoading] = useState(false);
  const [heartbeatActive, setHeartbeatActive] = useState(false);
  const [unauthorized, setUnauthorized] = useState(false);

  // Successor enrollment form
  const [newSuccessor, setNewSuccessor] = useState({ name: "", role: "DEPUTY", contact: "" });
  const [claimKey, setClaimKey] = useState("");

  const isMasterAuthorized = Boolean(
    auth?.token && auth?.masterPassphrase && (auth?.role === "MASTER" || auth?.isMaster)
  );

  const fetchSuccession = async () => {
    if (!auth?.token || !auth?.masterPassphrase) {
      setUnauthorized(true);
      return;
    }
    setLoading(true);
    try {
      const res = await api.getSuccessionStatus(auth);
      setStatus(res);
      setUnauthorized(false);
    } catch (err) {
      if (err?.status === 403 || err?.status === 401) {
        setUnauthorized(true);
      } else {
        notify?.(`Succession status query failed: ${err.message}`, "error");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isMasterAuthorized) {
      setUnauthorized(true);
      setStatus(null);
      return;
    }
    setUnauthorized(false);
    fetchSuccession();
    const interval = setInterval(fetchSuccession, 15000);
    return () => clearInterval(interval);
  }, [auth?.token, auth?.masterPassphrase, auth?.role, isMasterAuthorized]);

  const handleSendHeartbeat = async () => {
    setHeartbeatActive(true);
    try {
      await api.sendSuccessionHeartbeat(auth);
      notify?.("Master operator heartbeat sent. Succession timer reset.");
      fetchSuccession();
    } catch (err) {
      notify?.(`Heartbeat error: ${err.message}`, "error");
    } finally {
      setHeartbeatActive(false);
    }
  };

  const handleEnrollSuccessor = async (e) => {
    e.preventDefault();
    if (!newSuccessor.name) return;
    try {
      await api.enrollSuccessor(auth, newSuccessor);
      notify?.(`Successor '${newSuccessor.name}' registered.`);
      setNewSuccessor({ name: "", role: "DEPUTY", contact: "" });
      fetchSuccession();
    } catch (err) {
      notify?.(`Failed to enroll successor: ${err.message}`, "error");
    }
  };

  const handleClaimSuccession = async (e) => {
    e.preventDefault();
    if (!claimKey) return;
    try {
      await api.claimSuccession(auth, { emergency_key: claimKey });
      notify?.("Succession claimed. Access rights elevated to primary controller.");
      setClaimKey("");
      fetchSuccession();
    } catch (err) {
      notify?.(`Claim failed: ${err.message}`, "error");
    }
  };

  const handleMasterReclaim = async () => {
    try {
      await api.reclaimSuccession(auth, { master_passphrase: auth.masterPassphrase });
      notify?.("Primary Master successfully reclaimed absolute authority.");
      fetchSuccession();
    } catch (err) {
      notify?.(`Reclaim error: ${err.message}`, "error");
    }
  };

  if (unauthorized || !isMasterAuthorized) {
    return (
      <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
        {/* Top Banner Restricted */}
        <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Lock size={22} />
            </div>
            <div>
              <h1 className="text-lg font-bold font-['Orbitron'] text-white">
                AUTONOMOUS SUCCESSION & FAILOVER GATE
              </h1>
              <p className="text-xs text-slate-400 font-['Rajdhani']">
                Dead-man's switch heartbeat, cryptographic emergency failover, and heir command protocol.
              </p>
            </div>
          </div>
          <div className="px-3 py-1 rounded bg-rose-500/10 border border-rose-500/30 text-rose-400 font-['Orbitron'] text-[11px] font-bold">
            RESTRICTED · 403 FORBIDDEN
          </div>
        </div>

        {/* Lock Screen Terminal */}
        <div className="bg-slate-900/70 border border-rose-900/40 rounded-xl p-8 sm:p-12 shadow-2xl flex flex-col items-center text-center max-w-2xl mx-auto my-8">
          <div className="w-16 h-16 rounded-2xl bg-rose-500/10 border border-rose-500/40 flex items-center justify-center text-rose-400 mb-6 shadow-[0_0_25px_rgba(244,63,94,0.2)]">
            <ShieldAlert size={36} />
          </div>

          <h2 className="text-lg sm:text-xl font-bold font-['Orbitron'] text-white tracking-wider mb-2">
            MASTER OPERATOR CLEARANCE REQUIRED
          </h2>

          <p className="text-xs sm:text-sm text-slate-400 font-['Rajdhani'] max-w-lg mb-6 leading-relaxed">
            The Autonomous Succession & Failover Gate contains critical cryptographic dead-man's switch triggers, emergency heir escalation protocols, and root authority reclamation switches.
            Access is strictly gated by the Master Passphrase Gate.
          </p>

          <div className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 mb-6 text-left flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-['Rajdhani']">
            <div>
              <span className="text-[10px] font-['Orbitron'] text-slate-500 block">CURRENT SESSION ROLE</span>
              <span className="font-mono text-cyan-400 font-bold uppercase">{auth?.role || "GUEST"}</span>
            </div>
            <div>
              <span className="text-[10px] font-['Orbitron'] text-slate-500 block">AUTHENTICATION STATE</span>
              <span className="font-mono text-amber-400">UNAUTHORIZED (LOCKED)</span>
            </div>
            <div>
              <span className="text-[10px] font-['Orbitron'] text-slate-500 block">BACKGROUND POLLING</span>
              <span className="font-mono text-emerald-400">SUPPRESSED</span>
            </div>
          </div>

          <button
            onClick={() => onOpenAuth?.()}
            className="px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-['Orbitron'] text-xs font-bold rounded-lg flex items-center gap-2 shadow-lg transition active:scale-95"
          >
            <Key size={16} />
            AUTHENTICATE AS MASTER
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Lock size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              AUTONOMOUS SUCCESSION & FAILOVER GATE
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Dead-man's switch heartbeat, cryptographic emergency failover, and heir command protocol.
            </p>
          </div>
        </div>

        <button
          onClick={handleSendHeartbeat}
          disabled={heartbeatActive}
          className="px-4 py-2 bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white font-['Orbitron'] text-xs font-bold rounded-lg flex items-center gap-2 shadow-lg transition active:scale-95"
        >
          <Heart size={14} className={heartbeatActive ? "animate-ping" : ""} />
          SEND OPERATOR HEARTBEAT
        </button>
      </div>

      {/* Grid Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Heartbeat Timer & Succession Status */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <h3 className="text-xs font-bold font-['Orbitron'] text-cyan-400 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Clock size={15} /> HEARTBEAT MONITOR
            </h3>

            <div className="space-y-4 text-xs font-['Rajdhani']">
              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-['Orbitron'] text-slate-400 block">SUCCESSION STATE</span>
                  <span className="text-sm font-bold font-['Orbitron'] text-emerald-400 mt-0.5 block">
                    {status?.status || "HEALTHY · ACTIVE"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Shield size={20} />
                </div>
              </div>

              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-['Orbitron'] text-slate-400 block">LAST HEARTBEAT</span>
                  <span className="font-mono text-slate-200 mt-0.5 block">
                    {status?.last_heartbeat ? new Date(status.last_heartbeat).toLocaleTimeString() : "Just now"}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-['Orbitron'] text-slate-400 block">TIMEOUT GATE</span>
                  <span className="font-mono text-cyan-300 mt-0.5 block">
                    {status?.timeout_seconds ? `${status.timeout_seconds}s` : "86400s (24h)"}
                  </span>
                </div>
              </div>

              {status?.status === "SUCCESSION_TRIGGERED" && (
                <div className="p-3.5 rounded-lg bg-red-950/40 border border-red-500 text-red-300">
                  <div className="font-['Orbitron'] font-bold flex items-center gap-2 mb-1">
                    <ShieldAlert size={16} /> EMERGENCY SUCCESSION ACTIVE
                  </div>
                  <p className="mb-3 text-[11px]">Primary operator unreachable. Designated deputy holds authority.</p>
                  <button
                    onClick={handleMasterReclaim}
                    className="w-full py-2 bg-red-500 hover:bg-red-600 text-slate-950 font-bold font-['Orbitron'] text-xs rounded"
                  >
                    RECLAIM PRIMARY MASTER AUTHORITY
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Emergency Key Claim Form */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <h3 className="text-xs font-bold font-['Orbitron'] text-slate-200 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Key size={15} className="text-amber-400" /> CLAIM EMERGENCY SUCCESSION
            </h3>
            <form onSubmit={handleClaimSuccession} className="space-y-3 text-xs font-['Rajdhani']">
              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  EMERGENCY CLAIM KEY / SECRET
                </label>
                <input
                  type="password"
                  placeholder="Enter cryptographic claim key"
                  value={claimKey}
                  onChange={(e) => setClaimKey(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-mono text-xs focus:outline-none focus:border-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={!claimKey}
                className="w-full py-2 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500 text-amber-300 font-['Orbitron'] text-xs font-semibold rounded-lg transition"
              >
                ASSERT SUCCESSION RIGHTS
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Successor Register */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 flex items-center gap-2">
                <UserCheck size={15} /> DESIGNATED SUCCESSORS
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">HIERARCHY</span>
            </div>

            {/* Enroll New Successor Form */}
            <form onSubmit={handleEnrollSuccessor} className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-4 p-3 rounded-lg bg-slate-950/60 border border-slate-800">
              <input
                type="text"
                placeholder="Name / Identity"
                value={newSuccessor.name}
                onChange={(e) => setNewSuccessor({ ...newSuccessor, name: e.target.value })}
                className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-white font-['Rajdhani'] focus:outline-none"
              />
              <select
                value={newSuccessor.role}
                onChange={(e) => setNewSuccessor({ ...newSuccessor, role: e.target.value })}
                className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-xs text-slate-300 font-['Orbitron']"
              >
                <option value="DEPUTY">Deputy Controller</option>
                <option value="AUDITOR">Security Auditor</option>
                <option value="READ_ONLY">Failover Observer</option>
              </select>
              <button
                type="submit"
                className="bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold font-['Orbitron'] rounded text-xs flex items-center justify-center gap-1 transition"
              >
                <Plus size={14} /> ENROLL
              </button>
            </form>

            {/* List */}
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {(status?.successors || []).map((s, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-['Orbitron'] font-semibold text-white block">{s.name}</span>
                    <span className="text-[10px] font-['Rajdhani'] text-slate-400">Role: {s.role || "DEPUTY"}</span>
                  </div>
                  <span className="text-[10px] font-['Orbitron'] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                    AUTHORIZED
                  </span>
                </div>
              ))}
              {(!status?.successors || status.successors.length === 0) && (
                <div className="py-8 text-center text-xs font-['Rajdhani'] text-slate-500">
                  No deputy successors designated. Register an emergency heir above.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
