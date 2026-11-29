import React, { useState, useEffect, useCallback } from "react";
import {
  Bot,
  Plus,
  Sparkles,
  Play,
  Pause,
  Shield,
  Key,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Copy,
  RotateCcw,
  Archive,
  Trash2,
  Activity,
  Brain,
  BookOpen,
  AlertTriangle,
  Lock,
  Layers,
  Send,
} from "lucide-react";
import { apiRequest } from "../services/api.js";

const STATUS_BADGE = {
  ACTIVE: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
  AWAITING_APPROVAL: "bg-amber-500/20 text-amber-300 border-amber-500/40",
  PAUSED: "bg-sky-500/20 text-sky-300 border-sky-500/40",
  DISABLED: "bg-slate-600/30 text-slate-300 border-slate-500/40",
  ARCHIVED: "bg-slate-800 text-slate-400 border-slate-700",
  FAILED: "bg-rose-500/20 text-rose-300 border-rose-500/40",
  DRAFT: "bg-indigo-500/20 text-indigo-300 border-indigo-500/40",
};

export default function AgentsView({ auth, role, masterVerified, notify }) {
  const [tab, setTab] = useState("agents"); // agents | templates | prompt | detail
  const [tenantId, setTenantId] = useState("master_default");
  const [loading, setLoading] = useState(false);

  const [summary, setSummary] = useState(null);
  const [agents, setAgents] = useState([]);
  const [templates, setTemplates] = useState([]);

  // Selected agent detail bundle
  const [selectedId, setSelectedId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [memoryData, setMemoryData] = useState({ memory: [], knowledge: [] });

  // Template creation form
  const [selectedTpl, setSelectedTpl] = useState("");
  const [tplName, setTplName] = useState("");
  const [tplPurpose, setTplPurpose] = useState("");

  // Prompt creation form
  const [promptText, setPromptText] = useState("");
  const [promptName, setPromptName] = useState("");
  const [clarifications, setClarifications] = useState([]);

  // Ephemeral in-memory Master Passphrase (never persisted to storage)
  const [passphrase, setPassphrase] = useState("");

  // Task Runner state
  const [taskPrompt, setTaskPrompt] = useState("");
  const [taskTool, setTaskTool] = useState("");
  const [taskArgsJson, setTaskArgsJson] = useState("{}");
  const [lastRunResult, setLastRunResult] = useState(null);

  // Memory / Knowledge forms
  const [memKey, setMemKey] = useState("");
  const [memVal, setMemVal] = useState("");
  const [knowTitle, setKnowTitle] = useState("");
  const [knowText, setKnowText] = useState("");

  // Credential registration form (plaintext secret cleared immediately on submit)
  const [credProvider, setCredProvider] = useState("");
  const [credUrl, setCredUrl] = useState("");
  const [credUser, setCredUser] = useState("");
  const [credPassword, setCredPassword] = useState("");
  const [credAllowedOps, setCredAllowedOps] = useState("read_courses, download_pdf");
  const [credRestrictedOps, setCredRestrictedOps] = useState("delete_account, change_password");
  const [credMfa, setCredMfa] = useState(true);

  const effectiveAuth = useCallback(
    (overridePass = "") => ({
      ...auth,
      masterPassphrase: overridePass || passphrase || auth?.masterPassphrase || "",
    }),
    [auth, passphrase]
  );

  const showToast = useCallback(
    (type, msg) => {
      if (typeof notify === "function") {
        notify(type, msg);
      }
    },
    [notify]
  );

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, listRes, tplRes] = await Promise.all([
        apiRequest(`/api/agents/monitoring/summary?tenant_id=${encodeURIComponent(tenantId)}`, {
          auth,
        }),
        apiRequest(`/api/agents?tenant_id=${encodeURIComponent(tenantId)}`, { auth }),
        apiRequest("/api/agents/templates", { auth }),
      ]);
      setSummary(sumRes);
      setAgents(listRes.agents || []);
      setTemplates(tplRes.templates || []);
      if (!selectedTpl && tplRes.templates?.length) {
        setSelectedTpl(tplRes.templates[0].template_id);
      }
    } catch (err) {
      showToast("error", `Failed to load Agent Ecosystem: ${err.message}`);
    } finally {
      setLoading(false);
    }
  }, [auth, tenantId, selectedTpl, showToast]);

  const loadAgentDetail = useCallback(
    async (agentId) => {
      if (!agentId) return;
      try {
        const [d, m] = await Promise.all([
          apiRequest(
            `/api/agents/${encodeURIComponent(agentId)}?tenant_id=${encodeURIComponent(tenantId)}`,
            { auth }
          ),
          apiRequest(
            `/api/agents/${encodeURIComponent(agentId)}/memory?tenant_id=${encodeURIComponent(tenantId)}`,
            { auth }
          ),
        ]);
        setDetail(d);
        setMemoryData(m);
        setSelectedId(agentId);
        setTab("detail");
      } catch (err) {
        showToast("error", `Unable to load agent details: ${err.message}`);
      }
    },
    [auth, tenantId, showToast]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleCreateFromTemplate = async (e) => {
    e.preventDefault();
    if (!selectedTpl) return;
    try {
      const res = await apiRequest("/api/agents/from-template", {
        auth,
        method: "POST",
        body: {
          template_id: selectedTpl,
          name: tplName.trim(),
          tenant_id: tenantId,
          purpose: tplPurpose.trim(),
        },
      });
      setTplName("");
      setTplPurpose("");
      showToast("success", `Created agent "${res.agent.name}" (awaiting approval).`);
      await loadDashboard();
      await loadAgentDetail(res.agent.agent_id);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleCreateFromPrompt = async (e) => {
    e.preventDefault();
    if (!promptText.trim()) return;
    try {
      const res = await apiRequest("/api/agents/from-prompt", {
        auth,
        method: "POST",
        body: {
          prompt: promptText.trim(),
          name: promptName.trim(),
          tenant_id: tenantId,
        },
      });
      if (res.status === "NEEDS_CLARIFICATION") {
        setClarifications(res.questions || []);
        showToast("info", "Please clarify agent details below before synthesis.");
        return;
      }
      setClarifications([]);
      setPromptText("");
      setPromptName("");
      showToast("success", `Synthesized agent "${res.agent.name}" from prompt.`);
      await loadDashboard();
      await loadAgentDetail(res.agent.agent_id);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleApproveAgent = async (agentId) => {
    if (!passphrase && !auth?.masterPassphrase) {
      showToast("warning", "Enter Master Passphrase in the top bar before deploying.");
      return;
    }
    try {
      await apiRequest(`/api/agents/${encodeURIComponent(agentId)}/approve`, {
        auth: effectiveAuth(),
        method: "POST",
        body: {
          tenant_id: tenantId,
          master_passphrase: passphrase || auth?.masterPassphrase || "",
        },
      });
      showToast("success", "Agent approved and deployed to ACTIVE.");
      await loadDashboard();
      await loadAgentDetail(agentId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleLifecycle = async (agentId, action) => {
    if (["delete", "rollback", "archive"].includes(action) && !passphrase && !auth?.masterPassphrase) {
      showToast("warning", `Enter Master Passphrase before '${action}'.`);
      return;
    }
    try {
      const res = await apiRequest(`/api/agents/${encodeURIComponent(agentId)}/lifecycle`, {
        auth: effectiveAuth(),
        method: "POST",
        body: {
          action,
          tenant_id: tenantId,
          master_passphrase: passphrase || auth?.masterPassphrase || "",
        },
      });
      showToast("success", `Lifecycle action "${action}" completed.`);
      await loadDashboard();
      if (action === "delete") {
        setSelectedId(null);
        setDetail(null);
        setTab("agents");
      } else if (action === "duplicate" && res?.agent?.agent_id) {
        await loadAgentDetail(res.agent.agent_id);
      } else {
        await loadAgentDetail(agentId);
      }
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleRunTask = async (e) => {
    e.preventDefault();
    if (!selectedId || !taskPrompt.trim()) return;
    let parsedArgs = {};
    try {
      parsedArgs = taskArgsJson.trim() ? JSON.parse(taskArgsJson) : {};
    } catch {
      showToast("error", "Tool Args must be valid JSON.");
      return;
    }
    try {
      const res = await apiRequest(`/api/agents/${encodeURIComponent(selectedId)}/run`, {
        auth,
        method: "POST",
        body: {
          tenant_id: tenantId,
          task_prompt: taskPrompt.trim(),
          tool_name: taskTool.trim() || null,
          tool_args: parsedArgs,
        },
      });
      setLastRunResult(res);
      showToast(
        res.status === "AWAITING_APPROVAL" ? "warning" : "success",
        `Run finished: ${res.status}`
      );
      await loadAgentDetail(selectedId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleResolveApproval = async (approvalId, approved) => {
    if (!passphrase && !auth?.masterPassphrase) {
      showToast("warning", "Enter Master Passphrase to resolve approvals.");
      return;
    }
    try {
      await apiRequest(`/api/agents/approvals/${encodeURIComponent(approvalId)}/resolve`, {
        auth: effectiveAuth(),
        method: "POST",
        body: {
          approved,
          master_passphrase: passphrase || auth?.masterPassphrase || "",
        },
      });
      showToast("success", approved ? "Approval granted." : "Action rejected.");
      await loadAgentDetail(selectedId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleAddMemory = async (e) => {
    e.preventDefault();
    if (!selectedId || !memKey.trim() || !memVal.trim()) return;
    try {
      await apiRequest(`/api/agents/${encodeURIComponent(selectedId)}/memory`, {
        auth,
        method: "POST",
        body: {
          tenant_id: tenantId,
          mem_key: memKey.trim(),
          mem_value: memVal.trim(),
          category: "context",
        },
      });
      setMemKey("");
      setMemVal("");
      await loadAgentDetail(selectedId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleAddKnowledge = async (e) => {
    e.preventDefault();
    if (!selectedId || !knowTitle.trim() || !knowText.trim()) return;
    try {
      await apiRequest(`/api/agents/${encodeURIComponent(selectedId)}/knowledge`, {
        auth,
        method: "POST",
        body: {
          tenant_id: tenantId,
          title: knowTitle.trim(),
          content_excerpt: knowText.trim(),
          source_type: "text",
        },
      });
      setKnowTitle("");
      setKnowText("");
      await loadAgentDetail(selectedId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  const handleRegisterCredential = async (e) => {
    e.preventDefault();
    if (!selectedId || !credProvider.trim() || !credUser.trim() || !credPassword) return;
    if (!passphrase && !auth?.masterPassphrase) {
      showToast("warning", "Master Passphrase required to encrypt credentials.");
      return;
    }
    try {
      await apiRequest(`/api/agents/${encodeURIComponent(selectedId)}/credentials`, {
        auth: effectiveAuth(),
        method: "POST",
        body: {
          tenant_id: tenantId,
          provider: credProvider.trim(),
          site_url: credUrl.trim(),
          username: credUser.trim(),
          secret_payload: { password: credPassword },
          auth_method: "password",
          mfa_required: credMfa,
          allowed_ops: credAllowedOps
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          restricted_ops: credRestrictedOps
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          master_passphrase: passphrase || auth?.masterPassphrase || "",
        },
      });
      setCredPassword("");
      setCredProvider("");
      setCredUser("");
      setCredUrl("");
      showToast("success", "Credential encrypted and stored in isolated agent vault.");
      await loadAgentDetail(selectedId);
    } catch (err) {
      showToast("error", err.message);
    }
  };

  if (role !== "MASTER" && !masterVerified) {
    return (
      <div className="p-6 max-w-4xl mx-auto">
        <div className="bg-slate-900/80 border border-amber-500/40 rounded-xl p-6 text-amber-200 flex items-center gap-4">
          <Lock className="w-8 h-8 text-amber-400 flex-shrink-0" />
          <div>
            <h2 className="text-lg font-semibold">MASTER Authorization Required</h2>
            <p className="text-sm text-slate-300 mt-1">
              F.R.I.D.A.Y. Universal AI Agent Ecosystem is restricted to verified MASTER sessions.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const activeAgent = detail?.agent;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 text-slate-100">
      {/* Header + Master Passphrase Vault Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-900/75 border border-slate-800 rounded-xl p-5">
        <div>
          <div className="flex items-center gap-2.5">
            <Bot className="w-6 h-6 text-cyan-400" />
            <h1 className="text-xl font-bold tracking-tight">
              F.R.I.D.A.Y. Universal AI Agent Ecosystem
            </h1>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Central Manager &amp; Universal Agent Factory — Isolated Memory, RBAC, Encrypted Vault
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5">
            <Layers className="w-4 h-4 text-cyan-400" />
            <input
              value={tenantId}
              onChange={(e) => setTenantId(e.target.value)}
              placeholder="Tenant Scope"
              className="bg-transparent text-xs text-slate-200 focus:outline-none w-32"
              title="Tenant Isolation Scope"
            />
          </div>

          <div className="flex items-center gap-2 bg-slate-950 border border-slate-700 rounded-lg px-3 py-1.5">
            <Key className="w-4 h-4 text-amber-400" />
            <input
              type="password"
              value={passphrase}
              onChange={(e) => setPassphrase(e.target.value)}
              placeholder="Master Passphrase (approval/vault)"
              className="bg-transparent text-xs text-slate-200 focus:outline-none w-52"
            />
          </div>

          <button
            onClick={loadDashboard}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Monitoring Summary Metrics */}
      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Total Agents</div>
            <div className="text-2xl font-bold text-cyan-300 mt-1">{summary.total_agents}</div>
          </div>
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Active Deployed</div>
            <div className="text-2xl font-bold text-emerald-300 mt-1">
              {summary.status_counts?.ACTIVE || 0}
            </div>
          </div>
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Awaiting Approval</div>
            <div className="text-2xl font-bold text-amber-300 mt-1">
              {summary.status_counts?.AWAITING_APPROVAL || 0}
            </div>
          </div>
          <div className="bg-slate-900/70 border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Pending High-Risk Approvals</div>
            <div className="text-2xl font-bold text-rose-300 mt-1">
              {summary.pending_approvals_count || 0}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        <button
          onClick={() => setTab("agents")}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            tab === "agents"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
          }`}
        >
          <Bot className="w-4 h-4" />
          Agent Fleet ({agents.length})
        </button>
        <button
          onClick={() => setTab("templates")}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            tab === "templates"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
          }`}
        >
          <Plus className="w-4 h-4" />
          Template Library ({templates.length})
        </button>
        <button
          onClick={() => setTab("prompt")}
          className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
            tab === "prompt"
              ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
              : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Prompt Agent Builder
        </button>
        {activeAgent && (
          <button
            onClick={() => setTab("detail")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 ${
              tab === "detail"
                ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                : "bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800"
            }`}
          >
            <Activity className="w-4 h-4" />
            Manage: {activeAgent.name}
          </button>
        )}
      </div>

      {/* TAB 1: Agent Fleet List */}
      {tab === "agents" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {agents.length === 0 && (
            <div className="col-span-full bg-slate-900/60 border border-slate-800 rounded-xl p-8 text-center text-slate-400 text-sm">
              No agents created yet in tenant <code className="text-cyan-300">{tenantId}</code>.
              Create one from the Template Library or Prompt Agent Builder.
            </div>
          )}
          {agents.map((ag) => (
            <div
              key={ag.agent_id}
              className="bg-slate-900/75 border border-slate-800 hover:border-cyan-500/40 rounded-xl p-4 flex flex-col justify-between gap-4 transition-colors"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold text-sm text-slate-100">{ag.name}</h3>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {ag.agent_id} · v{ag.active_version}
                    </div>
                  </div>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                      STATUS_BADGE[ag.status] || STATUS_BADGE.DRAFT
                    }`}
                  >
                    {ag.status}
                  </span>
                </div>
                <p className="text-xs text-slate-300 mt-2 line-clamp-2">{ag.purpose}</p>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                    {ag.category}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-cyan-300">
                    {ag.mode}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-800/80 gap-2">
                {ag.status === "AWAITING_APPROVAL" ? (
                  <button
                    onClick={() => handleApproveAgent(ag.agent_id)}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Approve &amp; Deploy
                  </button>
                ) : (
                  <button
                    onClick={() => loadAgentDetail(ag.agent_id)}
                    className="flex-1 py-1.5 px-3 rounded-lg bg-cyan-600/30 hover:bg-cyan-600/50 border border-cyan-500/40 text-xs font-semibold text-cyan-200"
                  >
                    Open Workspace
                  </button>
                )}
                <button
                  onClick={() => loadAgentDetail(ag.agent_id)}
                  className="py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300"
                >
                  Inspect
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Template Library */}
      {tab === "templates" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {templates.map((tpl) => {
              const selected = selectedTpl === tpl.template_id;
              return (
                <button
                  key={tpl.template_id}
                  type="button"
                  onClick={() => setSelectedTpl(tpl.template_id)}
                  className={`text-left p-4 rounded-xl border transition-all ${
                    selected
                      ? "bg-cyan-950/40 border-cyan-400"
                      : "bg-slate-900/70 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-slate-100">{tpl.title}</span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-cyan-300">
                      {tpl.category}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-1.5">{tpl.purpose}</p>
                  <div className="text-[10px] font-mono text-slate-500 mt-2">
                    Tools: {(tpl.allowed_tools || []).join(", ") || "none"}
                  </div>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleCreateFromTemplate}
            className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 space-y-4 h-fit"
          >
            <h3 className="font-semibold text-sm flex items-center gap-2 text-cyan-300">
              <Plus className="w-4 h-4" />
              Create Agent from Template
            </h3>
            <div>
              <label className="text-xs text-slate-400">Selected Template</label>
              <div className="text-xs font-mono text-cyan-300 mt-1">{selectedTpl || "None"}</div>
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Agent Name</label>
              <input
                value={tplName}
                onChange={(e) => setTplName(e.target.value)}
                placeholder="e.g., Campus LMS Manager"
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Custom Purpose (Optional)</label>
              <textarea
                rows={3}
                value={tplPurpose}
                onChange={(e) => setTplPurpose(e.target.value)}
                placeholder="Specific business rules, portal URL, schedules..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-slate-950"
            >
              Generate Draft (Requires MASTER Approval)
            </button>
          </form>
        </div>
      )}

      {/* TAB 3: Prompt-Based Agent Builder */}
      {tab === "prompt" && (
        <form
          onSubmit={handleCreateFromPrompt}
          className="bg-slate-900/80 border border-slate-800 rounded-xl p-6 max-w-3xl space-y-4"
        >
          <div className="flex items-center gap-2 text-cyan-300">
            <Sparkles className="w-5 h-5" />
            <h2 className="font-semibold text-base">Universal Prompt-Based Agent Factory</h2>
          </div>
          <p className="text-xs text-slate-400">
            Describe any lawful assistant or automation you need in plain English or Sinhala.
            F.R.I.D.A.Y. analyzes intent, proposes least-privilege tools &amp; approval rules, and
            prepares an isolated agent draft.
          </p>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Optional Agent Name</label>
            <input
              value={promptName}
              onChange={(e) => setPromptName(e.target.value)}
              placeholder="e.g., E-Commerce Support Bot"
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="text-xs text-slate-400 block mb-1">Agent Specification Prompt</label>
            <textarea
              rows={5}
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              placeholder="Describe purpose, target websites/APIs, allowed actions, and approval boundaries..."
              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
            />
          </div>

          {clarifications.length > 0 && (
            <div className="bg-amber-950/40 border border-amber-500/40 rounded-lg p-4 space-y-2">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" />
                Clarification Needed Before Synthesis:
              </div>
              <ul className="list-disc list-inside text-xs text-amber-100 space-y-1">
                {clarifications.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-slate-950"
          >
            Analyze &amp; Synthesize Agent
          </button>
        </form>
      )}

      {/* TAB 4: Selected Agent Workspace */}
      {tab === "detail" && activeAgent && (
        <div className="space-y-6">
          {/* Lifecycle Control Header */}
          <div className="bg-slate-900/80 border border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-bold">{activeAgent.name}</h2>
                <span
                  className={`text-xs font-mono px-2.5 py-0.5 rounded border ${
                    STATUS_BADGE[activeAgent.status] || STATUS_BADGE.DRAFT
                  }`}
                >
                  {activeAgent.status}
                </span>
                <span className="text-xs font-mono text-slate-400">
                  v{activeAgent.active_version}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">{activeAgent.purpose}</p>
            </div>

            <div className="flex flex-wrap gap-2">
              {activeAgent.status === "AWAITING_APPROVAL" && (
                <button
                  onClick={() => handleApproveAgent(activeAgent.agent_id)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Deploy
                </button>
              )}
              {activeAgent.status === "ACTIVE" && (
                <button
                  onClick={() => handleLifecycle(activeAgent.agent_id, "pause")}
                  className="px-3 py-1.5 rounded-lg bg-sky-600/30 border border-sky-500/40 text-xs flex items-center gap-1"
                >
                  <Pause className="w-3.5 h-3.5" /> Pause
                </button>
              )}
              {["PAUSED", "DISABLED"].includes(activeAgent.status) && (
                <button
                  onClick={() => handleLifecycle(activeAgent.agent_id, "resume")}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600/30 border border-emerald-500/40 text-xs flex items-center gap-1"
                >
                  <Play className="w-3.5 h-3.5" /> Resume
                </button>
              )}
              <button
                onClick={() => handleLifecycle(activeAgent.agent_id, "duplicate")}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"
              >
                <Copy className="w-3.5 h-3.5" /> Clone
              </button>
              <button
                onClick={() => handleLifecycle(activeAgent.agent_id, "rollback")}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Rollback v1
              </button>
              <button
                onClick={() => handleLifecycle(activeAgent.agent_id, "archive")}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs flex items-center gap-1"
              >
                <Archive className="w-3.5 h-3.5" /> Archive
              </button>
              <button
                onClick={() => handleLifecycle(activeAgent.agent_id, "delete")}
                className="px-3 py-1.5 rounded-lg bg-rose-900/50 hover:bg-rose-800 text-rose-200 text-xs flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Run Isolated Agent Task */}
            <form
              onSubmit={handleRunTask}
              className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-semibold text-sm flex items-center gap-2 text-cyan-300">
                <Send className="w-4 h-4" /> Execute Task in Isolated Runtime
              </h3>
              <input
                value={taskPrompt}
                onChange={(e) => setTaskPrompt(e.target.value)}
                placeholder="Task instruction for this agent..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={taskTool}
                  onChange={(e) => setTaskTool(e.target.value)}
                  placeholder="Optional tool (e.g. email_gmail)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
                <input
                  value={taskArgsJson}
                  onChange={(e) => setTaskArgsJson(e.target.value)}
                  placeholder='{"action":"list"}'
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-xs font-bold text-slate-950"
              >
                Run Agent Task
              </button>
              {lastRunResult && (
                <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-emerald-300 overflow-x-auto">
                  {JSON.stringify(lastRunResult, null, 2)}
                </pre>
              )}
            </form>

            {/* Encrypted Credential Vault */}
            <form
              onSubmit={handleRegisterCredential}
              className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3"
            >
              <h3 className="font-semibold text-sm flex items-center gap-2 text-amber-300">
                <Shield className="w-4 h-4" /> Isolated Encrypted Credential Vault
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={credProvider}
                  onChange={(e) => setCredProvider(e.target.value)}
                  placeholder="Provider (e.g. university_lms)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
                <input
                  value={credUrl}
                  onChange={(e) => setCredUrl(e.target.value)}
                  placeholder="Site URL (https://...)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={credUser}
                  onChange={(e) => setCredUser(e.target.value)}
                  placeholder="Username / Email"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
                <input
                  type="password"
                  value={credPassword}
                  onChange={(e) => setCredPassword(e.target.value)}
                  placeholder="Secret / Password (encrypted)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={credAllowedOps}
                  onChange={(e) => setCredAllowedOps(e.target.value)}
                  placeholder="Allowed ops (comma separated)"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
                <input
                  value={credRestrictedOps}
                  onChange={(e) => setCredRestrictedOps(e.target.value)}
                  placeholder="Restricted ops"
                  className="bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={credMfa}
                  onChange={(e) => setCredMfa(e.target.checked)}
                />
                MFA / Owner Handoff Enabled
              </label>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-slate-950"
              >
                Encrypt &amp; Bind Credential
              </button>

              {(detail?.credentials || []).length > 0 && (
                <div className="pt-2 space-y-1.5">
                  {detail.credentials.map((c) => (
                    <div
                      key={c.cred_id}
                      className="text-xs bg-slate-950 border border-slate-800 rounded px-3 py-2 flex items-center justify-between"
                    >
                      <span>
                        <strong className="text-amber-300">{c.provider}</strong> ({c.username})
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        {c.auth_method} · {c.status} (encrypted)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </form>
          </div>

          {/* Isolated Memory & Knowledge */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-cyan-300">
                <Brain className="w-4 h-4" /> Isolated Agent Memory ({memoryData.memory.length})
              </h3>
              <form onSubmit={handleAddMemory} className="flex gap-2">
                <input
                  value={memKey}
                  onChange={(e) => setMemKey(e.target.value)}
                  placeholder="Key"
                  className="w-1/3 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <input
                  value={memVal}
                  onChange={(e) => setMemVal(e.target.value)}
                  placeholder="Value"
                  className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg bg-cyan-600/80 text-xs font-semibold"
                >
                  Save
                </button>
              </form>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {memoryData.memory.map((m) => (
                  <div
                    key={m.mem_key}
                    className="text-xs bg-slate-950 border border-slate-800 rounded px-3 py-2"
                  >
                    <span className="font-mono text-cyan-300">{m.mem_key}:</span>{" "}
                    <span className="text-slate-300">{m.mem_value}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm flex items-center gap-2 text-emerald-300">
                <BookOpen className="w-4 h-4" /> Scoped Knowledge Base ({memoryData.knowledge.length})
              </h3>
              <form onSubmit={handleAddKnowledge} className="space-y-2">
                <input
                  value={knowTitle}
                  onChange={(e) => setKnowTitle(e.target.value)}
                  placeholder="Document / Policy Title"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                />
                <div className="flex gap-2">
                  <input
                    value={knowText}
                    onChange={(e) => setKnowText(e.target.value)}
                    placeholder="Knowledge snippet..."
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-emerald-600/80 text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
              </form>
              <div className="max-h-48 overflow-y-auto space-y-1.5">
                {memoryData.knowledge.map((k) => (
                  <div
                    key={k.knowledge_id}
                    className="text-xs bg-slate-950 border border-slate-800 rounded px-3 py-2"
                  >
                    <div className="font-semibold text-emerald-300">{k.title}</div>
                    <div className="text-slate-400 text-[11px]">{k.content_excerpt}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Pending Approvals & Activity Audit Log */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm text-amber-300">
                High-Risk Approvals Queue ({(detail?.approvals || []).length})
              </h3>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {(detail?.approvals || []).map((ap) => (
                  <div
                    key={ap.approval_id}
                    className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-xs flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-mono text-amber-200">{ap.action_summary}</div>
                      <div className="text-[11px] text-slate-400">
                        Risk: {ap.risk_level} · Status: {ap.status}
                      </div>
                    </div>
                    {ap.status === "PENDING" && (
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => handleResolveApproval(ap.approval_id, true)}
                          className="p-1.5 rounded bg-emerald-600/80 hover:bg-emerald-500"
                          title="Approve"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleResolveApproval(ap.approval_id, false)}
                          className="p-1.5 rounded bg-rose-600/80 hover:bg-rose-500"
                          title="Reject"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-slate-900/75 border border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm text-slate-200">
                Recent Activity Audit Log ({(detail?.logs || []).length})
              </h3>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {(detail?.logs || []).map((log) => (
                  <div
                    key={log.log_id}
                    className="bg-slate-950 border border-slate-800 rounded px-3 py-2 text-[11px]"
                  >
                    <div className="flex justify-between font-mono text-slate-400">
                      <span className="text-cyan-300">{log.event_type}</span>
                      <span>{log.status}</span>
                    </div>
                    <div className="text-slate-300 mt-0.5">{log.message}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
