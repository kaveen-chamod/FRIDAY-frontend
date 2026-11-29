import React from "react";
import { Bot, Mic, MicOff, Send, Sparkles, Volume2, Shield } from "lucide-react";
import HoloCore from "../components/HoloCore.jsx";
import ConversationFeed from "../components/ConversationFeed.jsx";

export default function AssistantView({
  auth,
  role,
  liveConnected,
  liveState,
  inputLevel,
  busy,
  initializing = false,
  messages,
  draft,
  setDraft,
  onSendText,
  onConnectLive,
  onToggleMic,
  onOpenAuth
}) {
  return (
    <div className="flex flex-col gap-5 w-full max-w-6xl mx-auto h-full">
      {/* Header Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Bot size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              NEURAL ASSISTANT & LIVE VOICE
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Ultra-low latency bidirectional voice streaming with real-time text synthesis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-['Orbitron'] font-semibold flex items-center gap-1.5 ${
            liveConnected ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40" : "bg-slate-800 text-slate-400 border border-slate-700"
          }`}>
            <span className={`w-2 h-2 rounded-full ${liveConnected ? "bg-emerald-400 animate-pulse" : "bg-slate-500"}`} />
            {liveConnected ? "LIVE CHANNEL CONNECTED" : "VOICE STANDBY"}
          </span>
          <span className="px-2.5 py-1 bg-slate-800/80 border border-slate-700 rounded-full text-[10px] font-['Orbitron'] text-slate-300 flex items-center gap-1">
            <Shield size={12} className="text-cyan-400" /> {role}
          </span>
        </div>
      </div>

      {/* Main Assistant Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 min-h-[550px]">
        {/* Left Column: HoloCore Voice Visualizer */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex-1 flex flex-col justify-center">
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

          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4 text-xs font-['Rajdhani'] text-slate-400 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px] font-['Orbitron'] text-slate-300">
              <span className="flex items-center gap-1.5 text-cyan-400">
                <Volume2 size={14} /> AUDIO ENCRYPTION
              </span>
              <span>PCM 24kHz DOWNSAMPLED</span>
            </div>
            <p>
              Microphone access is controlled strictly via user toggles. Live audio is streamed directly to F.R.I.D.A.Y.'s neural audio worker without raw disk storage.
            </p>
          </div>
        </div>

        {/* Right Column: Full Conversation Feed */}
        <div className="lg:col-span-7 flex flex-col bg-slate-900/70 border border-slate-800 rounded-xl p-4 shadow-xl">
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
    </div>
  );
}

