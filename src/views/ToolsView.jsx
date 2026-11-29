import React, { useState, useEffect } from "react";
import {
  Terminal,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Lock,
  RotateCcw,
  RefreshCw,
  Plus,
  Play,
  Search,
  Box,
  FileCode
} from "lucide-react";

export default function ToolsView({ auth, api, notify, onOpenAuth }) {
  const [manifest, setManifest] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedTool, setSelectedTool] = useState(null);
  const [deployPassphrase, setDeployPassphrase] = useState("");
  const [showDeployModal, setShowDeployModal] = useState(false);

  const fetchTools = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const res = await api.getToolManifest(auth);
      if (Array.isArray(res)) {
        setManifest(res);
      } else if (res && res.tools) {
        setManifest(res.tools);
        setProposals(res.proposals || []);
      }
    } catch (err) {
      // Handle gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTools();
  }, [auth]);

  const handleQuarantine = async (toolName) => {
    if (!auth.masterPassphrase) {
      notify?.("Master Passphrase is required to quarantine tools.", "error");
      onOpenAuth?.();
      return;
    }
    try {
      await api.quarantineTool(auth, toolName, "Operator security quarantine", auth.masterPassphrase);
      notify?.(`Tool '${toolName}' placed in quarantine.`);
      fetchTools();
    } catch (err) {
      notify?.(`Quarantine failed: ${err.message}`, "error");
    }
  };

  const handleRollback = async (toolName) => {
    if (!auth.masterPassphrase) {
      notify?.("Master Passphrase is required to rollback tools.", "error");
      onOpenAuth?.();
      return;
    }
    try {
      await api.rollbackTool(auth, toolName, "staged", auth.masterPassphrase);
      notify?.(`Tool '${toolName}' rolled back to previous version.`);
      fetchTools();
    } catch (err) {
      notify?.(`Rollback failed: ${err.message}`, "error");
    }
  };

  const handleDeployProposal = async (e) => {
    e.preventDefault();
    if (!selectedTool) return;
    const pass = deployPassphrase || auth.masterPassphrase;
    if (!pass) {
      notify?.("Master Passphrase is required to deploy autonomous tools.", "error");
      onOpenAuth?.();
      return;
    }
    try {
      await api.deployToolProposal(auth, selectedTool.name, pass);
      notify?.(`Tool '${selectedTool.name}' deployed successfully!`);
      setShowDeployModal(false);
      setDeployPassphrase("");
      setSelectedTool(null);
      fetchTools();
    } catch (err) {
      notify?.(`Deployment failed: ${err.message}`, "error");
    }
  };

  const filteredTools = manifest.filter((t) =>
    (t.name || "").toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.description || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Terminal size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              TOOL & PLUGIN SANDBOX GRID
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Dynamic tool generation, staging isolation, master authorization gate, and quarantine controls.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchTools}
            disabled={loading}
            className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
          >
            <RefreshCw size={13} className={loading ? "animate-spin text-cyan-400" : ""} />
            REFRESH MANIFEST
          </button>
        </div>
      </div>

      {/* Search & Stats Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 rounded-xl p-3">
        <div className="relative flex-1 max-w-md">
          <Search size={14} className="absolute left-3 top-3 text-slate-500" />
          <input
            type="text"
            placeholder="Search installed tools and plugins..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 font-['Rajdhani'] focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex items-center gap-4 text-xs font-['Orbitron'] text-slate-400 px-2">
          <span>ACTIVE: <b className="text-emerald-400">{manifest.filter(t => !t.quarantined).length}</b></span>
          <span>QUARANTINED: <b className="text-red-400">{manifest.filter(t => t.quarantined).length}</b></span>
          <span>PROPOSALS: <b className="text-amber-400">{proposals.length}</b></span>
        </div>
      </div>

      {/* Tools Manifest Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredTools.map((tool, idx) => {
          const isQuarantined = Boolean(tool.quarantined || tool.status === "quarantined");

          return (
            <div
              key={tool.name || idx}
              className={`p-4 rounded-xl border flex flex-col justify-between transition shadow-lg ${
                isQuarantined
                  ? "bg-red-950/20 border-red-500/40"
                  : "bg-slate-900/70 border-slate-800 hover:border-cyan-500/40"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className={`text-[10px] font-['Orbitron'] px-2 py-0.5 rounded font-semibold ${
                    isQuarantined
                      ? "bg-red-500/20 text-red-400 border border-red-500/40"
                      : "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40"
                  }`}>
                    {isQuarantined ? "QUARANTINED" : "ACTIVE"}
                  </span>
                  <span className="text-[10px] font-mono text-slate-500">{tool.version || "v1.0"}</span>
                </div>

                <h3 className="font-['Orbitron'] text-sm font-semibold text-white tracking-wider flex items-center gap-2">
                  <FileCode size={15} className="text-cyan-400" />
                  {tool.name}
                </h3>
                <p className="font-['Rajdhani'] text-xs text-slate-400 mt-1.5 leading-relaxed">
                  {tool.description || "System action wrapper with sandboxed execution."}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                {isQuarantined ? (
                  <button
                    onClick={() => handleRollback(tool.name)}
                    className="flex-1 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded font-['Orbitron'] text-[10px] flex items-center justify-center gap-1 transition"
                  >
                    <RotateCcw size={12} /> RESTORE / ROLLBACK
                  </button>
                ) : (
                  <button
                    onClick={() => handleQuarantine(tool.name)}
                    className="flex-1 py-1.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 rounded font-['Orbitron'] text-[10px] flex items-center justify-center gap-1 transition"
                  >
                    <AlertTriangle size={12} /> QUARANTINE
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredTools.length === 0 && (
          <div className="col-span-full py-12 text-center text-xs font-['Rajdhani'] text-slate-500">
            No tools matching your query. Check connection or refresh manifest.
          </div>
        )}
      </div>

      {/* Deploy Tool Proposal Modal */}
      {showDeployModal && selectedTool && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-cyan-500/60 rounded-xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="font-['Orbitron'] text-sm font-bold text-cyan-400 mb-2 flex items-center gap-2">
              <Lock size={16} /> MASTER AUTHORIZATION REQUIRED
            </h3>
            <p className="text-xs font-['Rajdhani'] text-slate-300 mb-4">
              Deploying autonomous tool <b>{selectedTool.name}</b> requires Master Passphrase verification.
            </p>
            <form onSubmit={handleDeployProposal} className="space-y-4">
              <input
                type="password"
                placeholder="Enter Master Passphrase"
                value={deployPassphrase}
                onChange={(e) => setDeployPassphrase(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-cyan-500"
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="flex-1 py-2 bg-cyan-500 hover:bg-cyan-600 text-slate-950 font-bold font-['Orbitron'] text-xs rounded-lg transition"
                >
                  AUTHORIZE & DEPLOY
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeployModal(false)}
                  className="px-4 py-2 bg-slate-800 text-slate-400 hover:text-white rounded-lg text-xs font-['Orbitron']"
                >
                  CANCEL
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

