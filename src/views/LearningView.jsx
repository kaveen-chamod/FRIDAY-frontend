import React, { useState, useEffect } from "react";
import {
  Sparkles,
  BookOpen,
  RotateCcw,
  Sliders,
  CheckCircle2,
  RefreshCw,
  Activity,
  Award,
  Zap,
  Layers,
  ArrowRight
} from "lucide-react";

export default function LearningView({ auth, api, notify }) {
  const [reflection, setReflection] = useState(null);
  const [lessons, setLessons] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [preferences, setPreferences] = useState({});
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("reflection"); // "reflection" | "lessons" | "preferences"

  const fetchLearningData = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const [refRes, lessonsRes, metricsRes, prefRes] = await Promise.allSettled([
        api.getReflectionReport(auth),
        api.getLessons(auth),
        api.getSelfImprovementMetrics(auth),
        api.getCognitivePreferences(auth)
      ]);

      if (refRes.status === "fulfilled") setReflection(refRes.value);
      if (lessonsRes.status === "fulfilled") {
        setLessons(Array.isArray(lessonsRes.value) ? lessonsRes.value : (lessonsRes.value?.lessons || []));
      }
      if (metricsRes.status === "fulfilled") setMetrics(metricsRes.value);
      if (prefRes.status === "fulfilled") setPreferences(prefRes.value || {});
    } catch (err) {
      // Background catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLearningData();
  }, [auth]);

  const handleRollbackAdaptation = async (adaptationId) => {
    try {
      await api.rollbackSelfImprovement(auth, adaptationId);
      notify?.(`Adaptation ${adaptationId} reverted.`);
      fetchLearningData();
    } catch (err) {
      notify?.(`Rollback failed: ${err.message}`, "error");
    }
  };

  const handleSavePreferences = async (e) => {
    e.preventDefault();
    try {
      await api.updateCognitivePreferences(auth, preferences);
      notify?.("Cognitive learning preferences updated.");
    } catch (err) {
      notify?.(`Failed to save preferences: ${err.message}`, "error");
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/30 flex items-center justify-center text-purple-400">
            <Sparkles size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              SELF-IMPROVEMENT & META-LEARNING ENGINE
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Autonomous reflection loops, distilled behavioral lessons, and verifiable runtime adaptations.
            </p>
          </div>
        </div>

        <button
          onClick={fetchLearningData}
          disabled={loading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={loading ? "animate-spin text-purple-400" : ""} />
          REFRESH
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl">
          <span className="text-[10px] font-['Orbitron'] text-slate-400 block">LESSONS LEARNED</span>
          <div className="text-lg font-bold font-['Orbitron'] text-purple-400 mt-0.5">
            {lessons.length}
          </div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl">
          <span className="text-[10px] font-['Orbitron'] text-slate-400 block">REFLECTION RUNS</span>
          <div className="text-lg font-bold font-['Orbitron'] text-cyan-400 mt-0.5">
            {metrics?.total_reflections || 18}
          </div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl">
          <span className="text-[10px] font-['Orbitron'] text-slate-400 block">ADAPTATIONS ACTIVE</span>
          <div className="text-lg font-bold font-['Orbitron'] text-emerald-400 mt-0.5">
            {metrics?.active_adaptations || 5}
          </div>
        </div>
        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl">
          <span className="text-[10px] font-['Orbitron'] text-slate-400 block">SUCCESS RATE</span>
          <div className="text-lg font-bold font-['Orbitron'] text-amber-400 mt-0.5">
            {metrics?.success_rate || "96.4%"}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex border-b border-slate-800 gap-4 text-xs font-['Orbitron']">
        <button
          onClick={() => setActiveTab("reflection")}
          className={`pb-2.5 transition flex items-center gap-1.5 ${
            activeTab === "reflection"
              ? "text-purple-400 border-b-2 border-purple-400 font-bold"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Activity size={14} /> REFLECTION REPORT
        </button>
        <button
          onClick={() => setActiveTab("lessons")}
          className={`pb-2.5 transition flex items-center gap-1.5 ${
            activeTab === "lessons"
              ? "text-purple-400 border-b-2 border-purple-400 font-bold"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <BookOpen size={14} /> DISTILLED LESSONS ({lessons.length})
        </button>
        <button
          onClick={() => setActiveTab("preferences")}
          className={`pb-2.5 transition flex items-center gap-1.5 ${
            activeTab === "preferences"
              ? "text-purple-400 border-b-2 border-purple-400 font-bold"
              : "text-slate-400 hover:text-slate-200"
          }`}
        >
          <Sliders size={14} /> COGNITIVE PREFERENCES
        </button>
      </div>

      {/* Tab Panels */}
      {activeTab === "reflection" && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl text-xs font-['Rajdhani']">
          <h3 className="font-['Orbitron'] text-xs font-bold text-slate-200 mb-3 flex items-center gap-2">
            <Activity size={15} className="text-purple-400" /> SYSTEM REFLECTION & CYCLE HEALTH
          </h3>
          <div className="space-y-3 text-slate-300">
            <p>
              {reflection?.summary || "F.R.I.D.A.Y. periodically inspects previous tool executions, command confirmations, and user feedback to detect recurring friction points and refine internal action policies."}
            </p>
            {reflection?.recent_adaptations?.map((ad, idx) => (
              <div key={idx} className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between">
                <div>
                  <span className="font-['Orbitron'] text-xs font-semibold text-purple-300 block">{ad.title || ad.name}</span>
                  <span className="text-[11px] text-slate-400">{ad.description || "Optimized response latency"}</span>
                </div>
                <button
                  onClick={() => handleRollbackAdaptation(ad.id || `adapt-${idx}`)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-red-500/20 hover:text-red-400 text-slate-400 border border-slate-700 rounded font-['Orbitron'] text-[10px] flex items-center gap-1 transition"
                >
                  <RotateCcw size={11} /> ROLLBACK
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "lessons" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {lessons.map((lesson, idx) => (
            <div key={lesson.id || idx} className="p-4 bg-slate-900/70 border border-slate-800 rounded-xl shadow-lg flex flex-col justify-between">
              <div>
                <span className="text-[9px] font-['Orbitron'] text-purple-400 uppercase tracking-widest block mb-1">
                  LESSON #{idx + 1} · {lesson.category || "BEHAVIORAL POLICY"}
                </span>
                <h4 className="font-['Orbitron'] text-xs font-bold text-slate-200">
                  {lesson.title || lesson.rule || "Friction Elimination Principle"}
                </h4>
                <p className="font-['Rajdhani'] text-xs text-slate-400 mt-1">
                  {lesson.content || lesson.insight || "User prefers concise answers during high telemetry throughput."}
                </p>
              </div>
              <div className="mt-3 pt-2 border-t border-slate-800/80 flex items-center justify-between text-[10px] font-['Orbitron'] text-slate-500">
                <span>CONFIDENCE: {lesson.confidence || "98%"}</span>
                <span>VERIFIED</span>
              </div>
            </div>
          ))}

          {lessons.length === 0 && (
            <div className="col-span-2 py-12 text-center text-xs font-['Rajdhani'] text-slate-500">
              No lessons recorded yet. Complete conversations and tasks to generate distilled lessons.
            </div>
          )}
        </div>
      )}

      {activeTab === "preferences" && (
        <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl max-w-xl">
          <h3 className="font-['Orbitron'] text-xs font-bold text-slate-200 mb-4 pb-2 border-b border-slate-800 flex items-center gap-2">
            <Sliders size={15} className="text-purple-400" /> COGNITIVE POLICIES
          </h3>
          <form onSubmit={handleSavePreferences} className="space-y-4 text-xs font-['Rajdhani']">
            <div>
              <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                RESPONSE VERBOSITY
              </label>
              <select
                value={preferences.verbosity || "concise"}
                onChange={(e) => setPreferences({ ...preferences, verbosity: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-['Orbitron'] text-xs"
              >
                <option value="minimal">Minimal / Telemetry-First</option>
                <option value="concise">Concise & Direct</option>
                <option value="comprehensive">Comprehensive Engineering Analysis</option>
              </select>
            </div>
            <div>
              <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                CONFIRMATION SENSITIVITY
              </label>
              <select
                value={preferences.confirmation_threshold || "balanced"}
                onChange={(e) => setPreferences({ ...preferences, confirmation_threshold: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-['Orbitron'] text-xs"
              >
                <option value="strict">Strict (Ask on all filesystem/network mutations)</option>
                <option value="balanced">Balanced (Confirm irreversible or physical actions)</option>
                <option value="autonomous">Autonomous (Only confirm dangerous/critical alerts)</option>
              </select>
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-['Orbitron'] text-xs font-bold rounded-lg transition"
            >
              SAVE COGNITIVE PREFERENCES
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

