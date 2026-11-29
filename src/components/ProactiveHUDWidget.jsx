import { useState, useEffect } from "react";
import {
  AlertTriangle,
  Lightbulb,
  Cpu,
  Sliders,
  CheckCircle2,
  XCircle,
  Eye,
  EyeOff,
  ShieldAlert,
} from "lucide-react";
import { api } from "../services/api";

const OBSERVER_MODES = [
  { id: "guardian", label: "GUARDIAN", color: "text-red-400" },
  { id: "proactive_assistant", label: "ASSISTANT", color: "text-cyan-400" },
  { id: "learning", label: "LEARNING", color: "text-purple-400" },
  { id: "autonomous_development", label: "AUTODEV", color: "text-emerald-400" },
];

export default function ProactiveHUDWidget({
  auth,
  alerts = [],
  onDismissAlert,
  onAcceptSuggestion,
  onDeployTool,
  onRequestAuth,
}) {
  const [consent, setConsent] = useState(false);
  const [mode, setMode] = useState("guardian");
  const [loading, setLoading] = useState(false);
  const [showModeDropdown, setShowModeDropdown] = useState(false);

  useEffect(() => {
    let isMounted = true;
    async function loadStatus() {
      try {
        const res = await api.proactiveStatus(auth);
        if (isMounted && res) {
          setConsent(Boolean(res.consent));
          if (res.observer_mode) setMode(res.observer_mode);
        }
      } catch {
        // Degraded or local fallback
      }
    }
    loadStatus();
    return () => {
      isMounted = false;
    };
  }, [auth]);

  async function toggleConsent() {
    setLoading(true);
    try {
      const res = await api.setProactiveConsent(auth, !consent);
      if (res && typeof res.enabled === "boolean") {
        setConsent(res.enabled);
      }
    } catch (err) {
      console.warn("Could not toggle proactive consent", err);
    } finally {
      setLoading(false);
    }
  }

  async function selectMode(newMode) {
    setShowModeDropdown(false);
    setLoading(true);
    try {
      const res = await api.setProactiveMode(auth, newMode);
      if (res && res.mode) {
        setMode(res.mode);
      }
    } catch (err) {
      console.warn("Could not update proactive mode", err);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="proactive-hud-container fixed top-16 right-6 z-40 max-w-md w-full space-y-3 pointer-events-none">
      {/* ── TOP PROACTIVE STATUS & CONSENT BAR ── */}
      <div className="pointer-events-auto flex items-center justify-between bg-black/80 backdrop-blur border border-cyan-500/30 rounded-lg px-3 py-2 shadow-lg text-xs font-mono">
        <div className="flex items-center space-x-2">
          <button
            onClick={toggleConsent}
            disabled={loading}
            className={`flex items-center space-x-1.5 px-2 py-1 rounded transition-colors ${
              consent
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 hover:bg-emerald-500/30"
                : "bg-red-500/20 text-red-400 border border-red-500/40 hover:bg-red-500/30"
            }`}
            title={consent ? "Observation Active (Click to Pause)" : "Observation Paused (Click to Enable)"}
          >
            {consent ? <Eye size={13} /> : <EyeOff size={13} />}
            <span>{consent ? "ACTIVE" : "PAUSED"}</span>
          </button>

          <div className="relative">
            <button
              onClick={() => setShowModeDropdown(!showModeDropdown)}
              disabled={loading}
              className="flex items-center space-x-1 px-2 py-1 rounded bg-slate-800/80 hover:bg-slate-700/80 text-cyan-300 border border-cyan-500/30"
            >
              <Sliders size={12} />
              <span className="uppercase">{mode.replace("_", " ")}</span>
            </button>

            {showModeDropdown && (
              <div className="absolute left-0 mt-1 w-36 bg-slate-900 border border-cyan-500/50 rounded shadow-xl py-1 z-50">
                {OBSERVER_MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => selectMode(m.id)}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-800 flex items-center justify-between text-xs font-mono ${
                      mode === m.id ? "bg-slate-800/60 font-bold" : ""
                    }`}
                  >
                    <span className={m.color}>{m.label}</span>
                    {mode === m.id && <span className="text-cyan-400 text-xs">●</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="text-slate-400 text-[11px] flex items-center space-x-1">
          <span className="inline-block w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
          <span>PROACTIVE LINK</span>
        </div>
      </div>

      {/* ── NOTIFICATION CARDS STREAM ── */}
      <div className="space-y-2 pointer-events-auto">
        {alerts.map((item, idx) => {
          const isCritical = item.level === "critical" || item.type === "proactive_alert";
          const isSuggestion = item.type === "proactive_suggestion";
          const isToolProposal = item.type === "tool_proposal";
          const isAdaptation = item.type === "adaptation_applied" || item.type === "system_adaptation_applied";

          return (
            <div
              key={item.event_id || item.timestamp || idx}
              className={`p-3 rounded-lg border backdrop-blur-md shadow-2xl transition-all duration-300 ${
                isCritical
                  ? "bg-red-950/85 border-red-500/80 text-red-100 shadow-red-900/30 animate-pulse"
                  : isSuggestion
                  ? "bg-slate-900/90 border-cyan-500/60 text-cyan-100 shadow-cyan-900/20"
                  : isToolProposal
                  ? "bg-purple-950/85 border-purple-500/70 text-purple-100 shadow-purple-900/30"
                  : "bg-slate-900/85 border-emerald-500/60 text-emerald-100"
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center space-x-2">
                  {isCritical ? (
                    <ShieldAlert size={18} className="text-red-400 shrink-0" />
                  ) : isSuggestion ? (
                    <Lightbulb size={18} className="text-amber-400 shrink-0" />
                  ) : isToolProposal ? (
                    <Cpu size={18} className="text-purple-400 shrink-0" />
                  ) : (
                    <Sliders size={18} className="text-emerald-400 shrink-0" />
                  )}
                  <h4 className="font-bold text-xs uppercase tracking-wider font-mono">
                    {isCritical
                      ? "CRITICAL SAFETY ALERT"
                      : isSuggestion
                      ? "PROACTIVE SUGGESTION"
                      : isToolProposal
                      ? "AUTONOMOUS TOOL PROPOSAL"
                      : "SYSTEM ADAPTATION APPLIED"}
                  </h4>
                </div>
                <button
                  onClick={() => onDismissAlert?.(item)}
                  className="text-slate-400 hover:text-white transition-colors p-1"
                  aria-label="Dismiss"
                >
                  <XCircle size={15} />
                </button>
              </div>

              <div className="mt-2 text-xs space-y-1">
                <p className="font-sans leading-relaxed">
                  {item.reason || item.rationale || item.capability || "System event notification"}
                </p>
                {item.recommended_action && (
                  <p className="text-[11px] text-cyan-200 font-mono bg-cyan-950/40 p-1.5 rounded border border-cyan-800/40">
                    <strong>ACTION:</strong> {item.recommended_action}
                  </p>
                )}
                {isToolProposal && (
                  <div className="text-[11px] font-mono text-purple-200 mt-1">
                    <span>Tool Name: </span>
                    <strong className="text-white">{item.tool_name}</strong>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-3 flex items-center justify-end space-x-2 text-xs font-mono">
                {isSuggestion && (
                  <>
                    <button
                      onClick={() => onAcceptSuggestion?.(item)}
                      className="flex items-center space-x-1 px-2.5 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded font-medium transition-colors"
                    >
                      <CheckCircle2 size={13} />
                      <span>Accept</span>
                    </button>
                    <button
                      onClick={() => onDismissAlert?.(item)}
                      className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded transition-colors"
                    >
                      Dismiss
                    </button>
                  </>
                )}

                {isCritical && (
                  <button
                    onClick={() => onDismissAlert?.(item)}
                    className="flex items-center space-x-1 px-3 py-1 bg-red-600 hover:bg-red-500 text-white rounded font-medium transition-colors"
                  >
                    <span>Acknowledge Hazard</span>
                  </button>
                )}

                {isToolProposal && (
                  <button
                    onClick={() => (onDeployTool ? onDeployTool(item) : onRequestAuth?.())}
                    className="flex items-center space-x-1 px-3 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded font-medium transition-colors shadow-lg shadow-purple-900/50"
                  >
                    <Cpu size={13} />
                    <span>Authorize Deployment</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

