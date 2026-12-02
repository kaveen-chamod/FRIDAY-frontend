import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import {
  Code2,
  Terminal,
  FolderTree,
  FileCode,
  Folder,
  FolderOpen,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  Play,
  Lock,
  Shield,
  Laptop,
  Cloud,
  RefreshCw,
  Eye,
  Copy,
  Send,
  History,
  Check,
  ChevronRight,
  ChevronDown,
  X,
} from "lucide-react";
import { api } from "../services/api.js";

// Helper: Convert flat file list to hierarchical tree
function buildFileTree(files) {
  const root = { name: "", path: "", is_dir: true, children: {} };

  (files || []).forEach((file) => {
    const rawPath = file.relative_path || file.path;
    if (!rawPath) return;
    const normalized = rawPath.replace(/\\/g, "/").replace(/^\/+/, "");
    const parts = normalized.split("/").filter(Boolean);

    let current = root;
    let accumulatedPath = "";

    parts.forEach((part, index) => {
      accumulatedPath = accumulatedPath ? `${accumulatedPath}/${part}` : part;
      const isLast = index === parts.length - 1;
      const isDir = isLast ? file.is_dir === true : true;

      if (!current.children[part]) {
        current.children[part] = {
          name: part,
          path: accumulatedPath,
          is_dir: isDir,
          size: isLast ? file.size : undefined,
          children: {},
        };
      }
      current = current.children[part];
    });
  });

  function toArray(node) {
    const arr = Object.values(node.children).map((child) => ({
      ...child,
      children: toArray(child),
    }));
    arr.sort((a, b) => {
      if (a.is_dir === b.is_dir) {
        return a.name.localeCompare(b.name);
      }
      return a.is_dir ? -1 : 1;
    });
    return arr;
  }

  return toArray(root);
}

// Hierarchical Tree Node Component
function TreeNode({ node, depth = 0, selectedFile, onSelectFile, expandedDirs, onToggleDir }) {
  const isExpanded = !!expandedDirs[node.path];

  if (node.is_dir) {
    return (
      <div>
        <button
          onClick={() => onToggleDir(node.path)}
          style={{ paddingLeft: `${depth * 12 + 6}px` }}
          className="w-full flex items-center space-x-1.5 py-1 pr-2 rounded text-left text-slate-300 hover:bg-slate-800/60 transition-colors group"
        >
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          )}
          {isExpanded ? (
            <FolderOpen className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-cyan-400 flex-shrink-0" />
          )}
          <span className="truncate text-xs font-mono font-medium group-hover:text-cyan-300">
            {node.name}
          </span>
        </button>
        {isExpanded && node.children && node.children.length > 0 && (
          <div>
            {node.children.map((child) => (
              <TreeNode
                key={child.path}
                node={child}
                depth={depth + 1}
                selectedFile={selectedFile}
                onSelectFile={onSelectFile}
                expandedDirs={expandedDirs}
                onToggleDir={onToggleDir}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isSelected = selectedFile === node.path;
  return (
    <button
      onClick={() => onSelectFile(node.path)}
      style={{ paddingLeft: `${depth * 12 + 20}px` }}
      className={`w-full flex items-center space-x-1.5 py-1 pr-2 rounded text-left transition-all ${
        isSelected
          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
          : "text-slate-400 hover:bg-slate-800/50 hover:text-slate-200"
      }`}
    >
      <FileCode className="w-3.5 h-3.5 flex-shrink-0 text-cyan-400/80" />
      <span className="truncate text-xs font-mono">{node.name}</span>
      {node.size !== undefined && (
        <span className="ml-auto text-[10px] text-slate-400 font-mono">
          {(node.size / 1024).toFixed(0)}k
        </span>
      )}
    </button>
  );
}

export default function DevelopmentStudioView({ auth }) {
  // Workspace Selection
  const [workspaceType, setWorkspaceType] = useState("cloud"); // "cloud" | "laptop"
  const [workspaces, setWorkspaces] = useState([]);
  const [selectedLaptopId, setSelectedLaptopId] = useState("");
  const [wsLoading, setWsLoading] = useState(false);

  // File Explorer & Metadata
  const [fileTree, setFileTree] = useState([]);
  const [expandedDirs, setExpandedDirs] = useState({});
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileContent, setFileContent] = useState("");
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState("");
  const [fileMetadata, setFileMetadata] = useState(null);
  const [inspectorTab, setInspectorTab] = useState("job"); // "job" | "file"
  const [copiedFile, setCopiedFile] = useState(false);
  const fileAbortRef = useRef(null);
  const fileReqSeqRef = useRef(0);

  // Standalone Workspace Test Execution
  const [testingWorkspace, setTestingWorkspace] = useState(false);
  const [testResult, setTestResult] = useState(null);

  // AI Development Request & Jobs
  const [promptInput, setPromptInput] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [jobs, setJobs] = useState([]);
  const [activeJob, setActiveJob] = useState(null);

  // Passphrase Approval Modal / Input
  const [passphraseInput, setPassphraseInput] = useState("");
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState("");
  const [rollbackSuccess, setRollbackSuccess] = useState("");

  // Recovered Workspace Patches
  const [workspacePatches, setWorkspacePatches] = useState([]);

  // Checkpoints
  const [checkpoints, setCheckpoints] = useState([]);

  // Fetch workspaces & recent jobs on mount
  const refreshWorkspaces = useCallback(async () => {
    try {
      const data = await api.listWorkspaces(auth);
      if (Array.isArray(data)) {
        setWorkspaces(data);
        if (data.length > 0 && !selectedLaptopId) {
          setSelectedLaptopId(data[0].workspace_id);
        }
      }
    } catch (err) {
      console.warn("Could not load workspaces:", err);
    }
  }, [auth, selectedLaptopId]);

  const refreshJobs = useCallback(async () => {
    try {
      const data = await api.listDevJobs(auth, 20);
      if (Array.isArray(data)) {
        setJobs(data);
        if (data.length > 0 && !activeJob) {
          setActiveJob(data[0]);
        }
      }
    } catch (err) {
      console.warn("Could not load jobs:", err);
    }
  }, [auth, activeJob]);

  const refreshWorkspacePatches = useCallback(async () => {
    if (workspaceType !== "laptop" || !selectedLaptopId) {
      setWorkspacePatches([]);
      return;
    }
    try {
      const data = await api.listWorkspacePatches(auth, selectedLaptopId);
      if (Array.isArray(data)) {
        setWorkspacePatches(data);
      }
    } catch (err) {
      console.warn("Could not load workspace patches:", err);
    }
  }, [auth, workspaceType, selectedLaptopId]);

  const refreshCheckpoints = useCallback(async () => {
    try {
      const data = await api.listCheckpoints(auth);
      if (Array.isArray(data)) {
        setCheckpoints(data);
      }
    } catch (err) {
      console.warn("Could not load checkpoints:", err);
    }
  }, [auth]);

  useEffect(() => {
    refreshWorkspaces();
    refreshJobs();
    refreshCheckpoints();
    refreshWorkspacePatches();
  }, [refreshWorkspaces, refreshJobs, refreshCheckpoints, refreshWorkspacePatches]);

  // Load File Tree for current workspace
  const loadFileTree = useCallback(async () => {
    setWsLoading(true);
    try {
      const targetWsId = workspaceType === "laptop" ? selectedLaptopId : "cloud";
      if (targetWsId) {
        const res = await api.inspectWorkspaceTree(auth, targetWsId, "", 5);
        if (res && Array.isArray(res.files) && res.files.length > 0) {
          setFileTree(res.files);
          return;
        }
      }
      // Fallback default common files
      if (workspaceType === "cloud") {
        setFileTree([
          { path: "app/main.py", is_dir: false },
          { path: "app/agent.py", is_dir: false },
          { path: "app/telegram_bot.py", is_dir: false },
          { path: "app/scheduler.py", is_dir: false },
          { path: "app/self_coding/router.py", is_dir: false },
          { path: "app/self_coding/patch_engine.py", is_dir: false },
          { path: "app/self_coding/development_engine.py", is_dir: false },
          { path: "friday_workspace_agent/handlers.py", is_dir: false },
          { path: "tests/test_development_engine.py", is_dir: false },
          { path: "tests/test_telegram_dev_commands.py", is_dir: false },
        ]);
      } else {
        setFileTree([]);
      }
    } catch (err) {
      console.warn("Failed to load file tree:", err);
      if (workspaceType === "cloud") {
        setFileTree([
          { path: "app/main.py", is_dir: false },
          { path: "app/agent.py", is_dir: false },
          { path: "app/telegram_bot.py", is_dir: false },
          { path: "app/scheduler.py", is_dir: false },
          { path: "app/self_coding/router.py", is_dir: false },
          { path: "app/self_coding/patch_engine.py", is_dir: false },
          { path: "app/self_coding/development_engine.py", is_dir: false },
          { path: "friday_workspace_agent/handlers.py", is_dir: false },
          { path: "tests/test_development_engine.py", is_dir: false },
          { path: "tests/test_telegram_dev_commands.py", is_dir: false },
        ]);
      }
    } finally {
      setWsLoading(false);
    }
  }, [auth, workspaceType, selectedLaptopId]);

  useEffect(() => {
    loadFileTree();
  }, [loadFileTree]);

  // Reset open file preview cleanly when switching workspaces
  useEffect(() => {
    if (fileAbortRef.current) {
      fileAbortRef.current.abort();
      fileAbortRef.current = null;
    }
    fileReqSeqRef.current += 1;
    setSelectedFile(null);
    setFileContent("");
    setFileMetadata(null);
    setFileError("");
    setFileLoading(false);
    setCopiedFile(false);
    setInspectorTab("job");
  }, [workspaceType, selectedLaptopId]);

  const closeFileViewer = useCallback(() => {
    if (fileAbortRef.current) {
      fileAbortRef.current.abort();
      fileAbortRef.current = null;
    }
    fileReqSeqRef.current += 1;
    setSelectedFile(null);
    setFileContent("");
    setFileMetadata(null);
    setFileError("");
    setFileLoading(false);
    setCopiedFile(false);
    setInspectorTab("job");
  }, []);

  // Memoize hierarchical tree structure
  const hierarchicalTree = useMemo(() => buildFileTree(fileTree), [fileTree]);

  // Automatically expand top-level folders on initial load
  useEffect(() => {
    if (hierarchicalTree.length > 0) {
      const initial = {};
      hierarchicalTree.forEach((item) => {
        if (item.is_dir) initial[item.path] = true;
      });
      setExpandedDirs((prev) => ({ ...initial, ...prev }));
    }
  }, [hierarchicalTree]);

  const toggleDir = (dirPath) => {
    setExpandedDirs((prev) => ({
      ...prev,
      [dirPath]: !prev[dirPath],
    }));
  };

  // Read selected file & metadata (strictly read-only via /read and /file-info)
  const handleSelectFile = async (filePath) => {
    if (fileAbortRef.current) {
      fileAbortRef.current.abort();
    }
    const controller = new AbortController();
    fileAbortRef.current = controller;
    const reqSeq = ++fileReqSeqRef.current;

    setSelectedFile(filePath);
    setInspectorTab("file");
    setFileLoading(true);
    setFileError("");
    setFileContent("");
    setFileMetadata(null);
    setCopiedFile(false);

    const targetWsId = workspaceType === "laptop" ? selectedLaptopId : "cloud";
    if (!targetWsId) {
      setFileError("Select an online workspace before inspecting files.");
      setFileLoading(false);
      return;
    }

    try {
      const [readRes, infoRes] = await Promise.allSettled([
        api.readWorkspaceFile(auth, targetWsId, filePath, controller.signal),
        api.getWorkspaceFileInfo(auth, targetWsId, filePath, controller.signal),
      ]);

      if (fileReqSeqRef.current !== reqSeq || controller.signal.aborted) {
        return;
      }

      if (readRes.status === "rejected") {
        const err = readRes.reason;
        if (err?.name === "AbortError" || err?.status === 408 && controller.signal.aborted) {
          return;
        }
        setFileError(err?.message || "Failed to load file content.");
        if (infoRes.status === "fulfilled" && infoRes.value?.exists) {
          setFileMetadata({
            path: infoRes.value.path || filePath,
            size: infoRes.value.size,
            sha256: infoRes.value.sha256,
            mtime: infoRes.value.mtime,
            is_redacted: false,
          });
        }
        return;
      }

      const data = readRes.value || {};
      const info = infoRes.status === "fulfilled" ? infoRes.value || {} : {};
      setFileContent(data.content ?? "");
      setFileMetadata({
        path: data.path || filePath,
        size: data.size ?? info.size,
        sha256: data.sha256 || info.sha256,
        mtime: info.mtime,
        is_redacted: Boolean(data.is_redacted),
      });
    } catch (err) {
      if (fileReqSeqRef.current === reqSeq && err?.name !== "AbortError") {
        setFileError(err?.message || "Failed to load file content.");
      }
    } finally {
      if (fileReqSeqRef.current === reqSeq) {
        setFileLoading(false);
      }
    }
  };

  const handleCopyFileContent = async () => {
    if (!fileContent) return;
    try {
      await navigator.clipboard.writeText(fileContent);
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  // Run tests directly on connected laptop workspace
  const handleRunWorkspaceTests = async () => {
    if (!selectedLaptopId || testingWorkspace) return;
    setTestingWorkspace(true);
    setTestResult(null);
    try {
      const res = await api.runWorkspaceTests(auth, selectedLaptopId, null);
      setTestResult(res);
    } catch (err) {
      setTestResult({
        success: false,
        exit_code: 1,
        stderr: err.message || "Failed to execute workspace tests.",
      });
    } finally {
      setTestingWorkspace(false);
    }
  };

  // Submit AI Development Request
  const handleSubmitPrompt = async (e) => {
    if (e) e.preventDefault();
    if (!promptInput.trim() || submitting) return;

    setSubmitting(true);
    setApplyError("");
    setRollbackSuccess("");
    try {
      if (workspaceType === "laptop" && !selectedLaptopId) {
        setApplyError("Please select an online laptop workspace before submitting.");
        setSubmitting(false);
        return;
      }
      const targetLaptop = workspaceType === "laptop" ? selectedLaptopId : null;
      const newJob = await api.createDevRequest(auth, promptInput.trim(), workspaceType, targetLaptop);
      setActiveJob(newJob);
      setInspectorTab("job");
      setPromptInput("");
      // Poll for completion
      const pollInterval = setInterval(async () => {
        try {
          const updated = await api.getDevJob(auth, newJob.job_id);
          setActiveJob(updated);
          if (["awaiting_approval", "applied", "failed", "tested"].includes(updated.status)) {
            clearInterval(pollInterval);
            refreshJobs();
          }
        } catch {
          clearInterval(pollInterval);
        }
      }, 1500);
    } catch (err) {
      setApplyError(err.message || "Failed to create development request.");
    } finally {
      setSubmitting(false);
    }
  };

  // Select a recovered workspace patch directly
  const handleSelectWorkspacePatch = (patch) => {
    setInspectorTab("job");
    setActiveJob({
      job_id: patch.patch_id,
      patch_id: patch.patch_id,
      title: patch.title || patch.patch_id,
      description: patch.description,
      request_text: patch.title || patch.description || patch.patch_id,
      workspace_type: "laptop",
      workspace_id: selectedLaptopId,
      status: String(patch.status || "").toLowerCase() === "awaiting_approval" ? "awaiting_approval" : String(patch.status || "").toLowerCase(),
      content_hash: patch.content_hash,
      diffs: patch.validation?.file_diffs || [],
      validation: patch.validation,
      created_at: patch.created_at,
      updated_at: patch.updated_at,
      is_workspace_patch: true,
    });
  };

  // Apply Patch with Master Passphrase
  const handleApplyPatch = async () => {
    if (!activeJob || !passphraseInput.trim() || applying) return;
    setApplying(true);
    setApplyError("");
    const enteredPassphrase = passphraseInput.trim();
    // Immediately clear passphrase input from UI state
    setPassphraseInput("");

    try {
      if (activeJob.is_workspace_patch) {
        const wsId = activeJob.workspace_id || selectedLaptopId;
        await api.approveWorkspacePatch(auth, wsId, activeJob.patch_id, enteredPassphrase);
        const applyRes = await api.applyWorkspacePatch(auth, wsId, activeJob.patch_id, enteredPassphrase);
        setActiveJob((prev) => ({
          ...prev,
          status: "applied",
          applied_at: applyRes?.applied_at || new Date().toISOString(),
        }));
        refreshWorkspacePatches();
        refreshJobs();
        refreshCheckpoints();
        return;
      }

      try {
        const updated = await api.applyDevJob(auth, activeJob.job_id, enteredPassphrase, true);
        setActiveJob(updated);
      } catch (jobErr) {
        // Fallback: If development job record is absent/lost, use direct workspace patch endpoints
        if (
          (jobErr.message?.includes("not found") || jobErr.message?.includes("Job not found")) &&
          activeJob.patch_id &&
          activeJob.workspace_type === "laptop"
        ) {
          const wsId = activeJob.workspace_id || selectedLaptopId;
          await api.approveWorkspacePatch(auth, wsId, activeJob.patch_id, enteredPassphrase);
          const applyRes = await api.applyWorkspacePatch(auth, wsId, activeJob.patch_id, enteredPassphrase);
          setActiveJob((prev) => ({
            ...prev,
            status: "applied",
            applied_at: applyRes?.applied_at || new Date().toISOString(),
          }));
        } else {
          throw jobErr;
        }
      }

      refreshJobs();
      refreshWorkspacePatches();
      refreshCheckpoints();
    } catch (err) {
      setApplyError(err.message || "Approval or patch application failed.");
    } finally {
      setApplying(false);
    }
  };

  // Rollback Job
  const handleRollback = async (jobId) => {
    if (!passphraseInput.trim()) {
      setApplyError("Master Passphrase is required to authorize rollback.");
      return;
    }
    setApplying(true);
    setApplyError("");
    setRollbackSuccess("");
    const enteredPassphrase = passphraseInput.trim();
    setPassphraseInput(""); // Immediately clear passphrase from state

    try {
      if (activeJob?.is_workspace_patch) {
        const wsId = activeJob.workspace_id || selectedLaptopId;
        await api.rollbackWorkspacePatch(auth, wsId, activeJob.patch_id, enteredPassphrase);
        setActiveJob((prev) => ({ ...prev, status: "rolled_back" }));
        setRollbackSuccess(`Successfully rolled back Patch ${activeJob.patch_id}`);
        refreshWorkspacePatches();
        refreshCheckpoints();
        return;
      }

      const updated = await api.rollbackDevJob(auth, jobId, enteredPassphrase, "PWA Rollback");
      setActiveJob(updated);
      setRollbackSuccess(`Successfully rolled back Job ${jobId}`);
      refreshJobs();
      refreshWorkspacePatches();
      refreshCheckpoints();
    } catch (err) {
      setApplyError(err.message || "Rollback failed.");
    } finally {
      setApplying(false);
    }
  };

  // Status color helpers
  const getStatusBadge = (status) => {
    const s = String(status || "").toLowerCase();
    switch (s) {
      case "awaiting_approval":
        return <span className="px-2 py-0.5 rounded text-xs bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse">AWAITING APPROVAL</span>;
      case "approved":
        return <span className="px-2 py-0.5 rounded text-xs bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">APPROVED</span>;
      case "applied":
        return <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">APPLIED</span>;
      case "tested":
        return <span className="px-2 py-0.5 rounded text-xs bg-cyan-500/20 text-cyan-400 border border-cyan-500/40">TESTED & VERIFIED</span>;
      case "failed":
        return <span className="px-2 py-0.5 rounded text-xs bg-rose-500/20 text-rose-400 border border-rose-500/40">FAILED</span>;
      case "rolled_back":
        return <span className="px-2 py-0.5 rounded text-xs bg-purple-500/20 text-purple-400 border border-purple-500/40">ROLLED BACK</span>;
      case "generating":
      case "analyzing":
        return <span className="px-2 py-0.5 rounded text-xs bg-blue-500/20 text-blue-400 border border-blue-500/40 animate-spin">PROCESSING</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-xs bg-slate-800 text-slate-400 border border-slate-700">{status || "PENDING"}</span>;
    }
  };

  const currentLaptop = workspaces.find((w) => w.workspace_id === selectedLaptopId);

  return (
    <div className="flex flex-col h-full space-y-4 text-slate-200">
      {/* Top Banner: Workspace Selector & Status */}
      <div className="flex flex-wrap items-center justify-between p-4 rounded-xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400">
            <Code2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold font-['Orbitron'] text-cyan-400 tracking-wider">
              DEVELOPMENT STUDIO
            </h1>
            <p className="text-xs text-slate-400 font-['Rajdhani']">
              Autonomous Self-Coding & Workspace Architecture
            </p>
          </div>
        </div>

        {/* Workspace Mode Switcher */}
        <div className="flex items-center space-x-2 mt-2 sm:mt-0">
          <div className="inline-flex p-1 rounded-lg bg-slate-950 border border-slate-800">
            <button
              onClick={() => setWorkspaceType("cloud")}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                workspaceType === "cloud"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Cloud Server</span>
            </button>
            <button
              onClick={() => setWorkspaceType("laptop")}
              className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all ${
                workspaceType === "laptop"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>Laptop Workspace</span>
            </button>
          </div>

          {/* Status Indicator */}
          {workspaceType === "cloud" ? (
            <div className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Cloud Online</span>
            </div>
          ) : (
            <div className="flex items-center space-x-2">
              <select
                value={selectedLaptopId}
                onChange={(e) => setSelectedLaptopId(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-md px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-cyan-500"
              >
                {workspaces.map((ws) => (
                  <option key={ws.workspace_id} value={ws.workspace_id}>
                    {ws.workspace_id} ({ws.is_online ? "Online" : "Offline"})
                  </option>
                ))}
                {workspaces.length === 0 && <option value="">No Laptop Connected</option>}
              </select>
              <div
                className={`flex items-center space-x-1.5 px-2 py-1 rounded text-xs font-semibold ${
                  currentLaptop?.is_online
                    ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/30"
                    : "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${currentLaptop?.is_online ? "bg-emerald-400 animate-pulse" : "bg-rose-400"}`} />
                <span>{currentLaptop?.is_online ? "Connected" : "Disconnected"}</span>
              </div>
            </div>
          )}

          <button
            onClick={() => { refreshWorkspaces(); loadFileTree(); refreshJobs(); refreshWorkspacePatches(); }}
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Refresh Status"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Grid: Left File Explorer / History - Right AI Chat & Diff Viewer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1 min-h-0">
        {/* Left Column: Explorer & History (4 cols) */}
        <div className="lg:col-span-4 flex flex-col space-y-4 min-h-0">
          {/* File Explorer */}
          <div className="flex-1 flex flex-col p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md overflow-hidden min-h-[300px]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800/80">
              <div className="flex items-center space-x-2 text-xs font-bold text-slate-300 tracking-wider">
                <FolderTree className="w-4 h-4 text-cyan-400" />
                <span>WORKSPACE EXPLORER</span>
              </div>
              <div className="flex items-center space-x-2">
                {workspaceType === "laptop" && selectedLaptopId && (
                  <button
                    onClick={handleRunWorkspaceTests}
                    disabled={testingWorkspace}
                    className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 text-[10px] font-semibold flex items-center space-x-1 disabled:opacity-40 transition-all"
                    title="Execute test suite directly on connected laptop"
                  >
                    <Play className="w-3 h-3" />
                    <span>{testingWorkspace ? "Running..." : "Run Tests"}</span>
                  </button>
                )}
                <span className="text-[10px] text-slate-400">
                  {fileTree.length} items
                </span>
              </div>
            </div>

            {/* Test Execution Output Banner */}
            {testResult && (
              <div className={`mt-2 p-2.5 rounded-lg border text-xs font-mono flex flex-col space-y-1 ${
                testResult.success
                  ? "bg-emerald-950/40 border-emerald-500/40 text-emerald-300"
                  : "bg-rose-950/40 border-rose-500/40 text-rose-300"
              }`}>
                <div className="flex items-center justify-between font-bold text-[11px]">
                  <div className="flex items-center space-x-1.5">
                    {testResult.success ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-400" />
                    )}
                    <span>TESTS {testResult.success ? "PASSED" : "FAILED"} (Exit {testResult.exit_code})</span>
                  </div>
                  <button
                    onClick={() => setTestResult(null)}
                    className="text-slate-400 hover:text-slate-200 text-[10px]"
                  >
                    ✕
                  </button>
                </div>
                {testResult.stderr && (
                  <pre className="text-[10px] max-h-24 overflow-y-auto whitespace-pre-wrap text-slate-400">
                    {testResult.stderr}
                  </pre>
                )}
              </div>
            )}

            <div className="flex-1 overflow-y-auto mt-2 space-y-0.5 pr-1 font-mono text-xs">
              {hierarchicalTree.length > 0 ? (
                hierarchicalTree.map((node) => (
                  <TreeNode
                    key={node.path}
                    node={node}
                    depth={0}
                    selectedFile={selectedFile}
                    onSelectFile={handleSelectFile}
                    expandedDirs={expandedDirs}
                    onToggleDir={toggleDir}
                  />
                ))
              ) : (
                <div className="text-center py-8 text-xs text-slate-400">
                  {wsLoading ? "Loading directory..." : "No files available."}
                </div>
              )}
            </div>

            {/* Category C Protection Notice */}
            <div className="mt-3 pt-2 border-t border-slate-800/60 flex items-center space-x-2 text-[10px] text-slate-400">
              <Shield className="w-3.5 h-3.5 text-emerald-400 flex-shrink-0" />
              <span>Category C secrets (.env, keys, DBs) are strictly protected.</span>
            </div>
          </div>

          {/* Activity / Jobs History */}
          <div className="h-64 flex flex-col p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 backdrop-blur-md overflow-hidden">
            <div className="flex items-center space-x-2 pb-2 border-b border-slate-800/80 text-xs font-bold text-slate-300 tracking-wider">
              <History className="w-4 h-4 text-cyan-400" />
              <span>DEVELOPMENT JOBS</span>
            </div>
            <div className="flex-1 overflow-y-auto mt-2 space-y-2 pr-1">
              {jobs.map((j) => (
                <button
                  key={j.job_id}
                  onClick={() => { setActiveJob(j); setInspectorTab("job"); }}
                  className={`w-full p-2.5 rounded-lg text-left border transition-all ${
                    activeJob?.job_id === j.job_id && inspectorTab === "job"
                      ? "bg-slate-800/80 border-cyan-500/40 shadow-sm"
                      : "bg-slate-950/40 border-slate-800/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-mono text-cyan-400 font-bold">{j.job_id}</span>
                    {getStatusBadge(j.status)}
                  </div>
                  <div className="text-xs text-slate-300 truncate font-medium">
                    {j.title || j.request_text}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between">
                    <span>
                      {new Date(j.created_at).toLocaleTimeString()} • {j.workspace_type}
                      {j.workspace_id ? ` (${j.workspace_id})` : ""}
                    </span>
                    {j.status === "failed" && j.error && (
                      <span className="text-rose-400 font-mono truncate max-w-[130px]" title={j.error}>
                        Error: {j.error}
                      </span>
                    )}
                  </div>
                </button>
              ))}
              {jobs.length === 0 && (
                <div className="text-center py-6 text-xs text-slate-400">
                  No development jobs recorded.
                </div>
              )}
            </div>
          </div>

          {/* Recovered Workspace Patches (if laptop workspace active) */}
          {workspaceType === "laptop" && workspacePatches.length > 0 && (
            <div className="h-44 flex flex-col p-4 rounded-xl bg-slate-900/60 border border-cyan-500/30 backdrop-blur-md overflow-hidden">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800/80 text-xs font-bold text-cyan-300 tracking-wider">
                <div className="flex items-center space-x-2">
                  <Shield className="w-4 h-4 text-cyan-400" />
                  <span>WORKSPACE PATCHES</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono">
                  {workspacePatches.length} active
                </span>
              </div>
              <div className="flex-1 overflow-y-auto mt-2 space-y-2 pr-1">
                {workspacePatches.map((p) => (
                  <button
                    key={p.patch_id}
                    onClick={() => handleSelectWorkspacePatch(p)}
                    className={`w-full p-2 rounded-lg text-left border transition-all ${
                      activeJob?.patch_id === p.patch_id
                        ? "bg-slate-800/80 border-cyan-500/50 shadow-sm"
                        : "bg-slate-950/40 border-slate-800/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-mono text-cyan-400 font-bold truncate max-w-[140px]">{p.patch_id}</span>
                      {getStatusBadge(p.status)}
                    </div>
                    <div className="text-xs text-slate-300 truncate font-medium">
                      {p.title || (p.files && p.files.join(", ")) || "Staged Patch"}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between">
                      <span>{p.files ? `${p.files.length} file(s)` : ""}</span>
                      <span className="text-amber-400/90 font-mono">Passphrase Gate Ready</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: AI Dev Chat, Diff Viewer & Passphrase Gate (8 cols) */}
        <div className="lg:col-span-8 flex flex-col space-y-4 min-h-0">
          {/* AI Development Prompt Bar */}
          <form
            onSubmit={handleSubmitPrompt}
            className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md flex flex-col space-y-3"
          >
            <div className="flex items-center space-x-2 text-xs font-semibold text-cyan-400">
              <Terminal className="w-4 h-4" />
              <span>INSTRUCT F.R.I.D.A.Y. (Natural Language Self-Coding)</span>
            </div>

            <div className="relative">
              <textarea
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="e.g. Create a new device status API endpoint in app/device.py or fix the scheduler bug..."
                rows={2}
                disabled={submitting}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 pr-12 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-cyan-500 font-mono resize-none"
              />
              <button
                type="submit"
                disabled={submitting || !promptInput.trim()}
                className="absolute right-3 bottom-3 p-2 rounded-md bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 disabled:opacity-40 transition-all"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>

            {/* Suggestion Chips */}
            <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
              <span className="text-slate-400 self-center">Try:</span>
              <button
                type="button"
                onClick={() => setPromptInput("Create a new device status API endpoint")}
                className="px-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/60 transition-colors"
              >
                + Device Status Endpoint
              </button>
              <button
                type="button"
                onClick={() => setPromptInput("Add a self-healing health check task to scheduler")}
                className="px-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/60 transition-colors"
              >
                + Scheduler Health Task
              </button>
              <button
                type="button"
                onClick={() => setPromptInput("Explain how cognitive behavior coordinator handles alerts")}
                className="px-2.5 py-1 rounded-full bg-slate-800/60 hover:bg-slate-700/60 text-slate-300 border border-slate-700/60 transition-colors"
              >
                + Explain Cognitive Engine
              </button>
            </div>
          </form>

          {/* Active Job Inspector & Read-Only File Content Viewer */}
          <div className="flex-1 flex flex-col p-4 rounded-xl bg-slate-900/80 border border-slate-800 shadow-xl backdrop-blur-md overflow-hidden min-h-[420px]">
            {activeJob && selectedFile && (
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-800/80 gap-2 flex-wrap">
                <div className="inline-flex p-1 rounded-lg bg-slate-950 border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setInspectorTab("file")}
                    className={`flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      inspectorTab === "file"
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span className="truncate max-w-[180px]">File: {selectedFile.split("/").pop()}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setInspectorTab("job")}
                    className={`flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                      inspectorTab === "job"
                        ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    <Code2 className="w-3.5 h-3.5" />
                    <span>Job: {activeJob.job_id}</span>
                  </button>
                </div>
                <span className="text-[10px] font-mono text-slate-400">
                  {inspectorTab === "file" ? "Viewing workspace file (Read-Only)" : "Inspecting development job"}
                </span>
              </div>
            )}
            {(inspectorTab === "file" && selectedFile) ? (
              <div className="flex-1 flex flex-col space-y-3 overflow-hidden">
                <div className="flex items-center justify-between pb-3 border-b border-slate-800 gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    <FileCode className="w-5 h-5 text-cyan-400 flex-shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2 flex-wrap gap-y-1">
                        <span className="font-mono text-xs font-bold text-cyan-300 truncate">{selectedFile}</span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 border border-slate-700 flex items-center space-x-1">
                          <Eye className="w-3 h-3 text-cyan-400" />
                          <span>READ-ONLY</span>
                        </span>
                      </div>
                      {fileMetadata && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-400 mt-1 font-mono">
                          {fileMetadata.size !== undefined && (
                            <span>
                              Size: {fileMetadata.size >= 1024 ? `${(fileMetadata.size / 1024).toFixed(1)} KB` : `${fileMetadata.size} B`}
                            </span>
                          )}
                          {fileMetadata.sha256 && (
                            <span title={fileMetadata.sha256}>
                              SHA: <span className="text-slate-300">{fileMetadata.sha256.substring(0, 12)}...</span>
                            </span>
                          )}
                          {fileMetadata.mtime && (
                            <span>
                              Modified: {new Date(fileMetadata.mtime * 1000).toLocaleString()}
                            </span>
                          )}
                          {fileMetadata.is_redacted && (
                            <span className="text-amber-400 flex items-center space-x-1">
                              <Shield className="w-3 h-3 inline" />
                              <span>Secrets Redacted</span>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center space-x-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={handleCopyFileContent}
                      disabled={!fileContent || !!fileError || fileLoading}
                      className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold flex items-center space-x-1 disabled:opacity-40 transition-colors"
                      title="Copy file content"
                    >
                      {copiedFile ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedFile ? "Copied" : "Copy"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={closeFileViewer}
                      className="p-1 rounded text-slate-400 hover:text-slate-200 transition-colors"
                      title="Close preview"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {fileError ? (
                  <div className="p-4 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-200 text-xs flex items-start space-x-2.5">
                    <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-bold text-rose-300">Unable to display file</div>
                      <div className="font-mono text-[11px] text-rose-200/90 break-words">{fileError}</div>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 overflow-auto bg-slate-950/80 rounded-lg p-3 border border-slate-800/80 font-mono text-xs text-slate-300 select-text">
                    {fileLoading ? (
                      <div className="text-center py-12 text-slate-400">Loading file content...</div>
                    ) : fileContent ? (
                      <div className="min-w-max">
                        {fileContent.split("\n").map((line, idx) => (
                          <div key={idx} className="flex hover:bg-slate-900/60 leading-5">
                            <span className="w-11 pr-3 text-right select-none text-slate-500 flex-shrink-0">
                              {idx + 1}
                            </span>
                            <span className="whitespace-pre text-slate-200">{line}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-slate-400 italic"># File is empty</div>
                    )}
                  </div>
                )}
              </div>
            ) : activeJob ? (
              <div className="flex-1 flex flex-col space-y-4 overflow-y-auto pr-1">
                {/* Job Metadata Header */}
                <div className="flex flex-wrap items-center justify-between pb-3 border-b border-slate-800 gap-2">
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-sm font-bold font-mono text-cyan-400">{activeJob.job_id}</span>
                      {getStatusBadge(activeJob.status)}
                    </div>
                    <h2 className="text-base font-semibold text-slate-100 mt-1">
                      {activeJob.title || activeJob.request_text}
                    </h2>
                    {activeJob.description && (
                      <p className="text-xs text-slate-400 mt-0.5">{activeJob.description}</p>
                    )}
                  </div>

                  {/* Patch ID & Content Hash */}
                  {activeJob.patch_id && (
                    <div className="text-right text-[11px] font-mono text-slate-400">
                      <div>Patch: <span className="text-slate-300">{activeJob.patch_id}</span></div>
                      {activeJob.content_hash && (
                        <div title={activeJob.content_hash}>
                          Hash: <span className="text-cyan-400">{activeJob.content_hash.substring(0, 12)}...</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Failed Job Error Banner */}
                {activeJob.status === "failed" && activeJob.error && (
                  <div className="p-3.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start space-x-2.5 shadow-md">
                    <AlertTriangle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="font-bold text-rose-300 flex items-center space-x-1.5">
                        <span>DEVELOPMENT JOB FAILED</span>
                      </div>
                      <div className="font-mono text-[11px] text-rose-200/90 bg-rose-950/40 p-2.5 rounded border border-rose-900/60 whitespace-pre-wrap break-words">
                        {activeJob.error}
                      </div>
                    </div>
                  </div>
                )}

                {/* Validation Status Cards */}
                {activeJob.validation && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center space-x-2 text-xs">
                      {activeJob.validation.ast_syntax_clean ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      )}
                      <span>AST Syntax</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center space-x-2 text-xs">
                      {activeJob.validation.secret_leakage_clean ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      )}
                      <span>Secrets Clean</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center space-x-2 text-xs">
                      {activeJob.validation.category_a_clean ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      )}
                      <span>Category A Safe</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-slate-950 border border-slate-800 flex items-center space-x-2 text-xs">
                      {activeJob.validation.category_c_clean ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <XCircle className="w-4 h-4 text-rose-400" />
                      )}
                      <span>Category C Safe</span>
                    </div>
                  </div>
                )}

                {/* Unified Diff Viewer */}
                <div className="flex-1 flex flex-col space-y-2">
                  <div className="text-xs font-bold text-slate-300 tracking-wider flex items-center justify-between">
                    <span>UNIFIED CODE DIFF</span>
                    <span className="text-[11px] text-slate-400 font-normal">
                      {activeJob.diffs?.length || 0} file(s) modified
                    </span>
                  </div>

                  <div className="space-y-3 font-mono text-xs">
                    {activeJob.diffs && activeJob.diffs.length > 0 ? (
                      activeJob.diffs.map((d, idx) => (
                        <div key={idx} className="rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
                          <div className="bg-slate-900/80 px-3 py-2 border-b border-slate-800 flex items-center justify-between text-xs font-medium">
                            <span className="text-cyan-400">{d.path}</span>
                            <div className="flex space-x-3 text-[11px]">
                              <span className="text-emerald-400">+{d.lines_added || 0}</span>
                              <span className="text-rose-400">-{d.lines_removed || 0}</span>
                            </div>
                          </div>
                          <div className="p-3 overflow-x-auto max-h-64 whitespace-pre text-[11px]">
                            {d.diff_unified ? (
                              d.diff_unified.split("\n").map((line, lidx) => {
                                const isAdd = line.startsWith("+") && !line.startsWith("+++");
                                const isRem = line.startsWith("-") && !line.startsWith("---");
                                const isHunk = line.startsWith("@@");
                                return (
                                  <div
                                    key={lidx}
                                    className={`${
                                      isAdd
                                        ? "bg-emerald-950/40 text-emerald-300"
                                        : isRem
                                        ? "bg-rose-950/40 text-rose-300"
                                        : isHunk
                                        ? "text-cyan-400/80 font-bold"
                                        : "text-slate-400"
                                    }`}
                                  >
                                    {line}
                                  </div>
                                );
                              })
                            ) : (
                              <span className="text-slate-400 italic">No textual difference</span>
                            )}
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-slate-400 bg-slate-950/40 rounded-lg border border-slate-800/60">
                        {activeJob.status === "generating" ? (
                          "F.R.I.D.A.Y. is inspecting workspace and crafting code changes..."
                        ) : activeJob.status === "failed" ? (
                          <div className="space-y-2 max-w-md mx-auto px-4">
                            <div className="text-rose-400 font-semibold flex items-center justify-center space-x-1.5">
                              <AlertTriangle className="w-4 h-4 text-rose-400" />
                              <span>Generation Failed</span>
                            </div>
                            <div className="text-[11px] text-rose-300/80 font-mono break-words">
                              {activeJob.error || "No diffs generated for this job."}
                            </div>
                          </div>
                        ) : (
                          "No diffs generated for this job."
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Test Run Output */}
                {activeJob.tests_run && (
                  <div className="rounded-lg bg-slate-950 border border-slate-800 p-3">
                    <div className="flex items-center justify-between text-xs mb-2">
                      <span className="font-bold text-slate-200">AUTOMATED TEST SUITE</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${activeJob.tests_run.success ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/40" : "bg-rose-500/20 text-rose-400 border border-rose-500/40"}`}>
                        {activeJob.tests_run.success ? "PASSED" : "FAILED"}
                      </span>
                    </div>
                    {activeJob.tests_run.stderr && (
                      <pre className="text-[11px] font-mono text-slate-300 whitespace-pre-wrap max-h-36 overflow-y-auto bg-slate-900/50 p-2 rounded">
                        {activeJob.tests_run.stderr}
                      </pre>
                    )}
                  </div>
                )}

                {/* Error Banner */}
                {applyError && (
                  <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{applyError}</span>
                  </div>
                )}

                {/* Success Banner */}
                {rollbackSuccess && (
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center space-x-2">
                    <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                    <span>{rollbackSuccess}</span>
                  </div>
                )}

                {/* Approval & Action Bar */}
                {(String(activeJob.status || "").toLowerCase() === "awaiting_approval" || String(activeJob.status || "").toLowerCase() === "approved") && (
                  <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/40 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="flex items-center space-x-2.5">
                      <Lock className="w-5 h-5 text-amber-400 flex-shrink-0" />
                      <div>
                        <div className="text-xs font-bold text-amber-300">MASTER PASSPHRASE GATE</div>
                        <div className="text-[11px] text-slate-400">Required to apply changes to repository</div>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 w-full sm:w-auto">
                      <input
                        type="password"
                        value={passphraseInput}
                        onChange={(e) => setPassphraseInput(e.target.value)}
                        placeholder="Enter Master Passphrase..."
                        className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-cyan-500 font-mono w-full sm:w-48"
                      />
                      <button
                        onClick={handleApplyPatch}
                        disabled={applying || !passphraseInput.trim()}
                        className="px-4 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30 font-semibold text-xs transition-all flex items-center space-x-1.5 disabled:opacity-40 whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{applying ? "Applying..." : "Apply Patch"}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Rollback Action Bar */}
                {(String(activeJob.status || "").toLowerCase() === "applied" || String(activeJob.status || "").toLowerCase() === "tested") && (
                  <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3">
                    <div className="text-xs text-slate-400">
                      Applied to repository. A safety checkpoint tag was created.
                    </div>
                    <div className="flex items-center space-x-2 w-full sm:w-auto">
                      <input
                        type="password"
                        value={passphraseInput}
                        onChange={(e) => setPassphraseInput(e.target.value)}
                        placeholder="Master Passphrase..."
                        className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-200 placeholder-slate-400 focus:outline-none focus:border-cyan-500 font-mono w-full sm:w-40"
                      />
                      <button
                        onClick={() => handleRollback(activeJob.job_id || activeJob.patch_id)}
                        disabled={applying || !passphraseInput.trim()}
                        className="px-3 py-1 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/40 hover:bg-purple-500/30 text-xs font-semibold flex items-center space-x-1.5 transition-all disabled:opacity-40"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rollback</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-3">
                <Code2 className="w-12 h-12 text-slate-400/40" />
                <h3 className="text-sm font-bold font-['Orbitron'] text-slate-300">
                  NO ACTIVE DEVELOPMENT JOB
                </h3>
                <p className="text-xs text-slate-400 max-w-sm">
                  Enter an instruction above or select a past development job from the history list to inspect its diffs, validations, and approval status.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
