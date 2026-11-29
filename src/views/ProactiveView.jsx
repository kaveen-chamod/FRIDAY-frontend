import React, { useState, useEffect } from "react";
import {
  Activity,
  Bot,
  Eye,
  Sliders,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Sparkles,
  Shield,
  MessageSquare,
  ThumbsUp,
  ThumbsDown,
  Volume2
} from "lucide-react";

export default function ProactiveView({ auth, api, notify }) {
  const [ambientConsent, setAmbientConsent] = useState(false);
  const [proactiveConsent, setProactiveConsent] = useState(false);
  const [mode, setMode] = useState("advisory"); // "silent" | "advisory" | "autonomous"
  const [experiences, setExperiences] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchProactiveSettings = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const [ambRes, proConsentRes, modeRes, expRes] = await Promise.allSettled([
        api.getAmbientConsent(auth),
        api.getProactiveConsent(auth),
        api.getProactiveMode(auth),
        api.getProactiveExperiences(auth)
      ]);

      if (ambRes.status === "fulfilled") {
        setAmbientConsent(Boolean(ambRes.value?.enabled ?? ambRes.value?.consent));
      }
      if (proConsentRes.status === "fulfilled") {
        setProactiveConsent(Boolean(proConsentRes.value?.enabled ?? proConsentRes.value?.consent));
      }
      if (modeRes.status === "fulfilled") {
        setMode(modeRes.value?.mode || "advisory");
      }
      if (expRes.status === "fulfilled") {
        const val = expRes.value;
        setExperiences(Array.isArray(val) ? val : (val?.lessons || val?.experiences || []));
      }
    } catch (err) {
      // Background catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProactiveSettings();
  }, [auth]);

  const handleToggleAmbient = async () => {
    const nextVal = !ambientConsent;
    try {
      await api.setAmbientConsent(auth, nextVal);
      setAmbientConsent(nextVal);
      notify?.(`Ambient observation ${nextVal ? "enabled" : "disabled"}.`);
    } catch (err) {
      notify?.(`Failed to update ambient consent: ${err.message}`, "error");
    }
  };

  const handleToggleProactive = async () => {
    const nextVal = !proactiveConsent;
    try {
      await api.setProactiveConsent(auth, nextVal);
      setProactiveConsent(nextVal);
      notify?.(`Proactive intervention ${nextVal ? "enabled" : "disabled"}.`);
    } catch (err) {
      notify?.(`Failed to update proactive consent: ${err.message}`, "error");
    }
  };

  const handleChangeMode = async (newMode) => {
    try {
      await api.setProactiveMode(auth, newMode);
      setMode(newMode);
      notify?.(`Proactive mode switched to ${newMode.toUpperCase()}.`);
    } catch (err) {
      notify?.(`Failed to switch mode: ${err.message}`, "error");
    }
  };

  const handleFeedback = async (eventId, accepted) => {
    try {
      await api.sendProactiveFeedback(auth, eventId, accepted, accepted ? "Helpful" : "Operator dismissed");
      notify?.("Feedback recorded to learning engine.");
      fetchProactiveSettings();
    } catch (err) {
      notify?.(`Feedback error: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Activity size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              AMBIENT SENSING & PROACTIVE COGNITION
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Context-aware environmental monitoring, proactive intervention thresholds, and operator consent controls.
            </p>
          </div>
        </div>

        <button
          onClick={fetchProactiveSettings}
          disabled={loading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={loading ? "animate-spin text-cyan-400" : ""} />
          REFRESH
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Consent & Mode Controls */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <h3 className="text-xs font-bold font-['Orbitron'] text-cyan-400 mb-4 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Sliders size={15} /> OPERATIONAL CONSENT GATES
            </h3>

            <div className="space-y-4">
              {/* Ambient Consent Toggle */}
              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold font-['Orbitron'] text-slate-200">
                    AMBIENT OBSERVATION
                  </div>
                  <div className="text-[11px] text-slate-400 font-['Rajdhani'] mt-0.5 max-w-xs">
                    Allow background audio/environmental telemetry sampling without active chat prompts.
                  </div>
                </div>
                <button
                  onClick={handleToggleAmbient}
                  className={`w-12 h-6 rounded-full transition-colors relative ${
                    ambientConsent ? "bg-cyan-500" : "bg-slate-800"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      ambientConsent ? "translate-x-7" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Proactive Consent Toggle */}
              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold font-['Orbitron'] text-slate-200">
                    PROACTIVE INTERVENTIONS
                  </div>
                  <div className="text-[11px] text-slate-400 font-['Rajdhani'] mt-0.5 max-w-xs">
                    Allow F.R.I.D.A.Y. to proactively suggest actions or alerts before you ask.
                  </div>
                </div>
                <button
                  onClick={handleToggleProactive}
                  className={`w-12 h-6 rounded-full transition-colors relative ${
                    proactiveConsent ? "bg-cyan-500" : "bg-slate-800"
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full bg-white transition-transform ${
                      proactiveConsent ? "translate-x-7" : "translate-x-1"
                    }`}
                  />
                </button>
              </div>

              {/* Autonomy Mode Selector */}
              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800">
                <span className="text-[10px] font-['Orbitron'] text-slate-400 block mb-2">
                  AUTONOMOUS DISCRETION LEVEL
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "guardian", label: "GUARDIAN", desc: "Passive defense" },
                    { id: "proactive_assistant", label: "ASSISTANT", desc: "HUD suggestions" },
                    { id: "learning", label: "LEARNING", desc: "Behavior tuning" },
                    { id: "autonomous_development", label: "AUTONOMOUS", desc: "Auto execution" }
                  ].map((m) => (
                    <button
                      key={m.id}
                      onClick={() => handleChangeMode(m.id)}
                      className={`p-2 rounded-lg border text-center transition flex flex-col items-center justify-center ${
                        mode === m.id
                          ? "bg-cyan-500/20 border-cyan-500 text-cyan-300 font-bold"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <span className="text-xs font-['Orbitron']">{m.label}</span>
                      <span className="text-[9px] font-['Rajdhani'] text-slate-500 mt-0.5">{m.desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Proactive Experience Log & Feedback */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 flex items-center gap-2">
                <Sparkles size={15} /> PROACTIVE DECISION LOG ({experiences.length})
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">EXPERIENTIAL MEMORY</span>
            </div>

            <div className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
              {experiences.map((exp, idx) => (
                <div
                  key={exp.id || idx}
                  className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1">
                    <div className="font-['Orbitron'] font-semibold text-slate-200 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                      {exp.trigger || exp.action || "Proactive Observation"}
                    </div>
                    <p className="font-['Rajdhani'] text-slate-400 text-xs">
                      {exp.reasoning || exp.details || "Detected context requiring operator advisory."}
                    </p>
                    <span className="text-[10px] font-['Orbitron'] text-slate-500 block">
                      {exp.timestamp || "RECENT"} · Confidence: {exp.confidence || "92%"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => handleFeedback(exp.id || `event-${idx}`, true)}
                      className="p-1.5 rounded bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition"
                      title="Mark as Helpful"
                    >
                      <ThumbsUp size={13} />
                    </button>
                    <button
                      onClick={() => handleFeedback(exp.id || `event-${idx}`, false)}
                      className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition"
                      title="Mark as Unhelpful"
                    >
                      <ThumbsDown size={13} />
                    </button>
                  </div>
                </div>
              ))}

              {experiences.length === 0 && (
                <div className="py-12 text-center text-xs font-['Rajdhani'] text-slate-500 flex flex-col items-center justify-center">
                  <Activity size={28} className="text-slate-700 mb-2" />
                  <span>No proactive interventions recorded in the current session.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

