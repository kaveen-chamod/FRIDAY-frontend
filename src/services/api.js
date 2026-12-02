/**
 * F.R.I.D.A.Y. Tactical HUD — Core API Service
 * 
 * Strict architectural rules:
 * - Centralized API base URL
 * - In-memory auth token injection (Authorization: Bearer <token>)
 * - Speaker Token (X-Friday-Speaker-Token) and Master Passphrase (X-Friday-Master-Passphrase) support
 * - Never logs secrets or tokens
 * - Structured error handling with status codes
 * - AbortController and timeout support
 */

const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

export function apiUrl(path) {
  if (!path) return API_BASE;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

/**
 * Universal fetch wrapper with security headers, timeouts, and error formatting
 */
export async function apiRequest(path, {
  auth = {},
  method = "GET",
  body = null,
  headers = {},
  timeoutMs = 15000,
  signal = null,
} = {}) {
  const reqHeaders = new Headers(headers);

  // Inject authentication credentials if provided
  if (auth?.token) {
    reqHeaders.set("Authorization", `Bearer ${auth.token}`);
  }
  if (auth?.speakerToken) {
    reqHeaders.set("X-Friday-Speaker-Token", auth.speakerToken);
  }
  if (auth?.masterPassphrase) {
    reqHeaders.set("X-Friday-Master-Passphrase", auth.masterPassphrase);
  }

  // Handle body formatting
  let requestBody = body;
  if (body && !(body instanceof FormData) && !(body instanceof Blob) && typeof body === "object") {
    reqHeaders.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }

  // Setup timeout abort signal
  const controller = new AbortController();
  const effectiveSignal = signal || controller.signal;
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  let response;
  try {
    response = await fetch(apiUrl(path), {
      method,
      headers: reqHeaders,
      body: requestBody,
      signal: effectiveSignal,
    });
  } catch (err) {
    window.clearTimeout(timeoutId);
    if (err.name === "AbortError") {
      throw new ApiError(`Request timed out after ${timeoutMs / 1000}s`, 408);
    }
    throw new ApiError(`Backend connection failed: ${err.message}`, 0);
  }
  window.clearTimeout(timeoutId);

  // Parse response
  const contentType = response.headers.get("content-type") || "";
  let payload;
  if (contentType.includes("application/json")) {
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
  } else {
    payload = await response.text();
  }

  if (!response.ok) {
    const detail = typeof payload === "object" ? payload?.detail || payload?.message : payload;
    const errorMsg = typeof detail === "string" ? detail : `Request failed with status ${response.status}`;
    throw new ApiError(errorMsg, response.status, payload);
  }

  return payload;
}

// ── Service Endpoints ────────────────────────────────────────────────────────

export const api = {
  // System Health
  health: (auth) => apiRequest("/health", { auth }),

  // Master Authentication & Verification
  verifyMaster: (auth, passphrase) =>
    apiRequest("/api/master/verify", {
      auth,
      method: "POST",
      body: { passphrase },
    }),

  setupMaster: (auth, passphrase) =>
    apiRequest("/api/master/setup", {
      auth,
      method: "POST",
      body: { passphrase },
    }),

  // Voice Profiles & Speaker Authentication
  listVoiceProfiles: (auth) => apiRequest("/api/voice/profiles", { auth }),

  enrollVoiceProfile: (auth, profileDataOrFormData) => {
    let body = profileDataOrFormData;
    if (!(profileDataOrFormData instanceof FormData)) {
      const fd = new FormData();
      fd.append("name", profileDataOrFormData.name || profileDataOrFormData.speakerId || "operator");
      fd.append("role", (profileDataOrFormData.role || "BROTHER").toUpperCase());
      fd.append("master_passphrase", profileDataOrFormData.masterPassphrase || auth?.masterPassphrase || "");
      if (auth?.speakerToken) fd.append("speaker_token", auth.speakerToken);
      const sampleList = profileDataOrFormData.samples || (profileDataOrFormData.audioBlob ? [profileDataOrFormData.audioBlob, profileDataOrFormData.audioBlob] : []);
      sampleList.forEach((sample, i) => {
        if (sample) fd.append("samples", sample, `sample_${i + 1}.wav`);
      });
      body = fd;
    }
    return apiRequest("/api/voice/enroll", {
      auth,
      method: "POST",
      body,
    });
  },

  deleteVoiceProfile: (auth, speakerId) =>
    apiRequest(`/api/voice/profiles/${encodeURIComponent(speakerId)}`, {
      auth,
      method: "DELETE",
    }),

  verifyVoiceProfile: (auth, fileOrBlob) => {
    let body = fileOrBlob;
    if (fileOrBlob instanceof Blob && !(fileOrBlob instanceof FormData)) {
      body = new FormData();
      body.append("file", fileOrBlob, "verify.wav");
    }
    return apiRequest("/api/voice/verify", {
      auth,
      method: "POST",
      body,
    });
  },

  // Action Confirmation Gate
  getConfirmation: (auth) => apiRequest("/api/confirmation", { auth }),

  resolveConfirmation: (auth, accepted) =>
    apiRequest("/api/confirm", {
      auth,
      method: "POST",
      body: { accepted },
    }),

  // AI Assistant Chat (Text & Voice)
  chatText: (auth, message, sessionId = "tactical-hud") =>
    apiRequest("/api/chat-text", {
      auth,
      method: "POST",
      body: {
        message,
        session_id: sessionId,
        speaker_token: auth?.speakerToken || null,
        master_passphrase: auth?.masterPassphrase || null,
      },
    }),

  chat: (auth, message, sessionId = "tactical-hud") =>
    api.chatText(auth, message, sessionId),

  getChatHistory: (auth, sessionId = "tactical-hud", limit = 50) =>
    apiRequest(`/api/chat/history?session_id=${encodeURIComponent(sessionId)}&limit=${limit}`, {
      auth,
      method: "GET",
    }),

  chatVoice: (auth, formData) =>
    apiRequest("/api/chat-voice", {
      auth,
      method: "POST",
      body: formData,
      timeoutMs: 30000,
    }),

  // Vision & 3D Reconstruction
  reconstruct3D: (auth, images, objectType = "general", options = {}) =>
    apiRequest("/api/vision/reconstruct-3d", {
      auth,
      method: "POST",
      body: { images, object_type: objectType },
      timeoutMs: 60000,
      ...options,
    }),

  // Predictive Simulation Center
  submitSimulation: (auth, actionSpec, profile = "STANDARD", seed = null, idempotencyKey = null) =>
    apiRequest("/api/simulation/predict", {
      auth,
      method: "POST",
      body: {
        action_spec: actionSpec,
        profile,
        seed,
        idempotency_key: idempotencyKey,
      },
    }),

  getSimulationJob: (auth, jobId) =>
    apiRequest(`/api/simulation/jobs/${encodeURIComponent(jobId)}`, { auth }),

  cancelSimulationJob: (auth, jobId) =>
    apiRequest(`/api/simulation/jobs/${encodeURIComponent(jobId)}`, {
      auth,
      method: "DELETE",
    }),

  getSimulationStatus: (auth) => apiRequest("/api/simulation/status", { auth }),

  // Digital Twin & Robotics
  getRoboticsStatus: (auth) => apiRequest("/api/robotics/status", { auth }),

  getTwinStatus: (auth) => apiRequest("/api/twin/status", { auth }),

  sendRoboticsTelemetry: (auth, deviceId, state) =>
    apiRequest("/api/robotics/telemetry", {
      auth,
      method: "POST",
      body: {
        device_id: deviceId,
        telemetry_at: new Date().toISOString(),
        state,
      },
    }),

  getWaypoints: (auth) => apiRequest("/api/robotics/waypoints", { auth }),

  addWaypoint: (auth, nameOrObj, coordinate) => {
    let name = nameOrObj;
    let coord = coordinate;
    if (typeof nameOrObj === "object" && nameOrObj !== null) {
      name = nameOrObj.name || nameOrObj.id || "WP-01";
      coord = nameOrObj.coordinate || nameOrObj.coordinates || [0, 0, 0];
    }
    const cleanCoord = Array.isArray(coord) ? coord.slice(0, 3).map((v) => Math.round(Number(v) || 0)) : [0, 0, 0];
    return apiRequest("/api/robotics/waypoints", {
      auth,
      method: "POST",
      body: { name: String(name), coordinate: cleanCoord },
    });
  },

  planPath: (auth, start, goal) =>
    apiRequest("/api/robotics/plan", {
      auth,
      method: "POST",
      body: { start, goal },
    }),

  preflightCheck: (auth, deviceId = "rc_car_01", action = { direction: "STOP" }, path = null) =>
    apiRequest("/api/robotics/preflight", {
      auth,
      method: "POST",
      body: { device_id: deviceId, action, path },
    }),

  updateMap: (auth, width, height, depth = 1, obstacles = []) =>
    apiRequest("/api/robotics/map", {
      auth,
      method: "PUT",
      body: { width, height, depth, obstacles },
    }),

  // Cyber Defense & Forensics
  getDefenseAssets: (auth) => apiRequest("/api/defense/assets", { auth }),

  registerDefenseAsset: (auth, { assetId, assetType, allowedSources = [], permittedActions = [], criticality = "MEDIUM", masterPassphrase }) =>
    apiRequest("/api/defense/assets/register", {
      auth,
      method: "POST",
      body: {
        asset_id: assetId,
        asset_type: assetType,
        allowed_telemetry_sources: allowedSources,
        permitted_defense_actions: permittedActions,
        criticality,
        master_passphrase: masterPassphrase,
      },
    }),

  getActiveThreats: (auth) => apiRequest("/api/defense/threats/active", { auth }),

  getIncidents: (auth, offset = 0, limit = 16) =>
    apiRequest(`/api/defense/incidents?offset=${offset}&limit=${limit}`, { auth }),

  mitigateThreat: (auth, { targetAsset, action, indicator, ttlSeconds = null, masterPassphrase }) =>
    apiRequest("/api/defense/mitigate", {
      auth,
      method: "POST",
      body: {
        target_asset: targetAsset,
        action,
        indicator,
        ttl_seconds: ttlSeconds,
        master_passphrase: masterPassphrase,
      },
    }),

  // Ambient & Proactive Intelligence
  getAmbientConsent: (auth) => apiRequest("/api/ambient/consent", { auth }),

  setAmbientConsent: (auth, enabled) =>
    apiRequest("/api/ambient/consent", {
      auth,
      method: "POST",
      body: { enabled },
    }),

  sendAmbientObservation: (auth, eventId, source, content) =>
    apiRequest("/api/ambient/observe", {
      auth,
      method: "POST",
      body: { event_id: eventId, source, content },
    }),

  getProactiveStatus: (auth) => apiRequest("/api/proactive/status", { auth }),

  getProactiveConsent: (auth) => apiRequest("/api/proactive/consent", { auth }),

  setProactiveConsent: (auth, enabled) =>
    apiRequest("/api/proactive/consent", {
      auth,
      method: "POST",
      body: { enabled },
    }),

  getProactiveMode: (auth) => apiRequest("/api/proactive/mode", { auth }),

  setProactiveMode: (auth, mode) => {
    const modeMap = {
      silent: "guardian",
      guardian: "guardian",
      advisory: "proactive_assistant",
      proactive_assistant: "proactive_assistant",
      learning: "learning",
      autonomous: "autonomous_development",
      autonomous_development: "autonomous_development",
    };
    const targetMode = modeMap[mode] || mode;
    return apiRequest("/api/proactive/mode", {
      auth,
      method: "POST",
      body: { mode: targetMode },
    });
  },

  getProactiveExperiences: (auth) => apiRequest("/api/proactive/experiences", { auth }),

  sendProactiveFeedback: (auth, eventId, accepted, feedback = "") =>
    apiRequest("/api/self-improvement/feedback", {
      auth,
      method: "POST",
      body: { event_id: eventId, accepted, feedback },
    }),

  // Self-Reflection & Continuous Learning
  getReflectionReport: (auth) => apiRequest("/api/reflection/report", { auth }),

  recordReflectionOutcome: (auth, predictionId, actualSuccess) =>
    apiRequest("/api/reflection/outcomes", {
      auth,
      method: "POST",
      body: { prediction_id: predictionId, actual_success: actualSuccess },
    }),

  getLessons: (auth) => apiRequest("/api/experience/lessons", { auth }),

  recordExperience: (auth, experienceData) =>
    apiRequest("/api/experience/record", {
      auth,
      method: "POST",
      body: experienceData,
    }),

  getCognitivePreferences: (auth) => apiRequest("/api/cognitive/preferences", { auth }),

  updateCognitivePreferences: (auth, preferences) =>
    apiRequest("/api/cognitive/preferences", {
      auth,
      method: "POST",
      body: preferences,
    }),

  getPendingCognitive: (auth) => apiRequest("/api/cognitive/pending", { auth }),

  evaluateCognitiveScenario: (auth, scenario, parameters = {}) =>
    apiRequest("/api/cognitive/evaluate-scenario", {
      auth,
      method: "POST",
      body: { scenario, parameters },
    }),

  // Autonomous Tool Engineering
  getToolManifest: (auth) => apiRequest("/api/tool-maker/manifest", { auth }),

  stageTool: (auth, capability, masterPassphrase = null) =>
    apiRequest("/api/tool-maker/stage", {
      auth,
      method: "POST",
      body: { capability, master_passphrase: masterPassphrase || auth?.masterPassphrase },
    }),

  deployToolProposal: (auth, toolName, masterPassphrase = null) =>
    apiRequest("/api/tool-maker/deploy", {
      auth,
      method: "POST",
      body: { tool_name: toolName, master_passphrase: masterPassphrase || auth?.masterPassphrase },
    }),

  quarantineTool: (auth, toolName, reason = "Operator security quarantine", masterPassphrase = null) =>
    apiRequest("/api/tool-maker/quarantine", {
      auth,
      method: "POST",
      body: { tool_name: toolName, reason, master_passphrase: masterPassphrase || auth?.masterPassphrase },
    }),

  rollbackTool: (auth, toolName, targetStatus = "staged", masterPassphrase = null) =>
    apiRequest("/api/tool-maker/rollback", {
      auth,
      method: "POST",
      body: { tool_name: toolName, target_status: targetStatus, master_passphrase: masterPassphrase || auth?.masterPassphrase },
    }),

  detectMissingCapability: (auth, capability) =>
    apiRequest("/api/tool-maker/detect-missing", {
      auth,
      method: "POST",
      body: { capability },
    }),

  getSelfImprovementMetrics: (auth) => apiRequest("/api/self-improvement/metrics", { auth }),

  getSelfImprovementConfig: (auth) => apiRequest("/api/self-improvement/config", { auth }),

  rollbackSelfImprovement: (auth, reason = "Operator rollback", masterPassphrase = null) =>
    apiRequest("/api/self-improvement/rollback", {
      auth,
      method: "POST",
      body: { reason, master_passphrase: masterPassphrase || auth?.masterPassphrase },
    }),

  // Emergency Succession
  getSuccessionStatus: (auth) => apiRequest("/api/succession/status", { auth }),

  sendSuccessionHeartbeat: (auth, speakerToken = null, masterPassphrase = null) =>
    apiRequest("/api/succession/heartbeat", {
      auth,
      method: "POST",
      body: {
        speaker_token: speakerToken || auth?.speakerToken,
        master_passphrase: masterPassphrase || auth?.masterPassphrase,
      },
    }),

  enrollSuccessor: (auth, targetSpeakerToken, emergencyPassphrase, masterPassphrase = null) =>
    apiRequest("/api/succession/enroll", {
      auth,
      method: "POST",
      body: {
        target_speaker_token: targetSpeakerToken,
        emergency_passphrase: emergencyPassphrase,
        master_passphrase: masterPassphrase || auth?.masterPassphrase,
      },
    }),

  claimSuccession: (auth, { speakerToken, emergencyPassphrase, masterPassphrase, manualEmergency = false, masterSpeakerToken = null } = {}) =>
    apiRequest("/api/succession/claim", {
      auth,
      method: "POST",
      body: {
        speaker_token: speakerToken || auth?.speakerToken,
        emergency_passphrase: emergencyPassphrase,
        master_passphrase: masterPassphrase || auth?.masterPassphrase,
        manual_emergency_trigger: manualEmergency,
        master_speaker_token: masterSpeakerToken || auth?.speakerToken,
      },
    }),

  reclaimSuccession: (auth, speakerToken = null, masterPassphrase = null) =>
    apiRequest("/api/succession/reclaim", {
      auth,
      method: "POST",
      body: {
        speaker_token: speakerToken || auth?.speakerToken,
        master_passphrase: masterPassphrase || auth?.masterPassphrase,
      },
    }),

  // Scheduled Tasks & Reminders
  listScheduledTasks: (auth, includeCompleted = false) =>
    apiRequest(`/api/scheduler/tasks?include_completed=${includeCompleted}`, { auth }),

  createScheduledTask: (auth, taskDescOrObj, timeExpression = "in 1 hour", repeatInterval = null) => {
    let body;
    if (typeof taskDescOrObj === "object" && taskDescOrObj !== null) {
      const desc = taskDescOrObj.task_description || taskDescOrObj.name || taskDescOrObj.title || "Scheduled system task";
      const timeExpr = taskDescOrObj.time_expression || taskDescOrObj.cron_expression || (taskDescOrObj.interval_seconds ? `in ${taskDescOrObj.interval_seconds} seconds` : "in 1 hour");
      const repeat = taskDescOrObj.repeat_interval || (taskDescOrObj.interval_seconds ? `every ${taskDescOrObj.interval_seconds} seconds` : null);
      body = {
        task_description: String(desc),
        time_expression: String(timeExpr),
        repeat_interval: repeat ? String(repeat) : null,
      };
    } else {
      body = {
        task_description: String(taskDescOrObj),
        time_expression: String(timeExpression),
        repeat_interval: repeatInterval ? String(repeatInterval) : null,
      };
    }
    return apiRequest("/api/scheduler/tasks", {
      auth,
      method: "POST",
      body,
    });
  },

  deleteScheduledTask: (auth, taskId) =>
    apiRequest(`/api/scheduler/tasks/${encodeURIComponent(taskId)}`, {
      auth,
      method: "DELETE",
    }),

  // Self-Coding & Development Studio (Stage 3)
  listWorkspaces: (auth) =>
    apiRequest("/api/self-coding/workspaces", { auth }),

  getWorkspaceStatus: (auth, wsId) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/status`, { auth }),

  inspectWorkspaceTree: (auth, wsId, relativePath = "", maxDepth = 5, signal = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/tree`, {
      auth,
      method: "POST",
      body: { relative_path: relativePath, max_depth: maxDepth },
      signal,
    }),

  readWorkspaceFile: (auth, wsId, path, signal = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/read`, {
      auth,
      method: "POST",
      body: { path },
      signal,
    }),

  getWorkspaceFileInfo: (auth, wsId, path, signal = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/file-info`, {
      auth,
      method: "POST",
      body: { path },
      signal,
    }),

  runWorkspaceTests: (auth, wsId, testTarget = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/tests`, {
      auth,
      method: "POST",
      body: { test_target: testTarget },
    }),

  listWorkspacePatches: (auth, wsId, status = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/patches${status ? `?status=${encodeURIComponent(status)}` : ""}`, { auth }),

  getWorkspacePatch: (auth, wsId, patchId) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/patches/${encodeURIComponent(patchId)}`, { auth }),

  approveWorkspacePatch: (auth, wsId, patchId, masterPassphrase, approverId = "pwa_master", expectedContentHash = null) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/patch/approve`, {
      auth,
      method: "POST",
      body: {
        patch_id: patchId,
        master_passphrase: masterPassphrase,
        approver_id: approverId,
        expected_content_hash: expectedContentHash,
      },
    }),

  applyWorkspacePatch: (auth, wsId, patchId, masterPassphrase) =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/patch/apply`, {
      auth,
      method: "POST",
      body: {
        patch_id: patchId,
        master_passphrase: masterPassphrase,
      },
    }),

  rollbackWorkspacePatch: (auth, wsId, patchId, masterPassphrase, reason = "PWA rollback") =>
    apiRequest(`/api/self-coding/workspaces/${encodeURIComponent(wsId)}/patch/rollback`, {
      auth,
      method: "POST",
      body: {
        patch_id: patchId,
        master_passphrase: masterPassphrase,
        reason,
      },
    }),

  createDevRequest: (auth, requestText, workspaceType = "cloud", workspaceId = null) =>
    apiRequest("/api/self-coding/dev/request", {
      auth,
      method: "POST",
      body: {
        request_text: requestText,
        workspace_type: workspaceType,
        workspace_id: workspaceId,
      },
    }),

  listDevJobs: (auth, limit = 50) =>
    apiRequest(`/api/self-coding/dev/jobs?limit=${limit}`, { auth }),

  getDevJob: (auth, jobId) =>
    apiRequest(`/api/self-coding/dev/jobs/${encodeURIComponent(jobId)}`, { auth }),

  applyDevJob: (auth, jobId, masterPassphrase, runTests = true) =>
    apiRequest(`/api/self-coding/dev/jobs/${encodeURIComponent(jobId)}/apply`, {
      auth,
      method: "POST",
      body: {
        master_passphrase: masterPassphrase,
        run_tests: runTests,
      },
    }),

  rollbackDevJob: (auth, jobId, masterPassphrase, reason = "PWA rollback") =>
    apiRequest(`/api/self-coding/dev/jobs/${encodeURIComponent(jobId)}/rollback`, {
      auth,
      method: "POST",
      body: {
        master_passphrase: masterPassphrase,
        reason,
      },
    }),

  explainCode: (auth, path, workspaceType = "cloud", workspaceId = null, query = null) =>
    apiRequest("/api/self-coding/dev/explain", {
      auth,
      method: "POST",
      body: {
        path,
        workspace_type: workspaceType,
        workspace_id: workspaceId,
        query,
      },
    }),

  listCheckpoints: (auth) =>
    apiRequest("/api/self-coding/checkpoints", { auth }),
};

export { API_BASE };
