import React, { useState, useEffect } from "react";
import {
  Shield,
  AlertTriangle,
  Radio,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Lock,
  Eye,
  Activity,
  FileText
} from "lucide-react";
import CyberDefenseRadar from "../components/CyberDefenseRadar.jsx";

export default function DefenseView({ auth, authorized, api, notify }) {
  const [threats, setThreats] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchDefenseData = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const [threatsRes, incidentsRes, assetsRes] = await Promise.allSettled([
        api.getActiveThreats(auth),
        api.getIncidents(auth),
        api.getDefenseAssets(auth)
      ]);

      if (threatsRes.status === "fulfilled") {
        const val = threatsRes.value;
        setThreats(Array.isArray(val) ? val : (val?.recent_threats || val?.threats || []));
      }
      if (incidentsRes.status === "fulfilled") {
        const val = incidentsRes.value;
        setIncidents(Array.isArray(val) ? val : (val?.incidents || []));
      }
      if (assetsRes.status === "fulfilled") {
        const val = assetsRes.value;
        setAssets(Array.isArray(val) ? val : (val?.assets || []));
      }
    } catch (err) {
      // Silent error handle
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDefenseData();
    const timer = setInterval(fetchDefenseData, 12000);
    return () => clearInterval(timer);
  }, [auth]);

  const handleMitigate = async (threatId) => {
    if (!authorized || !auth.masterPassphrase) {
      notify?.("Master authentication and passphrase required to execute threat mitigation.", "error");
      return;
    }
    try {
      await api.mitigateThreat(auth, {
        targetAsset: "peripheral_network",
        action: "block",
        indicator: threatId || "threat_indicator",
        masterPassphrase: auth.masterPassphrase
      });
      notify?.(`Threat ${threatId} neutralized.`);
      fetchDefenseData();
    } catch (err) {
      notify?.(`Mitigation failed: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-center text-red-400">
            <Shield size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              CYBER DEFENSE & NETWORK SECURITY GRID
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Anomaly detection, active threat mitigation, peripheral asset protection, and zero-trust verification.
            </p>
          </div>
        </div>

        <button
          onClick={fetchDefenseData}
          disabled={loading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={loading ? "animate-spin text-cyan-400" : ""} />
          SCAN NETWORK
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Cyber Defense Radar */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <CyberDefenseRadar auth={auth} authorized={authorized} api={api} />
        </div>

        {/* Right Column: Threats & Incident Log */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Active Threats List */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-red-400 flex items-center gap-2">
                <AlertTriangle size={15} /> ACTIVE SECURITY THREATS ({threats.length})
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">REAL-TIME IDS</span>
            </div>

            <div className="flex flex-col gap-2.5 max-h-[280px] overflow-y-auto pr-1">
              {threats.map((threat, idx) => (
                <div
                  key={threat.id || idx}
                  className="p-3 rounded-lg bg-red-950/20 border border-red-500/40 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-['Orbitron'] font-semibold text-red-300 flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-red-400 animate-ping" />
                      {threat.title || threat.type || "Suspicious Probe Detected"}
                    </div>
                    <div className="text-[11px] font-['Rajdhani'] text-slate-400 mt-0.5">
                      Source: {threat.source_ip || threat.target || "192.168.1.104"} · Severity: {threat.severity || "HIGH"}
                    </div>
                  </div>

                  <button
                    onClick={() => handleMitigate(threat.id || "threat-01")}
                    className="px-2.5 py-1 bg-red-500 hover:bg-red-600 text-slate-950 font-bold font-['Orbitron'] text-[10px] rounded transition"
                  >
                    MITIGATE
                  </button>
                </div>
              ))}

              {threats.length === 0 && (
                <div className="py-8 text-center text-xs font-['Rajdhani'] text-slate-500 flex flex-col items-center justify-center">
                  <CheckCircle2 size={24} className="text-emerald-500 mb-2" />
                  <span>No active network or hardware intrusions detected.</span>
                </div>
              )}
            </div>
          </div>

          {/* Incident Reports Log */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl flex-1">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-slate-300 flex items-center gap-2">
                <FileText size={15} className="text-cyan-400" /> DEFENSE AUDIT AUDIT LOG
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">IMMUTABLE</span>
            </div>

            <div className="flex flex-col gap-2 max-h-[220px] overflow-y-auto text-xs font-['Rajdhani'] text-slate-400 pr-1">
              {incidents.slice(0, 5).map((inc, i) => (
                <div key={i} className="p-2 rounded bg-slate-950/40 border border-slate-800 flex justify-between">
                  <span>{inc.summary || inc.message || "Firewall rule evaluated"}</span>
                  <span className="text-[10px] font-['Orbitron'] text-slate-500">{inc.timestamp || "RECENT"}</span>
                </div>
              ))}
              {incidents.length === 0 && (
                <div className="py-4 text-center text-slate-600">No security incidents on record.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

