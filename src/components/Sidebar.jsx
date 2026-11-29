import React from "react";
import {
  LayoutDashboard,
  Bot,
  Zap,
  Box,
  Flame,
  Cpu,
  Shield,
  Activity,
  Sparkles,
  Terminal,
  Code2,
  Radio,
  Lock,
  Workflow,
  Settings,
  ChevronLeft,
  ChevronRight,
  LogOut,
  X
} from "lucide-react";

const NAV_ITEMS = [
  { section: "OPERATIONS", items: [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { id: "assistant", label: "Neural Assistant", icon: Bot },
    { id: "vision", label: "3D Object Scanner", icon: Zap },
    { id: "hologram", label: "3D Hologram", icon: Box },
    { id: "simulation", label: "Simulation Lab", icon: Flame },
  ]},
  { section: "AUTONOMOUS FLEET", items: [
    { id: "robotics", label: "Robotics & Telemetry", icon: Cpu },
    { id: "defense", label: "Cyber Defense", icon: Shield },
    { id: "proactive", label: "Proactive Engine", icon: Activity },
  ]},
  { section: "INTELLIGENCE", items: [
    { id: "agents", label: "Agent Ecosystem", icon: Bot },
    { id: "studio", label: "Dev Studio", icon: Code2 },
    { id: "learning", label: "Meta-Learning", icon: Sparkles },
    { id: "tools", label: "Tool Sandbox", icon: Terminal },
    { id: "identity", label: "Voice Biometrics", icon: Radio },
  ]},
  { section: "PROTOCOLS", items: [
    { id: "succession", label: "Succession Gate", icon: Lock },
    { id: "tasks", label: "Task Scheduler", icon: Workflow },
    { id: "settings", label: "System Diagnostics", icon: Settings },
  ]}
];

export default function Sidebar({
  activeView,
  onSelectView,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  role,
  masterVerified,
  onLockSession
}) {
  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar Aside */}
      <aside
        className={`fixed lg:static top-0 bottom-0 left-0 z-50 flex flex-col justify-between bg-slate-950 border-r border-slate-800 transition-all duration-200 select-none ${
          mobileOpen ? "translate-x-0 w-64 shadow-2xl" : "-translate-x-full lg:translate-x-0"
        } ${collapsed ? "lg:w-20" : "lg:w-64"}`}
      >
        {/* Brand & Collapse Header */}
        <div className="flex items-center justify-between px-4 py-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-slate-950 font-black font-['Orbitron'] text-sm shrink-0 shadow-lg shadow-cyan-500/20">
              F
            </div>
            {!collapsed && (
              <div className="flex flex-col">
                <span className="font-['Orbitron'] font-bold text-sm tracking-wider text-white">
                  F.R.I.D.A.Y.
                </span>
                <span className="text-[9px] font-['Orbitron'] text-cyan-400 tracking-widest uppercase">
                  OPERATIONS HUD
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={onToggleCollapse}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-900 transition"
              title={collapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            </button>
            <button
              onClick={onCloseMobile}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Navigation Sections */}
        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-4">
          {NAV_ITEMS.map((group) => (
            <div key={group.section} className="space-y-1">
              {!collapsed ? (
                <div className="px-2.5 text-[9px] font-['Orbitron'] font-semibold text-slate-500 tracking-wider mb-1.5 uppercase">
                  {group.section}
                </div>
              ) : (
                <div className="w-4 h-0.5 bg-slate-800 mx-auto my-2 rounded-full" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;

                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onSelectView(item.id);
                      onCloseMobile?.();
                    }}
                    title={collapsed ? item.label : undefined}
                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-['Rajdhani'] font-medium transition group ${
                      isActive
                        ? "bg-cyan-500/15 text-cyan-300 font-semibold border border-cyan-500/40 shadow-sm"
                        : "text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent"
                    } ${collapsed ? "justify-center px-0" : ""}`}
                  >
                    <Icon
                      size={17}
                      className={`shrink-0 transition-transform ${
                        isActive ? "text-cyan-400 scale-105" : "text-slate-500 group-hover:text-slate-300"
                      }`}
                    />
                    {!collapsed && (
                      <span className="truncate tracking-wide font-['Orbitron'] text-[11px]">
                        {item.label}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* User Role & Quick Lock Foot */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/60">
          {!collapsed ? (
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 overflow-hidden">
                <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${masterVerified ? "bg-emerald-400 animate-pulse" : "bg-cyan-400"}`} />
                <div className="flex flex-col truncate">
                  <span className="text-[10px] font-['Orbitron'] text-slate-400 truncate">ROLE ACCESS</span>
                  <span className={`text-xs font-bold font-['Orbitron'] truncate ${masterVerified ? "text-cyan-300" : "text-slate-300"}`}>
                    {role || "GUEST"}
                  </span>
                </div>
              </div>

              <button
                onClick={onLockSession}
                className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-900 transition"
                title="Lock Session and Flush Memory"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <button
              onClick={onLockSession}
              className="w-full flex justify-center p-2 text-slate-500 hover:text-red-400 transition"
              title="Lock Session"
            >
              <LogOut size={16} />
            </button>
          )}
        </div>
      </aside>
    </>
  );
}

