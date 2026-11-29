import React, { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import confetti from "canvas-confetti";
import {
  ArrowDownRight,
  ArrowUpRight,
  Command,
  Cpu,
  LockKeyhole,
  Shield,
  Sparkles,
  Workflow,
  AlertTriangle,
  Check
} from "lucide-react";
import Header from "./components/Header.jsx";
import Sidebar from "./components/Sidebar.jsx";
import MasterAuthModal from "./components/MasterAuthModal.jsx";
import ProactiveHUDWidget from "./components/ProactiveHUDWidget.jsx";
import { api } from "./services/api.js";
import { FridaySockets } from "./services/websocket.js";

// Code-split dynamic views
const DashboardView = lazy(() => import("./views/DashboardView.jsx"));
const AssistantView = lazy(() => import("./views/AssistantView.jsx"));
const VisionView = lazy(() => import("./views/VisionView.jsx"));
const HologramView = lazy(() => import("./views/HologramView.jsx"));
const SimulationView = lazy(() => import("./views/SimulationView.jsx"));
const RoboticsView = lazy(() => import("./views/RoboticsView.jsx"));
const DefenseView = lazy(() => import("./views/DefenseView.jsx"));
const ProactiveView = lazy(() => import("./views/ProactiveView.jsx"));
const LearningView = lazy(() => import("./views/LearningView.jsx"));
const ToolsView = lazy(() => import("./views/ToolsView.jsx"));
const IdentityView = lazy(() => import("./views/IdentityView.jsx"));
const SuccessionView = lazy(() => import("./views/SuccessionView.jsx"));
const TasksView = lazy(() => import("./views/TasksView.jsx"));
const SettingsView = lazy(() => import("./views/SettingsView.jsx"));
const DevelopmentStudioView = lazy(() => import("./views/DevelopmentStudioView.jsx"));
const AgentsView = lazy(() => import("./views/AgentsView.jsx"));

function ViewLoader() {
  return (
    <div className="flex flex-col items-center justify-center h-full min-h-[420px] text-cyan-400 font-['Orbitron'] text-xs">
      <div className="w-8 h-8 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin mb-3" />
      <span className="animate-pulse tracking-widest">INITIALIZING WORKSPACE...</span>
    </div>
  );
}

const STORAGE_KEY = "friday_hud_token_only";
const INITIAL_AUTH = {
  token: "",
  speakerToken: "",
  masterPassphrase: "",
  role: "GUEST",
  masterVerified: false
};

function getStoredAuth() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && parsed.token) {
        return {
          ...INITIAL_AUTH,
          token: parsed.token,
          speakerToken: parsed.speakerToken || ""
        };
      }
    }
  } catch (e) {
    console.error("Could not load stored session token:", e);
  }
  return INITIAL_AUTH;
}

function timestamp() {
  return new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

function getSessionId() {
  try {
    let sid = localStorage.getItem("friday_session_id");
    if (!sid) {
      sid = `session_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
      localStorage.setItem("friday_session_id", sid);
    }
    return sid;
  } catch {
    return "tactical-hud";
  }
}

export default function App() {
  const [auth, setAuth] = useState(getStoredAuth);
  const [authOpen, setAuthOpen] = useState(false);
  const [activeView, setActiveView] = useState("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [liveState, setLiveState] = useState("IDLE");
  const [liveConnected, setLiveConnected] = useState(false);
  const [telemetryState, setTelemetryState] = useState("disconnected");
  const [microphoneEnabled, setMicrophoneEnabled] = useState(false);
  const [micInitializing, setMicInitializing] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [busy, setBusy] = useState(false);
  const [robotics, setRobotics] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [toast, setToast] = useState(null);
  const [confirmation, setConfirmation] = useState(null);
  const [visualTransform, setVisualTransform] = useState(null);
  const [scannedData, setScannedData] = useState(() => {
    try {
      const saved = sessionStorage.getItem("friday_scanned_3d_data");
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });
  const [proactiveAlerts, setProactiveAlerts] = useState([]);

  const sockets = useRef(null);
  const toastTimer = useRef(null);
  const authValue = useMemo(() => auth, [auth]);
  const masterView = Boolean(auth.role === "MASTER" || auth.masterVerified === true);

  const notify = useCallback((message, kind = "success") => {
    setToast({ message, kind });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4200);
  }, []);

  const pushMessage = useCallback((role, text) => {
    if (!text) return;
    setMessages((items) => [
      ...items.slice(-49),
      {
        id: `${Date.now()}-${Math.random()}`,
        role,
        text,
        time: timestamp(),
        isStreaming: false
      }
    ]);
  }, []);

  const appendAssistantToken = useCallback((token) => {
    if (!token) return;
    setMessages((items) => {
      const last = items[items.length - 1];
      if (last && last.role === "assistant" && last.isStreaming) {
        if (last.text.endsWith(token)) return items;
        return [
          ...items.slice(0, -1),
          { ...last, text: last.text + token }
        ];
      }
      return [
        ...items.slice(-49),
        {
          id: `asst-${Date.now()}-${Math.random()}`,
          role: "assistant",
          text: token,
          time: timestamp(),
          isStreaming: true
        }
      ];
    });
  }, []);

  const finalizeAssistantTurn = useCallback(() => {
    setMessages((items) => {
      const last = items[items.length - 1];
      if (last && last.isStreaming) {
        return [
          ...items.slice(0, -1),
          { ...last, isStreaming: false }
        ];
      }
      return items;
    });
  }, []);

  // Telemetry poll & WebSockets
  useEffect(() => {
    if (!auth.token) {
      setRobotics(null);
      setTelemetryState("disconnected");
      return undefined;
    }

    let active = true;
    async function refresh() {
      try {
        const status = await api.roboticsStatus(authValue);
        if (active) setRobotics(status);
      } catch (error) {
        if (active) console.debug("Telemetry refresh note:", error.message);
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 12000);

    const socketClient = new FridaySockets(authValue, {
      onTelemetryState: (state) => active && setTelemetryState(state),
      onLiveState: (state) => {
        if (!active) return;
        const connected = state === "connected";
        setLiveConnected(connected);
        if (!connected) {
          setMicrophoneEnabled(false);
          setMicInitializing(false);
          setLiveState("IDLE");
        }
      },
      onLiveEvent: (event) => {
        if (event.type === "input_transcription") {
          pushMessage("user", event.text);
        }
        if (event.type === "output_transcription" || event.type === "text") {
          appendAssistantToken(event.text);
        }
        if (event.type === "UPDATE_VISUAL_TRANSFORM") {
          setVisualTransform({ ...event.payload, _timestamp: Date.now() });
          setActiveView("hologram");
        }
        if (event.type === "turn_complete") {
          finalizeAssistantTurn();
          setLiveState("IDLE");
        }
        if (event.type === "error") notify(event.detail || "Live audio error.", "error");
      },
      onTelemetryEvent: (event) => {
        const eventType = event.type;
        const data = event.data || {};
        if (
          eventType === "confirmation_required" ||
          String(data.state || "").toUpperCase() === "CONFIRMATION_REQUIRED"
        ) {
          setConfirmation(data);
        }
        if (
          String(eventType || "").toUpperCase() === "SWITCH_TO_VISUALIZER" ||
          String(data.state || "").toUpperCase() === "SWITCH_TO_VISUALIZER"
        ) {
          setActiveView("hologram");
        }
        if (eventType === "visual_transform" || data.type === "UPDATE_VISUAL_TRANSFORM") {
          setVisualTransform({ ...(data.payload || data), _timestamp: Date.now() });
          setActiveView("hologram");
        }
        if (eventType === "confirmation_resolved") setConfirmation(null);
        if (eventType === "assistant_reply" && data.text) pushMessage("assistant", data.text);
        if (
          eventType === "proactive_alert" ||
          eventType === "proactive_suggestion" ||
          eventType === "proactive_intervention" ||
          eventType === "tool_proposal" ||
          eventType === "adaptation_applied" ||
          eventType === "system_adaptation_applied"
        ) {
          const item = { ...(data.payload || data), type: eventType, _timestamp: Date.now() };
          setProactiveAlerts((prev) => [
            item,
            ...prev.filter((p) => (p.event_id && p.event_id === item.event_id ? false : true)).slice(0, 4)
          ]);
          if (eventType === "proactive_alert" || item.level === "critical") {
            notify(`⚠️ Proactive Alert: ${item.reason || "Safety condition detected"}`, "error");
          }
        }
        if (eventType === "log" && /emergency stop dispatched/i.test(data.text || "")) {
          notify("Emergency stop acknowledged by backend.");
        }
      },
      onInputLevel: setInputLevel,
      onListening: (enabled) => {
        setMicrophoneEnabled(enabled);
        setLiveState(enabled ? "LISTENING" : "IDLE");
      },
      onSpeaking: (speaking) => setLiveState(speaking ? "SPEAKING" : "IDLE")
    });

    sockets.current = socketClient;
    socketClient.connectTelemetry();

    return () => {
      active = false;
      window.clearInterval(timer);
      socketClient.close();
      sockets.current = null;
    };
  }, [authValue, notify, pushMessage, appendAssistantToken, finalizeAssistantTurn]);

  // Load persistent conversation history on mount / auth change
  useEffect(() => {
    setMessages([]);
    if (!auth.token) return undefined;
    let active = true;

    async function loadHistory() {
      try {
        const sid = getSessionId();
        const data = await api.getChatHistory(authValue, sid, 50);
        if (active && data?.history && Array.isArray(data.history)) {
          const loaded = data.history.map((h) => ({
            id: h.id || `hist-${h.created_at}-${Math.random()}`,
            role: (h.role || "").toUpperCase() === "ASSISTANT" ? "assistant" : "user",
            text: h.text || "",
            time: h.created_at
              ? new Date(h.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              : timestamp(),
            isStreaming: false,
          }));
          if (loaded.length > 0) {
            setMessages((current) => {
              if (current.length === 0) return loaded.slice(-50);
              const existingTexts = new Set(current.map((m) => `${m.role}:${m.text}`));
              const newItems = loaded.filter((m) => !existingTexts.has(`${m.role}:${m.text}`));
              return newItems.length > 0 ? [...newItems, ...current].slice(-50) : current;
            });
          }
        }
      } catch (err) {
        console.debug("Chat history fetch note:", err.message);
      }
    }

    void loadHistory();
    return () => {
      active = false;
    };
  }, [authValue]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  async function connectLive() {
    if (!auth.token) {
      setAuthOpen(true);
      return;
    }
    if (micInitializing) return;
    setMicInitializing(true);
    setBusy(true);
    try {
      if (!sockets.current) {
        notify("Backend connection is not ready. Reconnect credentials.", "error");
        return;
      }
      await sockets.current.startLiveSession("web");
      notify("Encrypted voice channel established.");
    } catch (error) {
      notify(error.message, "error");
      sockets.current?.close();
    } finally {
      setBusy(false);
      setMicInitializing(false);
    }
  }

  async function toggleMicrophone() {
    if (!sockets.current || micInitializing) return;
    if (microphoneEnabled) {
      sockets.current.stopMicrophone();
      return;
    }
    setMicInitializing(true);
    setBusy(true);
    try {
      await sockets.current.startMicrophone();
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
      setMicInitializing(false);
    }
  }

  async function sendText(text) {
    if (!auth.token) {
      setAuthOpen(true);
      return;
    }

    pushMessage("user", text);
    setDraft("");
    setBusy(true);
    const sid = getSessionId();
    try {
      if (liveConnected && sockets.current?.live?.readyState === WebSocket.OPEN) {
        sockets.current.sendText(text);
        setLiveState("SPEAKING");
        return;
      }
      const result = await api.chat(authValue, text, sid);
      pushMessage("assistant", result.response);
    } catch (error) {
      notify(error.message, "error");
    } finally {
      setBusy(false);
    }
  }

  async function resolveConfirmation(accepted) {
    try {
      await api.resolveConfirmation(authValue, accepted);
      setConfirmation(null);
      notify(accepted ? "Action confirmed." : "Action cancelled.");
    } catch (error) {
      notify(error.message, "error");
    }
  }

  function lockSession() {
    sockets.current?.close();
    sockets.current = null;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem("friday_session_id");
    } catch (e) {
      console.error(e);
    }
    setAuth({
      token: "",
      speakerToken: "",
      masterPassphrase: "",
      role: "GUEST",
      masterVerified: false
    });
    setLiveConnected(false);
    setMicrophoneEnabled(false);
    setTelemetryState("disconnected");
    setRobotics(null);
    setMessages([]);
    setDraft("");
    notify("Session locked. In-memory keys cleared.");
  }

  async function handleDismissAlert(item) {
    setProactiveAlerts((prev) => prev.filter((a) => a !== item));
    if (item.event_id && (item.type === "proactive_suggestion" || item.level === "non_urgent")) {
      try {
        await api.sendProactiveFeedback(authValue, item.event_id, false, "Dismissed by operator");
      } catch (err) {
        console.debug("Feedback note:", err);
      }
    }
  }

  async function handleAcceptSuggestion(item) {
    setProactiveAlerts((prev) => prev.filter((a) => a !== item));
    if (item.event_id) {
      try {
        await api.sendProactiveFeedback(authValue, item.event_id, true, "Accepted by operator");
        notify("Suggestion accepted.");
      } catch (err) {
        notify("Failed to record acceptance.", "error");
      }
    }
  }

  async function handleDeployTool(item) {
    if (!auth.masterPassphrase) {
      setAuthOpen(true);
      notify("Master Passphrase required to deploy autonomous tools.", "warning");
      return;
    }
    try {
      await api.deployToolProposal(authValue, item.tool_name, auth.masterPassphrase);
      notify(`Tool '${item.tool_name}' deployed successfully!`);
      setProactiveAlerts((prev) => prev.filter((a) => a !== item));
    } catch (err) {
      notify(`Deployment failed: ${err.message}`, "error");
    }
  }

  return (
    <div
      className="flex h-screen w-screen overflow-hidden bg-[#0c1015] text-slate-100 font-['Rajdhani'] relative"
      onClick={() => sockets.current?.ensurePlaybackContext()}
    >
      {/* Background Subtle Ambiance */}
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/3 w-96 h-96 bg-blue-600/5 rounded-full blur-3xl pointer-events-none" />

      {/* Proactive Floating HUD */}
      <ProactiveHUDWidget
        auth={authValue}
        alerts={proactiveAlerts}
        onDismissAlert={handleDismissAlert}
        onAcceptSuggestion={handleAcceptSuggestion}
        onDeployTool={handleDeployTool}
        onRequestAuth={() => setAuthOpen(true)}
      />

      {/* Responsive Collapsible Sidebar */}
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((v) => !v)}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        role={auth.role}
        masterVerified={masterView}
        onLockSession={lockSession}
      />

      {/* Main Content Area */}
      <div className="flex flex-col flex-1 h-full min-w-0 overflow-hidden relative">
        <Header
          connected={liveConnected}
          telemetryState={telemetryState}
          role={auth.role}
          masterVerified={masterView}
          onAuth={() => setAuthOpen(true)}
          onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
        />

        {/* Workspace Router Container */}
        <main className="flex-1 overflow-y-auto p-3.5 sm:p-5 lg:p-6">
          <Suspense fallback={<ViewLoader />}>
            {activeView === "dashboard" && (
              <DashboardView
                auth={authValue}
                role={auth.role}
                masterVerified={masterView}
                telemetryState={telemetryState}
                liveConnected={liveConnected}
                liveState={liveState}
                inputLevel={inputLevel}
                busy={busy}
                initializing={micInitializing}
                robotics={robotics}
                messages={messages}
                draft={draft}
                setDraft={setDraft}
                onSendText={sendText}
                onConnectLive={connectLive}
                onToggleMic={toggleMicrophone}
                onNavigate={setActiveView}
                onOpenAuth={() => setAuthOpen(true)}
                api={api}
                notify={notify}
              />
            )}

          {activeView === "assistant" && (
            <AssistantView
              auth={authValue}
              role={auth.role}
              liveConnected={liveConnected}
              liveState={liveState}
              inputLevel={inputLevel}
              busy={busy}
              initializing={micInitializing}
              messages={messages}
              draft={draft}
              setDraft={setDraft}
              onSendText={sendText}
              onConnectLive={connectLive}
              onToggleMic={toggleMicrophone}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeView === "vision" && (
            <VisionView
              auth={authValue}
              onNavigate={setActiveView}
              onModelScanned={(data) => {
                setScannedData(data);
                try {
                  sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(data));
                } catch (e) {}
                notify("Photogrammetry complete. Transferred to 3D Workspace.");
              }}
            />
          )}

          {activeView === "hologram" && (
            <HologramView
              auth={authValue}
              onNavigate={setActiveView}
              scannedData={scannedData}
              onScannedDataChange={(data) => {
                setScannedData(data);
                try {
                  if (data) sessionStorage.setItem("friday_scanned_3d_data", JSON.stringify(data));
                  else sessionStorage.removeItem("friday_scanned_3d_data");
                } catch (e) {}
              }}
              externalTransform={visualTransform}
            />
          )}

          {activeView === "simulation" && (
            <SimulationView
              auth={authValue}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "robotics" && (
            <RoboticsView
              auth={authValue}
              robotics={robotics}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "defense" && (
            <DefenseView
              auth={authValue}
              authorized={masterView}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "proactive" && (
            <ProactiveView
              auth={authValue}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "learning" && (
            <LearningView
              auth={authValue}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "tools" && (
            <ToolsView
              auth={authValue}
              api={api}
              notify={notify}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeView === "identity" && (
            <IdentityView
              auth={authValue}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "succession" && (
            <SuccessionView
              auth={authValue}
              api={api}
              notify={notify}
              onOpenAuth={() => setAuthOpen(true)}
            />
          )}

          {activeView === "tasks" && (
            <TasksView
              auth={authValue}
              api={api}
              notify={notify}
            />
          )}

          {activeView === "settings" && (
            <SettingsView
              auth={authValue}
              role={auth.role}
              masterVerified={masterView}
              api={api}
              notify={notify}
              onOpenAuth={() => setAuthOpen(true)}
              onLockSession={lockSession}
            />
          )}

          {activeView === "studio" && (
            <DevelopmentStudioView
              auth={authValue}
              role={auth.role}
              masterVerified={masterView}
              notify={notify}
            />
          )}
          {activeView === "agents" && (
            <AgentsView
              auth={authValue}
              role={auth.role}
              masterVerified={masterView}
              notify={notify}
            />
          )}
          </Suspense>
        </main>
      </div>

      {/* Toast Notifications */}
      {toast && (
        <div className={`toast toast-${toast.kind}`} role="status">
          <span className="toast-icon">
            {toast.kind === "error" ? <ArrowDownRight size={16} /> : <ArrowUpRight size={16} />}
          </span>
          {toast.message}
        </div>
      )}

      {/* Confirmation Action Gate Modal */}
      {confirmation && (
        <div className="confirmation-overlay">
          <section className="confirmation-card panel" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
            <span className="eyebrow">BACKEND ACTION GATE</span>
            <h2 id="confirm-title">{confirmation.title || "CONFIRM ACTION"}</h2>
            <p>{confirmation.detail || "A protected action is waiting for explicit operator confirmation."}</p>
            <div>
              <button className="primary-button" onClick={() => resolveConfirmation(true)}>
                CONFIRM ACTION
              </button>
              <button className="outline-button" onClick={() => resolveConfirmation(false)}>
                CANCEL
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Master Auth Modal */}
      <MasterAuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onConnect={(verifiedSession) => {
          sockets.current?.close();
          // Store verifiedSession with verified role strictly from backend response
          setAuth(verifiedSession);

          // Only remember token, NEVER remember Master Passphrase in localStorage!
          if (verifiedSession.token) {
            try {
              localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify({
                  token: verifiedSession.token,
                  speakerToken: verifiedSession.speakerToken || ""
                })
              );
            } catch (e) {
              console.error("Storage error:", e);
            }
          }
          setAuthOpen(false);
          notify(`Session verified. Access Role: ${verifiedSession.role || "MASTER"}.`);
        }}
        onLock={lockSession}
        auth={auth}
        api={api}
        notify={notify}
      />
    </div>
  );
}
