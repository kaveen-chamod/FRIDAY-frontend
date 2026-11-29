import React, { useState, useEffect, useRef } from "react";
import {
  Radio,
  Mic,
  MicOff,
  Trash2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Shield,
  UserCheck,
  Lock,
  Plus
} from "lucide-react";

export default function IdentityView({ auth, api, notify }) {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [enrollingSpeakerId, setEnrollingSpeakerId] = useState("");
  const [verificationResult, setVerificationResult] = useState(null);
  const [verifying, setVerifying] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);

  const fetchProfiles = async () => {
    if (!auth.token) return;
    setLoading(true);
    try {
      const res = await api.listVoiceProfiles(auth);
      if (Array.isArray(res)) {
        setProfiles(res);
      } else if (res && res.profiles) {
        setProfiles(res.profiles);
      }
    } catch (err) {
      // Catch
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfiles();
  }, [auth]);

  const startRecordingEnrollment = async (speakerId) => {
    if (!speakerId) {
      notify?.("Please enter a Speaker ID name first.", "error");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };
      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/wav" });
        try {
          await api.enrollVoiceProfile(auth, {
            name: speakerId,
            role: "BROTHER",
            masterPassphrase: auth.masterPassphrase,
            speakerToken: auth.speakerToken,
            audioBlob
          });
          notify?.(`Voice profile for '${speakerId}' enrolled successfully!`);
          setEnrollingSpeakerId("");
          fetchProfiles();
        } catch (err) {
          notify?.(`Enrollment failed: ${err.message}`, "error");
        }
      };
      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setRecording(true);
      notify?.("Recording voice sample... speak a passphrase clearly.");
    } catch (err) {
      notify?.(`Microphone error: ${err.message}`, "error");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      setRecording(false);
    }
  };

  const handleDeleteProfile = async (speakerId) => {
    try {
      await api.deleteVoiceProfile(auth, speakerId);
      notify?.(`Voice profile '${speakerId}' deleted.`);
      fetchProfiles();
    } catch (err) {
      notify?.(`Delete failed: ${err.message}`, "error");
    }
  };

  const handleTestVerifyVoice = async () => {
    setVerifying(true);
    setVerificationResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks = [];
      const recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: "audio/wav" });
        try {
          const res = await api.verifyVoiceProfile(auth, blob);
          setVerificationResult(res);
          notify?.(res.verified ? `Voice match: ${res.speaker_id || "MASTER"}` : "Voice biometric did not match.", res.verified ? "success" : "error");
        } catch (err) {
          notify?.(`Verification error: ${err.message}`, "error");
        } finally {
          setVerifying(false);
        }
      };
      recorder.start();
      notify?.("Listening for 3 seconds for biometric verification...");
      setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 3200);
    } catch (err) {
      notify?.(`Microphone error: ${err.message}`, "error");
      setVerifying(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 w-full max-w-7xl mx-auto">
      {/* Top Banner */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
            <Radio size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-white">
              VOICE BIOMETRICS & OPERATOR IDENTITY
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Acoustic speaker embeddings, passphrase verification, and multi-factor voice identity gates.
            </p>
          </div>
        </div>

        <button
          onClick={fetchProfiles}
          disabled={loading}
          className="px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 rounded-lg font-['Orbitron'] text-xs flex items-center gap-2 transition"
        >
          <RefreshCw size={13} className={loading ? "animate-spin text-cyan-400" : ""} />
          REFRESH PROFILES
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Voice Enrollment & Live Test */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          {/* Enroll New Profile Card */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <h3 className="text-xs font-bold font-['Orbitron'] text-cyan-400 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <Plus size={15} /> ENROLL NEW SPEAKER EMBEDDING
            </h3>

            <div className="space-y-3 text-xs font-['Rajdhani']">
              <div>
                <label className="text-slate-400 font-['Orbitron'] text-[10px] block mb-1">
                  SPEAKER IDENTIFIER
                </label>
                <input
                  type="text"
                  placeholder="e.g. master_operator or tony_stark"
                  value={enrollingSpeakerId}
                  onChange={(e) => setEnrollingSpeakerId(e.target.value)}
                  disabled={recording}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-slate-200 font-['Orbitron'] text-xs focus:outline-none focus:border-cyan-500"
                />
              </div>

              {recording ? (
                <button
                  onClick={stopRecording}
                  className="w-full py-2.5 bg-red-500 hover:bg-red-600 text-white font-bold font-['Orbitron'] text-xs rounded-lg flex items-center justify-center gap-2 animate-pulse shadow-lg"
                >
                  <MicOff size={15} /> STOP RECORDING & SAVE EMBEDDING
                </button>
              ) : (
                <button
                  onClick={() => startRecordingEnrollment(enrollingSpeakerId)}
                  disabled={!enrollingSpeakerId}
                  className={`w-full py-2.5 rounded-lg font-['Orbitron'] text-xs font-bold flex items-center justify-center gap-2 transition ${
                    enrollingSpeakerId
                      ? "bg-cyan-500 hover:bg-cyan-600 text-slate-950 cursor-pointer shadow-lg"
                      : "bg-slate-800 text-slate-600 cursor-not-allowed"
                  }`}
                >
                  <Mic size={15} /> RECORD BIOMETRIC SAMPLE
                </button>
              )}
            </div>
          </div>

          {/* Test Verification Gate */}
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl">
            <h3 className="text-xs font-bold font-['Orbitron'] text-slate-200 mb-3 pb-2 border-b border-slate-800 flex items-center gap-2">
              <UserCheck size={15} className="text-cyan-400" /> LIVE BIOMETRIC VERIFICATION PROBE
            </h3>

            <button
              onClick={handleTestVerifyVoice}
              disabled={verifying}
              className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40 rounded-lg font-['Orbitron'] text-xs font-semibold flex items-center justify-center gap-2 transition"
            >
              <Radio size={14} className={verifying ? "animate-pulse text-cyan-400" : ""} />
              {verifying ? "ANALYZING ACOUSTIC SPECTRUM..." : "TEST VOICE BIOMETRIC MATCH"}
            </button>

            {verificationResult && (
              <div className={`mt-3 p-3 rounded-lg border text-xs font-['Rajdhani'] flex items-center gap-2.5 ${
                verificationResult.verified
                  ? "bg-emerald-950/30 border-emerald-500 text-emerald-300"
                  : "bg-red-950/30 border-red-500 text-red-300"
              }`}>
                {verificationResult.verified ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
                <div>
                  <span className="font-['Orbitron'] font-semibold block">
                    {verificationResult.verified ? "BIOMETRIC MATCH CONFIRMED" : "AUTHENTICATION FAILED"}
                  </span>
                  <span>Speaker: {verificationResult.speaker_id || "Unknown"} · Confidence: {verificationResult.confidence || "N/A"}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Enrolled Profiles List */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-5 shadow-xl flex-1 flex flex-col">
            <div className="flex items-center justify-between mb-4 border-b border-slate-800 pb-2">
              <span className="text-xs font-bold font-['Orbitron'] text-cyan-400 flex items-center gap-2">
                <Shield size={15} /> ENROLLED BIOMETRIC PROFILES ({profiles.length})
              </span>
              <span className="text-[10px] font-['Orbitron'] text-slate-500">VOICE VECTOR DB</span>
            </div>

            <div className="flex flex-col gap-3 max-h-[420px] overflow-y-auto pr-1">
              {profiles.map((prof, idx) => (
                <div
                  key={prof.speaker_id || prof.id || idx}
                  className="p-3.5 rounded-lg bg-slate-950/60 border border-slate-800 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-['Orbitron'] font-semibold text-white flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-cyan-400" />
                      {prof.speaker_id || prof.name || `Operator-${idx + 1}`}
                    </div>
                    <div className="text-[11px] font-['Rajdhani'] text-slate-400 mt-0.5">
                      Enrolled: {prof.enrolled_at || "VERIFIED"} · Vectors: {prof.embedding_dimension || "512-dim"}
                    </div>
                  </div>

                  <button
                    onClick={() => handleDeleteProfile(prof.speaker_id || prof.id)}
                    className="p-1.5 rounded bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 transition"
                    title="Delete Profile"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}

              {profiles.length === 0 && (
                <div className="py-12 text-center text-xs font-['Rajdhani'] text-slate-500 flex flex-col items-center justify-center">
                  <Radio size={28} className="text-slate-700 mb-2" />
                  <span>No voice profiles registered. Use the left panel to enroll a speaker.</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

