import React, { useEffect, useState } from "react";
import { Activity, LockKeyhole, Radio, Shield, Wifi, WifiOff, Menu } from "lucide-react";

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export default function Header({
  connected,
  telemetryState,
  role,
  onAuth,
  onOpenMobileSidebar,
  masterVerified
}) {
  const now = useClock();

  return (
    <header className="topbar">
      <div className="flex items-center gap-2">
        <button
          onClick={onOpenMobileSidebar}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          aria-label="Open navigation sidebar"
        >
          <Menu size={20} />
        </button>
        <div className="brand" aria-label="Friday Tactical HUD home">
          <span className="brand-mark"><Activity size={18} /></span>
          <span className="brand-name">F.R.I.D.A.Y.<small>OPERATIONS HUB</small></span>
        </div>
      </div>

      <div className="topbar-center">
        <span className="topbar-label"><Radio size={14} /> SYSTEM LINK</span>
        <span className={`connection-pill ${connected ? "is-live" : ""}`}>
          <span className="status-dot" /> {connected ? "LIVE AUDIO" : "AUDIO STANDBY"}
        </span>
        <span className="topbar-divider" />
        <span className={`minor-link ${telemetryState === "connected" ? "online" : ""}`}>
          {telemetryState === "connected" ? <Wifi size={14} /> : <WifiOff size={14} />}
          TELEMETRY {telemetryState === "connected" ? "ONLINE" : "OFFLINE"}
        </span>
      </div>

      <div className="topbar-right">
        <div className={`role-chip ${masterVerified ? "border-emerald-500/50 text-emerald-300" : ""}`}>
          <Shield size={14} />
          <span>{role || "GUEST"}</span>
        </div>
        <div className="clock-block hidden sm:flex">
          <strong>{now.toLocaleTimeString("en-GB", { hour12: false })}</strong>
          <small>LOCAL TIME</small>
        </div>
        <button
          className={`icon-button auth-trigger ${masterVerified ? "border-emerald-500/50 text-emerald-400" : ""}`}
          onClick={onAuth}
          aria-label="Open authentication"
          title={masterVerified ? "Master Session Verified" : "Authenticate Master Passphrase"}
        >
          <LockKeyhole size={17} />
        </button>
      </div>
    </header>
  );
}
