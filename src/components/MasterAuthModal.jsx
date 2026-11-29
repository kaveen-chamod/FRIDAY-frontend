import { useState, useEffect } from "react";
import { LockKeyhole, X, Eye, EyeOff, ShieldCheck, Key, Mic, ShieldAlert } from "lucide-react";

export default function MasterAuthModal({ open, onClose, onConnect, onLock, auth, api, notify }) {
  const [token, setToken] = useState(auth?.token || "");
  const [speakerToken, setSpeakerToken] = useState(auth?.speakerToken || "");
  const [masterPassphrase, setMasterPassphrase] = useState(auth?.masterPassphrase || "");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [loading, setLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    if (auth) {
      setToken(auth.token || "");
      setSpeakerToken(auth.speakerToken || "");
      setMasterPassphrase(auth.masterPassphrase || "");
    }
  }, [auth]);

  if (!open) return null;

  async function handleConnect(e) {
    e.preventDefault();
    setAuthError(null);

    const trimmedToken = token.trim();
    if (!trimmedToken) {
      setAuthError("Backend API Token is required.");
      notify?.("Backend API Token is required.", "error");
      return;
    }

    setLoading(true);
    try {
      let verifiedMaster = false;
      let issuedSpeakerToken = speakerToken.trim();
      let effectiveRole = "GUEST";

      // 1. Verify API Token by probing health or status
      try {
        await api.health({ token: trimmedToken });
      } catch (err) {
        if (err.status === 401) {
          throw new Error("Invalid API Token. Access denied by backend.");
        }
        // If /health doesn't require token or connection fails
        if (err.status === 0) {
          throw new Error("Cannot reach F.R.I.D.A.Y. backend. Verify host & port.");
        }
      }

      // 2. If Master Passphrase is provided, verify against backend
      const trimmedPassphrase = masterPassphrase.trim();
      if (trimmedPassphrase) {
        try {
          const res = await api.verifyMaster({ token: trimmedToken }, trimmedPassphrase);
          if (res && res.verified) {
            verifiedMaster = true;
            effectiveRole = res.role || "MASTER";
            if (res.speaker_token) {
              issuedSpeakerToken = res.speaker_token;
            }
            notify?.("Master Passphrase verified by backend.", "success");
          } else {
            throw new Error("Master Passphrase was rejected by backend gate.");
          }
        } catch (err) {
          setAuthError(err.message || "Master Passphrase verification failed.");
          notify?.(err.message || "Master Passphrase verification failed.", "error");
          setLoading(false);
          return;
        }
      } else {
        effectiveRole = issuedSpeakerToken ? "IDENTIFIED" : "GUEST";
      }

      // 3. Update session credentials
      onConnect?.({
        token: trimmedToken,
        speakerToken: issuedSpeakerToken,
        masterPassphrase: verifiedMaster ? trimmedPassphrase : "",
        role: effectiveRole,
        masterVerified: verifiedMaster,
      });

      onClose?.();
    } catch (err) {
      setAuthError(err.message || "Failed to establish secure link.");
      notify?.(err.message || "Failed to establish secure link.", "error");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div className="modal-card panel max-w-lg" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
        <button className="close-btn" onClick={onClose} aria-label="Close modal">
          <X size={18} />
        </button>

        <div className="modal-header">
          <div className="modal-icon"><LockKeyhole size={20} /></div>
          <div>
            <span className="eyebrow">IDENTITY & ACCESS CONTROL</span>
            <h2 id="auth-modal-title">SECURE CONNECTION GATE</h2>
          </div>
        </div>

        <p className="modal-desc text-xs text-slate-300 mb-4 leading-relaxed">
          Authenticate with the F.R.I.D.A.Y. backend using your API Bearer Token. Enter your Master Passphrase to verify administrative clearance directly against the security gate.
        </p>

        {authError && (
          <div className="flex items-center gap-2 p-3 mb-4 rounded bg-red-950/60 border border-red-500/40 text-red-200 text-xs">
            <ShieldAlert size={16} className="text-red-400 shrink-0" />
            <span>{authError}</span>
          </div>
        )}

        <div className="flex items-center gap-2 p-2.5 mb-4 rounded bg-cyan-950/30 border border-cyan-500/25 text-xs text-cyan-200">
          <Mic size={16} className="text-cyan-400 shrink-0" />
          <span>
            <strong>Dual-Input Authentication:</strong> Passphrases are verified against backend access control in memory and are never persisted to insecure browser storage.
          </span>
        </div>

        <form onSubmit={handleConnect} className="auth-form space-y-3.5">
          <div className="form-group">
            <label className="text-xs font-semibold text-slate-200 block mb-1">
              BACKEND API TOKEN <span className="text-cyan-400">*</span>
            </label>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Enter your FRIDAY_API_TOKEN"
              required
              className="w-full bg-slate-900/90 border border-slate-700 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="form-group">
            <label className="text-xs font-semibold text-slate-200 block mb-1">
              SIGNED SPEAKER TOKEN <span className="text-slate-400 font-normal">(OPTIONAL)</span>
            </label>
            <input
              type="text"
              value={speakerToken}
              onChange={(e) => setSpeakerToken(e.target.value)}
              placeholder="Optional speaker identity token"
              className="w-full bg-slate-900/90 border border-slate-700 rounded px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="form-group">
            <label className="text-xs font-semibold text-slate-200 block mb-1">
              MASTER PASSPHRASE <span className="text-slate-400 font-normal">(OPTIONAL · UNLOCKS PRIVILEGED CONTROL)</span>
            </label>
            <div className="relative">
              <input
                type={showPassphrase ? "text" : "password"}
                value={masterPassphrase}
                onChange={(e) => setMasterPassphrase(e.target.value)}
                placeholder="Enter passphrase to verify Master clearance"
                className="w-full bg-slate-900/90 border border-slate-700 rounded px-3 py-2 text-sm text-slate-100 pr-10 focus:outline-none focus:border-cyan-500"
              />
              <button
                type="button"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-cyan-400 transition"
                onClick={() => setShowPassphrase(!showPassphrase)}
                aria-label={showPassphrase ? "Hide passphrase" : "Show passphrase"}
              >
                {showPassphrase ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="modal-actions pt-2 flex items-center justify-between gap-3">
            <button
              type="submit"
              className="primary-button submit-btn flex-1 flex items-center justify-center gap-2 py-2 px-4 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold text-xs tracking-wider transition disabled:opacity-50"
              disabled={loading}
            >
              <ShieldCheck size={16} />
              <span>{loading ? "VERIFYING CREDENTIALS..." : "CONNECT SECURELY"}</span>
            </button>
            {auth?.token && (
              <button
                type="button"
                className="outline-button lock-btn flex items-center gap-1.5 py-2 px-3 rounded border border-red-500/50 hover:bg-red-950/40 text-red-300 text-xs transition"
                onClick={() => {
                  onLock?.();
                  onClose?.();
                }}
              >
                <Key size={14} /> CLEAR SESSION
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
