window.__ModuleLoader__.load({ id: "dsh-skills-sh-manager", factory: (require) => {
var module = { exports: {} };
var exports = module.exports;
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
let react_jsx_runtime = require("react/jsx-runtime");
let react = require("react");
// src/protocol.ts
const PACKAGE_NAME = "dsh-skills-sh-manager";
const ENTRY_ID = "skills-sh-manager";
const API_ROOT = "/api/skills-sh-manager";
// src/client/api.ts
var ApiRequestError = class extends Error {
	status;
	code;
	details;
	constructor(message, status, code, details) {
		super(message);
		this.name = "ApiRequestError";
		this.status = status;
		this.code = code;
		this.details = details;
	}
};
function isApiRequestError(error) {
	return error instanceof ApiRequestError;
}
function resolveApiUrl(path) {
	if (!path.startsWith("/") || typeof document === "undefined") return path;
	try {
		return new URL(path.slice(1), document.baseURI).href;
	} catch {
		return path;
	}
}
var SkillsManagerApi = class {
	fetchImpl;
	constructor(fetchImpl) {
		this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init));
	}
	async requestJson(path, init) {
		let response;
		try {
			response = await this.fetchImpl(resolveApiUrl(path), {
				credentials: "same-origin",
				...init,
				headers: {
					"content-type": "application/json",
					...init?.headers ?? {}
				}
			});
		} catch (error) {
			throw new ApiRequestError(`Network request failed: ${error instanceof Error ? error.message : String(error)}`, 0, "NETWORK_ERROR");
		}
		const payload = await response.json().catch(() => ({}));
		if (!response.ok) throw new ApiRequestError(payload.error || `Request failed with HTTP ${response.status}`, response.status, payload.code || "HTTP_ERROR", payload.details);
		return payload;
	}
	getStatus() {
		return this.requestJson(`${API_ROOT}/status`);
	}
	search(query, limit = 20) {
		const params = new URLSearchParams({
			q: query,
			limit: String(limit)
		});
		return this.requestJson(`${API_ROOT}/search?${params.toString()}`);
	}
	listManaged() {
		return this.requestJson(`${API_ROOT}/managed`);
	}
	install(input) {
		return this.requestJson(`${API_ROOT}/install`, {
			method: "POST",
			body: JSON.stringify(input)
		});
	}
	checkUpdates(localName) {
		return this.requestJson(`${API_ROOT}/check-updates`, {
			method: "POST",
			body: JSON.stringify(localName ? { localName } : {})
		});
	}
	update(localName) {
		return this.requestJson(`${API_ROOT}/update`, {
			method: "POST",
			body: JSON.stringify({ localName })
		});
	}
	updateAll() {
		return this.requestJson(`${API_ROOT}/update`, {
			method: "POST",
			body: JSON.stringify({ all: true })
		});
	}
	uninstall(localName) {
		return this.requestJson(`${API_ROOT}/uninstall`, {
			method: "POST",
			body: JSON.stringify({ localName })
		});
	}
};
// src/client/icons.tsx
function IconSkillsSh({ size = 16 }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "1.9",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M12 2L3 7l9 5 9-5-9-5z" }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 12l9 5 9-5" }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M3 17l9 5 9-5" })
		]
	});
}
function IconExternalLink({ size = 13 }) {
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: "2",
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("path", { d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("polyline", { points: "15 3 21 3 21 9" }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("line", {
				x1: "10",
				y1: "14",
				x2: "21",
				y2: "3"
			})
		]
	});
}
// src/client/locales.ts
const zh = {
	nav: "Skills.sh 技能管理",
	title: "Skills.sh 技能管理",
	subtitle: "仅通过 https://www.skills.sh/ 检索、安装与管理本机 DSH 技能",
	tabDiscover: "探索与安装",
	tabManaged: "已安装技能"
};
const en = {
	nav: "Skills.sh Manager",
	title: "Skills.sh Skill Manager",
	subtitle: "Search, install, update, and uninstall DSH skills exclusively from https://www.skills.sh/",
	tabDiscover: "Discover & Install",
	tabManaged: "Installed Skills"
};
// src/client/SkillsManagerPanel.tsx
const QUICK_QUERIES = [
	"find-skills",
	"react",
	"typescript",
	"testing",
	"git"
];
function formatInstalls(count) {
	if (!Number.isFinite(count) || count <= 0) return "0";
	if (count >= 1e6) return `${(count / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
	if (count >= 1e3) return `${(count / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
	return String(count);
}
function formatTimestamp(ms) {
	if (!ms) return "未检查";
	try {
		return new Date(ms).toLocaleString();
	} catch {
		return String(ms);
	}
}
function discoveryLabel(state) {
	switch (state) {
		case "discovered": return {
			text: "DSH 已发现",
			tone: "success"
		};
		case "disk_only": return {
			text: "已写入 DSH 目录",
			tone: "info"
		};
		case "invalid": return {
			text: "SKILL.md 格式异常",
			tone: "warning"
		};
		case "missing": return {
			text: "本机文件缺失",
			tone: "danger"
		};
	}
}
function sourceStatusLabel(status) {
	switch (status) {
		case "available": return {
			text: "最新",
			tone: "success"
		};
		case "update_available": return {
			text: "有更新",
			tone: "warning"
		};
		case "source_unavailable": return {
			text: "来源失效",
			tone: "danger"
		};
		case "check_failed": return {
			text: "检查失败",
			tone: "danger"
		};
	}
}
const PANEL_STYLES = `
.dsm-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: clamp(460px, calc(100vh - 210px), 680px);
  min-height: 420px;
  color: var(--dsw-alias-label-primary, #1f2937);
  font-size: 13px;
  line-height: 1.5;
  box-sizing: border-box;
}
.dsm-root * { box-sizing: border-box; }
.dsm-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
}
.dsm-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #111827);
  margin: 0;
}
.dsm-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsm-root-path {
  margin-top: 6px;
  display: inline-block;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.06));
  color: var(--dsw-alias-label-secondary, #374151);
  border: 1px solid var(--dsw-alias-border-l3, rgba(15, 23, 42, 0.08));
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsm-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.dsm-tab {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4b5563);
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.dsm-tab:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.05));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-tab[aria-selected="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent);
  border-color: var(--dsw-alias-state-business-primary, #2563eb);
  color: var(--dsw-alias-state-business-primary, #1d4ed8);
  font-weight: 600;
}
.dsm-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid transparent;
}
.dsm-badge-info {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent);
  color: var(--dsw-alias-state-business-primary, #1d4ed8);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 28%, transparent);
}
.dsm-badge-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 12%, transparent);
  color: var(--dsw-alias-state-success-primary, #15803d);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 28%, transparent);
}
.dsm-badge-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 14%, transparent);
  color: var(--dsw-alias-state-warning-primary, #b45309);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 32%, transparent);
}
.dsm-badge-danger {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent);
  color: var(--dsw-alias-state-error-primary, #dc2626);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 30%, transparent);
}
.dsm-notice {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #1f2937);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dsm-notice-info {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 28%, transparent);
}
.dsm-notice-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 28%, transparent);
}
.dsm-notice-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 30%, transparent);
}
.dsm-notice-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 30%, transparent);
}
.dsm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.dsm-input {
  flex: 1;
  min-width: 180px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.2));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #111827);
  font-size: 13px;
}
.dsm-input::placeholder {
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
.dsm-btn {
  appearance: none;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.18));
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.05));
  color: var(--dsw-alias-label-primary, #1f2937);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.dsm-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.09));
}
.dsm-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dsm-btn-primary {
  background: var(--dsw-alias-state-business-primary, #2563eb);
  border-color: var(--dsw-alias-state-business-primary, #2563eb);
  color: #ffffff;
}
.dsm-btn-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 88%, #000000);
}
.dsm-btn-danger {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 35%, transparent);
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
.dsm-btn-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 38%, transparent);
  color: var(--dsw-alias-state-warning-primary, #b45309);
}
.dsm-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.dsm-chip {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.04));
  color: var(--dsw-alias-label-secondary, #374151);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 11px;
  cursor: pointer;
}
.dsm-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.08));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-body {
  flex: 1;
  overflow-y: auto;
  margin-top: 12px;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dsm-card {
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14));
  border-radius: 10px;
  padding: 12px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.03));
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsm-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.dsm-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #111827);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dsm-card-desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #374151);
}
.dsm-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #4b5563);
}
.dsm-link {
  color: var(--dsw-alias-state-business-primary, #2563eb);
  text-decoration: none;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.dsm-link:hover { text-decoration: underline; }
.dsm-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.dsm-empty {
  border: 1px dashed var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.2));
  border-radius: 10px;
  padding: 28px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsm-error-text {
  font-size: 11px;
  color: var(--dsw-alias-state-error-primary, #dc2626);
  margin: 4px 0 0;
}
.dsm-modal-backdrop {
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-mask-1, rgba(15, 23, 42, 0.45));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 20;
  border-radius: 10px;
}
.dsm-modal {
  width: min(440px, 100%);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, #ffffff));
  color: var(--dsw-alias-label-primary, #111827);
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.24);
}
.dsm-modal h4 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-label-primary, #111827); }
.dsm-modal p { margin: 0 0 12px; font-size: 12px; color: var(--dsw-alias-label-secondary, #374151); }
.dsm-modal code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.06));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
`;
function SkillsManagerPanel({ api, title = "Skills.sh 技能管理" }) {
	const [activeTab, setActiveTab] = (0, react.useState)("discover");
	const [skillsRoot, setSkillsRoot] = (0, react.useState)("");
	const [lastCheckedAt, setLastCheckedAt] = (0, react.useState)(void 0);
	const [queryInput, setQueryInput] = (0, react.useState)("");
	const [submittedQuery, setSubmittedQuery] = (0, react.useState)("");
	const [searchResults, setSearchResults] = (0, react.useState)([]);
	const [searchLoading, setSearchLoading] = (0, react.useState)(false);
	const [searchError, setSearchError] = (0, react.useState)(null);
	const [hasSearched, setHasSearched] = (0, react.useState)(false);
	const [managedSkills, setManagedSkills] = (0, react.useState)([]);
	const [managedLoading, setManagedLoading] = (0, react.useState)(false);
	const [managedError, setManagedError] = (0, react.useState)(null);
	const [busyKey, setBusyKey] = (0, react.useState)(null);
	const [checkingUpdates, setCheckingUpdates] = (0, react.useState)(false);
	const [notice, setNotice] = (0, react.useState)(null);
	const [confirmDialog, setConfirmDialog] = (0, react.useState)(null);
	const refreshManaged = (0, react.useCallback)(async (showSuccessNotice = false) => {
		setManagedLoading(true);
		setManagedError(null);
		try {
			const res = await api.listManaged();
			setManagedSkills(res.skills);
			setSkillsRoot(res.skillsRoot);
			setLastCheckedAt(res.lastCheckedAt);
			if (showSuccessNotice) setNotice({
				tone: "success",
				message: `已刷新本机受管技能列表（共 ${res.skills.length} 项）。`
			});
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			setManagedError(message);
			if (showSuccessNotice) setNotice({
				tone: "error",
				message: `刷新失败：${message}`
			});
		} finally {
			setManagedLoading(false);
		}
	}, [api]);
	(0, react.useEffect)(() => {
		refreshManaged();
	}, [refreshManaged]);
	(0, react.useEffect)(() => {
		if (!confirmDialog) return;
		const onKeyDown = (event) => {
			if (event.key === "Escape") {
				event.stopPropagation();
				setConfirmDialog(null);
			}
		};
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [confirmDialog]);
	const runSearch = (0, react.useCallback)(async (rawQuery) => {
		const trimmed = rawQuery.trim();
		setSubmittedQuery(trimmed);
		setSearchError(null);
		setNotice(null);
		if (!trimmed) {
			setSearchResults([]);
			setHasSearched(false);
			return;
		}
		setSearchLoading(true);
		setHasSearched(true);
		try {
			const res = await api.search(trimmed, 20);
			setSearchResults(res.skills);
		} catch (error) {
			setSearchResults([]);
			setSearchError(error instanceof Error ? error.message : String(error));
		} finally {
			setSearchLoading(false);
		}
	}, [api]);
	const handleSearchSubmit = (event) => {
		event.preventDefault();
		runSearch(queryInput);
	};
	const managedById = (0, react.useMemo)(() => {
		const map = /* @__PURE__ */ new Map();
		for (const item of managedSkills) map.set(item.id, item);
		return map;
	}, [managedSkills]);
	const updatesAvailableCount = (0, react.useMemo)(() => managedSkills.filter((s) => s.updateAvailable).length, [managedSkills]);
	const unavailableCount = (0, react.useMemo)(() => managedSkills.filter((s) => s.sourceStatus === "source_unavailable").length, [managedSkills]);
	const executeInstall = (0, react.useCallback)(async (item, overwrite) => {
		setBusyKey(`install:${item.id}`);
		setNotice(null);
		try {
			const res = await api.install({
				source: item.source,
				skillId: item.skillId,
				name: item.name,
				description: item.description,
				installs: item.installs,
				overwrite
			});
			await refreshManaged();
			setSearchResults((prev) => prev.map((entry) => entry.id === item.id ? {
				...entry,
				installed: true,
				localName: res.skill.localName,
				updateAvailable: false,
				sourceStatus: "available"
			} : entry));
			setNotice({
				tone: "success",
				message: overwrite ? `已覆盖安装「${res.skill.name}」到 DSH 技能目录（${res.skill.localName}）。` : `已安装「${res.skill.name}」到 DSH 技能目录（${res.skill.localName}），DSH 将自动发现。`
			});
		} catch (error) {
			if (isApiRequestError(error) && error.code === "ALREADY_EXISTS" && !overwrite) {
				setConfirmDialog({
					kind: "overwrite",
					item,
					reason: error.message
				});
				return;
			}
			setNotice({
				tone: "error",
				message: `安装「${item.name}」失败：${error instanceof Error ? error.message : String(error)}`
			});
		} finally {
			setBusyKey(null);
		}
	}, [api, refreshManaged]);
	const handleInstallClick = (item) => {
		if (item.installed || managedById.has(item.id)) {
			setConfirmDialog({
				kind: "overwrite",
				item,
				reason: `技能「${item.name}」已安装在本机 DSH 技能目录中。继续操作将覆盖现有文件。`
			});
			return;
		}
		executeInstall(item, false);
	};
	const handleCheckUpdates = (0, react.useCallback)(async (localName) => {
		setCheckingUpdates(true);
		setNotice(null);
		try {
			const summary = await api.checkUpdates(localName);
			await refreshManaged();
			if (summary.checkedCount === 0) setNotice({
				tone: "info",
				message: "当前没有由本插件管理的技能可检查。"
			});
			else if (summary.unavailableCount > 0 || summary.failedCount > 0) setNotice({
				tone: "warning",
				message: `检查完成（共 ${summary.checkedCount} 项）：${summary.updatesAvailable} 项可更新，${summary.unavailableCount} 项来源失效，${summary.failedCount} 项检查失败。`
			});
			else if (summary.updatesAvailable > 0) setNotice({
				tone: "info",
				message: `发现 ${summary.updatesAvailable} 个技能有可用更新，请确认后执行更新。`
			});
			else setNotice({
				tone: "success",
				message: `已检查 ${summary.checkedCount} 个受管技能，均为最新版本。`
			});
		} catch (error) {
			setNotice({
				tone: "error",
				message: `检查更新失败：${error instanceof Error ? error.message : String(error)}`
			});
		} finally {
			setCheckingUpdates(false);
		}
	}, [api, refreshManaged]);
	const executeUpdate = (0, react.useCallback)(async (skill) => {
		setBusyKey(`update:${skill.localName}`);
		setNotice(null);
		try {
			const res = await api.update(skill.localName);
			await refreshManaged();
			setNotice({
				tone: "success",
				message: `已更新「${res.skill.name}」至最新版本（${res.skill.installedHash.slice(0, 8)}）。`
			});
		} catch (error) {
			await refreshManaged();
			const isUnavailable = isApiRequestError(error) && error.code === "SOURCE_UNAVAILABLE";
			setNotice({
				tone: "error",
				message: isUnavailable ? `无法更新「${skill.name}」：上游来源已失效（skills.sh 返回 404），已保留本机旧版本。` : `更新「${skill.name}」失败（已保留本机旧版本）：${error instanceof Error ? error.message : String(error)}`
			});
		} finally {
			setBusyKey(null);
		}
	}, [api, refreshManaged]);
	const executeUpdateAll = (0, react.useCallback)(async () => {
		setBusyKey("update:all");
		setNotice(null);
		try {
			const res = await api.updateAll();
			await refreshManaged();
			if (res.failed.length === 0) setNotice({
				tone: "success",
				message: `已成功更新全部 ${res.updated.length} 个技能。`
			});
			else setNotice({
				tone: "warning",
				message: `批量更新完成：成功 ${res.updated.length} 项，失败 ${res.failed.length} 项（失败项均保留原版本）。`
			});
		} catch (error) {
			setNotice({
				tone: "error",
				message: `批量更新失败：${error instanceof Error ? error.message : String(error)}`
			});
		} finally {
			setBusyKey(null);
		}
	}, [api, refreshManaged]);
	const executeUninstall = (0, react.useCallback)(async (skill) => {
		setBusyKey(`uninstall:${skill.localName}`);
		setNotice(null);
		try {
			await api.uninstall(skill.localName);
			await refreshManaged();
			setSearchResults((prev) => prev.map((entry) => entry.id === skill.id ? {
				...entry,
				installed: false,
				localName: void 0,
				updateAvailable: false,
				sourceStatus: void 0
			} : entry));
			setNotice({
				tone: "success",
				message: `已从 DSH 技能目录卸载「${skill.name}」。`
			});
		} catch (error) {
			setNotice({
				tone: "error",
				message: `卸载「${skill.name}」失败：${error instanceof Error ? error.message : String(error)}`
			});
		} finally {
			setBusyKey(null);
		}
	}, [api, refreshManaged]);
	const handleConfirmAction = () => {
		const current = confirmDialog;
		if (!current) return;
		setConfirmDialog(null);
		if (current.kind === "overwrite") executeInstall(current.item, true);
		else if (current.kind === "update") executeUpdate(current.skill);
		else if (current.kind === "update-all") executeUpdateAll();
		else if (current.kind === "uninstall") executeUninstall(current.skill);
	};
	return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
		className: "dsm-root",
		"data-testid": "skills-sh-manager-panel",
		children: [
			/* @__PURE__ */ (0, react_jsx_runtime.jsx)("style", { children: PANEL_STYLES }),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("header", {
				className: "dsm-header",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", { children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("h3", {
						className: "dsm-title-row",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSkillsSh, { size: 18 }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: title })]
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
						className: "dsm-subtitle",
						children: "在线数据源：仅使用 https://www.skills.sh/ · 所有变更严格限定在 DSH 技能目录内"
					}),
					skillsRoot && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						className: "dsm-root-path",
						title: skillsRoot,
						children: ["DSH 技能目录：", skillsRoot]
					})
				] }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					style: {
						display: "flex",
						gap: 6,
						flexWrap: "wrap",
						justifyContent: "flex-end"
					},
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsm-badge dsm-badge-info",
							children: ["受管 ", managedSkills.length]
						}),
						updatesAvailableCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsm-badge dsm-badge-warning",
							children: ["可更新 ", updatesAvailableCount]
						}),
						unavailableCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
							className: "dsm-badge dsm-badge-danger",
							children: ["来源失效 ", unavailableCount]
						})
					]
				})]
			}),
			/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsm-tabs",
				role: "tablist",
				"aria-label": "Skills.sh 导航",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					role: "tab",
					className: "dsm-tab",
					"aria-selected": activeTab === "discover",
					onClick: () => setActiveTab("discover"),
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "探索与安装" })
				}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					role: "tab",
					className: "dsm-tab",
					"aria-selected": activeTab === "managed",
					onClick: () => {
						setActiveTab("managed");
						refreshManaged();
					},
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: [
						"已安装技能 (",
						managedSkills.length,
						")"
					] })
				})]
			}),
			notice && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: `dsm-notice dsm-notice-${notice.tone}`,
				role: "status",
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: notice.message }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					type: "button",
					className: "dsm-btn",
					style: {
						height: 24,
						padding: "0 8px"
					},
					onClick: () => setNotice(null),
					children: "关闭"
				})]
			}),
			activeTab === "discover" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("form", {
					className: "dsm-toolbar",
					onSubmit: handleSearchSubmit,
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("input", {
						type: "search",
						className: "dsm-input",
						"aria-label": "搜索 Skills.sh 技能关键词",
						placeholder: "输入关键词搜索 Skills.sh（例如 find-skills、react、testing）",
						value: queryInput,
						onChange: (event) => setQueryInput(event.target.value)
					}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "submit",
						className: "dsm-btn dsm-btn-primary",
						disabled: searchLoading,
						children: searchLoading ? "搜索中…" : "搜索"
					})]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsm-chips",
					"aria-label": "快捷关键词",
					children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
						style: {
							fontSize: 11,
							color: "var(--dsw-alias-label-secondary, #4b5563)"
						},
						children: "推荐："
					}), QUICK_QUERIES.map((keyword) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsm-chip",
						onClick: () => {
							setQueryInput(keyword);
							runSearch(keyword);
						},
						children: keyword
					}, keyword))]
				}),
				/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsm-body",
					children: [
						searchLoading && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsm-empty",
							role: "status",
							children: "正在从 skills.sh 检索技能与简介…"
						}),
						!searchLoading && searchError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsm-empty",
							role: "alert",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
								style: {
									margin: "0 0 10px",
									color: "var(--dsw-alias-state-error-primary, #dc2626)"
								},
								children: ["搜索失败：", searchError]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsm-btn",
								onClick: () => void runSearch(submittedQuery || queryInput),
								children: "重试"
							})]
						}),
						!searchLoading && !searchError && !hasSearched && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: "dsm-empty",
							children: "输入关键词或点击上方推荐标签，从 https://www.skills.sh/ 浏览和安装技能。"
						}),
						!searchLoading && !searchError && hasSearched && searchResults.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsm-empty",
							children: [
								"未找到与「",
								submittedQuery,
								"」匹配的 Skills.sh 技能，请尝试其他关键词。"
							]
						}),
						!searchLoading && !searchError && searchResults.map((item) => {
							const managed = managedById.get(item.id);
							const isInstalled = item.installed || Boolean(managed);
							const installing = busyKey === `install:${item.id}`;
							return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
								className: "dsm-card",
								"data-testid": `remote-skill-${item.skillId}`,
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsm-card-top",
									children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										style: { minWidth: 0 },
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsm-card-title",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: item.name }),
												isInstalled && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsm-badge dsm-badge-success",
													children: "已安装"
												}),
												managed?.updateAvailable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsm-badge dsm-badge-warning",
													children: "有更新"
												}),
												managed?.sourceStatus === "source_unavailable" && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: "dsm-badge dsm-badge-danger",
													children: "来源失效"
												})
											]
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: "dsm-card-desc",
											children: item.description || "该技能在 skills.sh 上未提供简介。"
										})]
									}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: "dsm-actions",
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: `dsm-btn ${isInstalled ? "dsm-btn-warning" : "dsm-btn-primary"}`,
											disabled: busyKey !== null,
											onClick: () => handleInstallClick(item),
											children: installing ? "安装中…" : isInstalled ? "覆盖安装" : "安装"
										})
									})]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsm-meta",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["来源：", item.source] }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["安装量：", formatInstalls(item.installs)] }),
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
											className: "dsm-link",
											href: item.pageUrl,
											target: "_blank",
											rel: "noopener noreferrer",
											children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "Skills.sh 页面" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconExternalLink, {})]
										})
									]
								})]
							}, item.id);
						})
					]
				})
			] }) : /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsm-toolbar",
				children: [
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsm-btn dsm-btn-primary",
						disabled: checkingUpdates || busyKey !== null || managedSkills.length === 0,
						onClick: () => void handleCheckUpdates(),
						children: checkingUpdates ? "检查更新中…" : "检查全部更新"
					}),
					updatesAvailableCount > 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsm-btn dsm-btn-warning",
						disabled: busyKey !== null,
						onClick: () => setConfirmDialog({
							kind: "update-all",
							count: updatesAvailableCount
						}),
						children: busyKey === "update:all" ? "批量更新中…" : `更新全部 (${updatesAvailableCount})`
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
						type: "button",
						className: "dsm-btn",
						disabled: managedLoading,
						onClick: () => void refreshManaged(true),
						children: managedLoading ? "刷新中…" : "刷新"
					}),
					/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
						style: {
							marginLeft: "auto",
							fontSize: 11,
							color: "var(--dsw-alias-label-secondary, #4b5563)"
						},
						children: ["上次检查：", formatTimestamp(lastCheckedAt)]
					})
				]
			}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				className: "dsm-body",
				children: [
					managedLoading && managedSkills.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
						className: "dsm-empty",
						role: "status",
						children: "正在加载本机受管技能…"
					}),
					!managedLoading && managedError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsm-empty",
						role: "alert",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
							style: {
								margin: "0 0 10px",
								color: "var(--dsw-alias-state-error-primary, #dc2626)"
							},
							children: ["读取本机受管技能失败：", managedError]
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsm-btn",
							onClick: () => void refreshManaged(),
							children: "重试"
						})]
					}),
					!managedLoading && !managedError && managedSkills.length === 0 && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
						className: "dsm-empty",
						children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
							style: { margin: "0 0 10px" },
							children: "尚未通过本插件安装任何 Skills.sh 技能。"
						}), /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
							type: "button",
							className: "dsm-btn dsm-btn-primary",
							onClick: () => setActiveTab("discover"),
							children: "前往搜索并安装"
						})]
					}),
					managedSkills.map((skill) => {
						const discovery = discoveryLabel(skill.dshDiscovery);
						const sourceBadge = sourceStatusLabel(skill.sourceStatus);
						const isUpdating = busyKey === `update:${skill.localName}`;
						const isUninstalling = busyKey === `uninstall:${skill.localName}`;
						return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("article", {
							className: "dsm-card",
							"data-testid": `managed-skill-${skill.localName}`,
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsm-card-top",
								children: [/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									style: { minWidth: 0 },
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
											className: "dsm-card-title",
											children: [
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: skill.name }),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: `dsm-badge dsm-badge-${discovery.tone}`,
													children: discovery.text
												}),
												/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
													className: `dsm-badge dsm-badge-${sourceBadge.tone}`,
													children: sourceBadge.text
												})
											]
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", {
											className: "dsm-card-desc",
											children: skill.description || "无简介"
										}),
										skill.lastError && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", {
											className: "dsm-error-text",
											children: ["最近异常：", skill.lastError]
										})
									]
								}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
									className: "dsm-actions",
									children: [
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsm-btn",
											disabled: checkingUpdates || busyKey !== null,
											onClick: () => void handleCheckUpdates(skill.localName),
											children: "检查更新"
										}),
										skill.updateAvailable && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsm-btn dsm-btn-warning",
											disabled: busyKey !== null,
											onClick: () => setConfirmDialog({
												kind: "update",
												skill
											}),
											children: isUpdating ? "更新中…" : "更新"
										}),
										/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
											type: "button",
											className: "dsm-btn dsm-btn-danger",
											disabled: busyKey !== null,
											onClick: () => setConfirmDialog({
												kind: "uninstall",
												skill
											}),
											children: isUninstalling ? "卸载中…" : "卸载"
										})
									]
								})]
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
								className: "dsm-meta",
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["来源：", skill.source] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["目录名：", skill.localName] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["文件数：", skill.filesCount] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["版本：", skill.installedHash.slice(0, 8)] }),
									skill.updateAvailable && skill.latestHash && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", { children: ["最新：", skill.latestHash.slice(0, 8)] }),
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("a", {
										className: "dsm-link",
										href: skill.pageUrl,
										target: "_blank",
										rel: "noopener noreferrer",
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: "Skills.sh 页面" }), /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconExternalLink, {})]
									})
								]
							})]
						}, skill.localName);
					})
				]
			})] }),
			confirmDialog && /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
				className: "dsm-modal-backdrop",
				role: "dialog",
				"aria-modal": "true",
				"data-testid": "confirmation-dialog",
				children: /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: "dsm-modal",
					children: [
						confirmDialog.kind === "overwrite" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "确认覆盖安装" }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("p", { children: confirmDialog.reason }),
							/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
								"来源：",
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: confirmDialog.item.source }),
								" · 技能：",
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: confirmDialog.item.name })
							] })
						] }),
						confirmDialog.kind === "update" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "确认更新技能" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
							"将从 skills.sh 下载最新快照并更新 ",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: confirmDialog.skill.name }),
							"（",
							confirmDialog.skill.installedHash.slice(0, 8),
							" → ",
							confirmDialog.skill.latestHash.slice(0, 8),
							"）。 若更新失败将自动回滚并保留当前版本。"
						] })] }),
						confirmDialog.kind === "update-all" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "确认批量更新" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
							"将为 ",
							confirmDialog.count,
							" 个有新版本的受管技能执行更新。单个技能更新失败不会影响其他技能，并自动回滚保留旧版。"
						] })] }),
						confirmDialog.kind === "uninstall" && /* @__PURE__ */ (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("h4", { children: "确认卸载技能" }), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("p", { children: [
							"即将从 DSH 技能目录永久删除 ",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("strong", { children: confirmDialog.skill.name }),
							"（目录：",
							/* @__PURE__ */ (0, react_jsx_runtime.jsx)("code", { children: confirmDialog.skill.installedPath }),
							"），删除后 DSH 将不再加载该技能。"
						] })] }),
						/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: "dsm-modal-footer",
							children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
								type: "button",
								className: "dsm-btn",
								onClick: () => setConfirmDialog(null),
								children: "取消"
							}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("button", {
								type: "button",
								className: `dsm-btn ${confirmDialog.kind === "uninstall" ? "dsm-btn-danger" : "dsm-btn-primary"}`,
								"data-testid": "confirm-dialog-submit",
								onClick: handleConfirmAction,
								children: [
									confirmDialog.kind === "overwrite" && "确认覆盖安装",
									confirmDialog.kind === "update" && "确认更新",
									confirmDialog.kind === "update-all" && "确认更新全部",
									confirmDialog.kind === "uninstall" && "确认卸载"
								]
							})]
						})
					]
				})
			})
		]
	});
}
// src/client/index.tsx
const inject = [
	"slots",
	"locale",
	"connection"
];
function apply(ctx) {
	const api = new SkillsManagerApi();
	if (ctx.locale) ctx.effect(() => ctx.locale.register(PACKAGE_NAME, {
		zh,
		en
	}), `${PACKAGE_NAME}: dictionaries`);
	const labelFor = (key) => {
		if (ctx.locale) try {
			return ctx.locale.bind(PACKAGE_NAME)(key);
		} catch {
			return zh[key];
		}
		return zh[key];
	};
	ctx.effect(() => ctx.slots.inject("settings.section", () => ctx.slots.register({
		name: "settings.section",
		id: ENTRY_ID,
		order: 15,
		label: () => labelFor("nav"),
		locale: PACKAGE_NAME,
		inject: () => ({})
	}, () => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(SkillsManagerPanel, {
		api,
		title: labelFor("title")
	}))), `${PACKAGE_NAME}: settings section`);
	ctx.effect(() => ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
		name: "settings.section.icon",
		id: ENTRY_ID,
		order: 0,
		inject: () => ({})
	}, (owner) => /* @__PURE__ */ (0, react_jsx_runtime.jsx)(IconSkillsSh, { size: owner?.size ?? 16 }))), `${PACKAGE_NAME}: settings section icon`);
}
exports.apply = apply;
exports.inject = inject;

return module.exports;
} });
//# sourceMappingURL=client.js.map