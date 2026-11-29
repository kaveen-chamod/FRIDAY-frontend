import React, { useEffect, useState } from "react";
import {
  Activity,
  Shield,
  Radio,
  Cpu,
  Workflow,
  Sparkles,
  Command,
  ArrowUpRight,
  ArrowDownRight,
  Flame,
  CheckCircle2,
  AlertTriangle,
  Bot,
  Box,
  Layers,
  Terminal,
  Zap,
  Lock
} from "lucide-react";
import HoloCore from "../components/HoloCore.jsx";
import ConversationFeed from "../components/ConversationFeed.jsx";

export default function DashboardView({
  auth,
  role,
  masterVerified,
  telemetryState,
  liveConnected,
  liveState,
  inputLevel,
  busy,
  initializing = false,
  robotics,
  messages,
  draft,
  setDraft,
  onSendText,
  onConnectLive,
  onToggleMic,
  onNavigate,
  onOpenAuth,
  api,
  notify
}) {
  const [quickStats, setQuickStats] = useState({
    threatsCount: 0,
    tasksCount: 0,
    proactiveMode: "advisory",
    successionState: "NORMAL"
  });

  useEffect(() => {
    let active = true;
    async function loadStats() {
      if (!auth.token) return;
      try {
        const isMaster = Boolean(auth?.token && auth?.masterPassphrase && (auth?.role === "MASTER" || auth?.isMaster));
        const [threats, tasks, proMode, succession] = await Promise.allSettled([
          api.getActiveThreats(auth),
          api.listScheduledTasks(auth),
          api.getProactiveMode(auth),
          isMaster ? api.getSuccessionStatus(auth) : Promise.resolve({ status: "RESTRICTED" })
        ]);

        if (!active) return;
        const rawThreats = threats.status === "fulfilled" ? (threats.value?.recent_threats || threats.value || []) : [];
        setQuickStats({
          threatsCount: Array.isArray(rawThreats) ? rawThreats.length : 0,
          tasksCount: tasks.status === "fulfilled" && Array.isArray(tasks.value) ? tasks.value.length : 0,
          proactiveMode: proMode.status === "fulfilled" ? (proMode.value?.mode || "advisory") : "advisory",
          successionState: succession.status === "fulfilled" ? (succession.value?.status || "NORMAL") : "NORMAL"
        });
      } catch (err) {
        // Silent background stat fetch
      }
    }
    loadStats();
    const interval = setInterval(loadStats, 15000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [auth, api]);

  const twinDevices = robotics?.digital_twin?.devices?.length || 0;

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Welcome & Command Strip */}
      <section className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl backdrop-blur-sm">
        <div>
          <div className="flex items-center gap-2 text-cyan-400 font-['Orbitron'] text-[11px] tracking-widest uppercase">
            <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" />
            OPERATIONS DESK · TACTICAL COMMAND
          </div>
          <h1 className="text-2xl font-bold font-['Orbitron'] text-white mt-1">
            F.R.I.D.A.Y. <span className="text-cyan-400">MISSION CONTROL</span>
          </h1>
          <p className="text-slate-400 text-xs font-['Rajdhani'] mt-0.5">
            Real-time telemetry, neural cognition, autonomous robotics, and cyber defense grid standing by.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate("hologram")}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/30 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
          >
            <Box size={14} /> 3D HOLOGRAPHIC
          </button>
          <button
            onClick={() => onNavigate("vision")}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/30 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
          >
            <Zap size={14} /> 3D SCANNER
          </button>
          <button
            onClick={onOpenAuth}
            className={`px-4 py-2 rounded-lg font-['Orbitron'] text-xs font-semibold flex items-center gap-2 transition shadow-lg ${
              masterVerified
                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/60"
                : "bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 hover:bg-cyan-500/30"
            }`}
          >
            <Lock size={14} /> {masterVerified ? "MASTER AUTHORIZED" : (auth.token ? "RESTRICTED (GUEST)" : "CONNECT LINK")}
          </button>
        </div>
      </section>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-['Orbitron'] text-slate-400 tracking-wider">CYBER THREATS</span>
            <div className="text-lg font-bold font-['Orbitron'] text-white mt-0.5 flex items-center gap-2">
              <span className={quickStats.threatsCount > 0 ? "text-red-400" : "text-emerald-400"}>
                {quickStats.threatsCount}
              </span>
              <span className="text-[10px] font-normal text-slate-500">ACTIVE</span>
            </div>
          </div>
          <div className={`p-2 rounded-lg ${quickStats.threatsCount > 0 ? "bg-red-500/20 text-red-400" : "bg-emerald-500/10 text-emerald-400"}`}>
            <Shield size={18} />
          </div>
        </div>

        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-['Orbitron'] text-slate-400 tracking-wider">DIGITAL TWINS</span>
            <div className="text-lg font-bold font-['Orbitron'] text-cyan-400 mt-0.5 flex items-center gap-2">
              <span>{twinDevices}</span>
              <span className="text-[10px] font-normal text-slate-500">DEVICES</span>
            </div>
          </div>
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400">
            <Cpu size={18} />
          </div>
        </div>

        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-['Orbitron'] text-slate-400 tracking-wider">PROACTIVE ENGINE</span>
            <div className="text-xs font-bold font-['Orbitron'] text-amber-400 uppercase mt-1">
              {quickStats.proactiveMode}
            </div>
          </div>
          <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400">
            <Bot size={18} />
          </div>
        </div>

        <div className="bg-slate-900/60 border border-slate-800/80 p-3.5 rounded-xl flex items-center justify-between">
          <div>
            <span className="text-[10px] font-['Orbitron'] text-slate-400 tracking-wider">SCHEDULED TASKS</span>
            <div className="text-lg font-bold font-['Orbitron'] text-white mt-0.5 flex items-center gap-2">
              <span className="text-purple-400">{quickStats.tasksCount}</span>
              <span className="text-[10px] font-normal text-slate-500">ACTIVE</span>
            </div>
          </div>
          <div className="p-2 rounded-lg bg-purple-500/10 text-purple-400">
            <Workflow size={18} />
          </div>
        </div>
      </div>

      {/* Main Operations Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: HoloCore & Conversation */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl">
            <HoloCore
              state={liveState}
              level={inputLevel}
              onConnect={onConnectLive}
              onMic={onToggleMic}
              connected={liveConnected}
              busy={busy}
              initializing={initializing}
            />
          </div>

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl flex-1 flex flex-col min-h-[360px]">
            <ConversationFeed
              messages={messages}
              text={draft}
              setText={setDraft}
              onSend={onSendText}
              connected={liveConnected || Boolean(auth.token)}
              busy={busy}
            />
          </div>
        </div>

        {/* Right Column: Tactical Quick Views & System Health */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Workspaces Launcher Grid */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 flex items-center gap-2">
                <Layers size={14} /> OPERATIONAL WORKSPACES
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">14 MODULES READY</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { id: "assistant", label: "Assistant Voice", icon: Bot, desc: "Neural audio conversation" },
                { id: "vision", label: "Object Scanner", icon: Zap, desc: "3D camera photogrammetry" },
                { id: "hologram", label: "3D Hologram", icon: Box, desc: "Interactive digital twin PCB" },
                { id: "simulation", label: "Simulation Lab", icon: Flame, desc: "Thermal & stress jobs" },
                { id: "robotics", label: "Robotics Fleet", icon: Cpu, desc: "Telemetry & waypoints" },
                { id: "defense", label: "Cyber Defense", icon: Shield, desc: "Threats & radar scope" },
                { id: "proactive", label: "Proactive AI", icon: Activity, desc: "Ambient observation engine" },
                { id: "learning", label: "Meta-Learning", icon: Sparkles, desc: "Reflection & adaptation" },
                { id: "tools", label: "Tool Sandbox", icon: Terminal, desc: "Dynamic module quarantine" },
                { id: "identity", label: "Voice Biometrics", icon: Radio, desc: "Speaker profile enroll" },
                { id: "succession", label: "Succession", icon: Lock, desc: "Failover heartbeat gate" },
                { id: "tasks", label: "Scheduler", icon: Workflow, desc: "Cron & automation" }
              ].map((ws) => {
                const Icon = ws.icon;
                return (
                  <button
                    key={ws.id}
                    onClick={() => onNavigate(ws.id)}
                    className="p-3 bg-slate-950/60 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/50 rounded-lg text-left transition group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between text-slate-400 group-hover:text-cyan-400 mb-1.5">
                      <Icon size={16} />
                      <ArrowUpRight size={12} className="opacity-0 group-hover:opacity-100 transition" />
                    </div>
                    <div>
                      <div className="text-xs font-semibold font-['Orbitron'] text-slate-200 group-hover:text-cyan-300">
                        {ws.label}
                      </div>
                      <div className="text-[10px] text-slate-500 font-['Rajdhani'] leading-tight mt-0.5">
                        {ws.desc}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* System Telemetry & Connectivity Matrix */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl">
            <div className="flex items-center justify-between mb-3 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-slate-300 flex items-center gap-2">
                <Activity size={14} className="text-cyan-400" /> SYSTEM HEALTH & ENCRYPTION
              </span>
              <span className="text-[10px] font-['Orbitron'] text-emerald-400 flex items-center gap-1">
                <CheckCircle2 size={12} /> ALL GATES ACTIVE
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400 font-['Rajdhani']">API Channel</span>
                <span className={`font-['Orbitron'] font-semibold ${auth.token ? "text-emerald-400" : "text-amber-400"}`}>
                  {auth.token ? "AUTHENTICATED" : "STANDBY"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400 font-['Rajdhani']">Telemetry WebSocket</span>
                <span className={`font-['Orbitron'] font-semibold ${telemetryState === "connected" ? "text-emerald-400" : "text-slate-500"}`}>
                  {telemetryState.toUpperCase()}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400 font-['Rajdhani']">Active Session Role</span>
                <span className={`font-['Orbitron'] font-semibold ${masterVerified ? "text-cyan-400" : "text-slate-400"}`}>
                  {role || "GUEST"}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center justify-between">
                <span className="text-slate-400 font-['Rajdhani']">Encrypted Audio Channel</span>
                <span className={`font-['Orbitron'] font-semibold ${liveConnected ? "text-emerald-400" : "text-slate-500"}`}>
                  {liveConnected ? "LIVE STREAM" : "IDLE"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

