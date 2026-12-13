import { createHash, randomUUID } from "node:crypto";
import { access, lstat, mkdir, readFile, readdir, realpath, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, posix, relative, resolve, sep } from "node:path";
// src/dsh-discovery.ts
function collectNames(summaries, target) {
	if (!Array.isArray(summaries)) return false;
	let sawLocal = false;
	for (const item of summaries) {
		if (typeof item?.name === "string" && item.name.trim()) target.add(item.name.trim());
		if (item?.source === "user-dsh" || item?.source === "user-agents" || item?.source === "project-dsh" || item?.source === "project-agents") sawLocal = true;
	}
	return sawLocal;
}
async function readSkillsFromRegistry(registry, scope) {
	if (typeof registry.snapshot === "function") {
		const snap = await registry.snapshot(scope !== void 0 ? { scope } : {});
		if (Array.isArray(snap?.skills)) return snap.skills;
	}
	if (typeof registry.list === "function") {
		const listed = await registry.list(scope !== void 0 ? { scope } : {});
		if (Array.isArray(listed)) return listed;
	}
	return [];
}
/**
* Probe DSH's live skill registry (across preset scopes on DSH 0.2.x/0.3.x, falling back to global scope)
* to report whether installed skills have been discovered by DSH.
*/
async function probeDshLiveDiscovery(host) {
	const names = /* @__PURE__ */ new Set();
	const registry = host.get?.("skills");
	if (!registry) return {
		checked: false,
		names
	};
	let sawAnyLocal = false;
	const presets = host.get?.("agentPresets");
	if (presets && typeof presets.list === "function" && typeof presets.acquireScope === "function") {
		const rawList = await presets.list();
		const list = Array.isArray(rawList) ? rawList : [];
		for (const preset of list) {
			if (!preset || preset.broken) continue;
			let lease;
			try {
				lease = await presets.acquireScope(preset.id);
				if (!lease) continue;
				if (collectNames(await readSkillsFromRegistry(registry, lease.key), names)) sawAnyLocal = true;
			} catch {} finally {
				try {
					const asyncDispose = lease?.[Symbol.asyncDispose];
					if (typeof asyncDispose === "function") await asyncDispose.call(lease);
					else if (typeof lease?.dispose === "function") await lease.dispose();
				} catch {}
			}
		}
	}
	if (!sawAnyLocal) try {
		if (collectNames(await readSkillsFromRegistry(registry), names)) sawAnyLocal = true;
	} catch {}
	return {
		checked: sawAnyLocal || names.size > 0,
		names
	};
}
// src/errors.ts
var SkillManagerError = class extends Error {
	code;
	httpStatus;
	details;
	constructor(code, message, httpStatus = 400, details, cause) {
		super(message, cause !== void 0 ? { cause } : void 0);
		this.name = "SkillManagerError";
		this.code = code;
		this.httpStatus = httpStatus;
		this.details = details;
	}
};
function isSkillManagerError(error) {
	return error instanceof SkillManagerError;
}
// src/path-guard.ts
const MANIFEST_FILE_NAME = ".skills-sh-manager.json";
const STAGING_DIR_NAME = ".skills-sh-staging";
const RESERVED_TOP_LEVEL_NAMES = /* @__PURE__ */ new Set([
	MANIFEST_FILE_NAME,
	STAGING_DIR_NAME,
	".system",
	".disabled",
	".git",
	".",
	".."
]);
const SAFE_SKILL_DIR_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/;
const SAFE_OP_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,95}$/;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;
const WINDOWS_DEVICE_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i;
const MAX_SNAPSHOT_DEPTH = 12;
/**
* Resolve the canonical DSH Skill Root (`<DSH_HOME>/skills`, defaulting to `~/.dsh/skills`).
*/
function resolveDshSkillRoot(options = {}) {
	const env = options.env ?? process.env;
	const home = options.homeDir ?? homedir();
	const rawDshHome = options.dshHome?.trim() || env.DSH_HOME?.trim();
	const dshHome = rawDshHome ? resolve(rawDshHome) : resolve(home, ".dsh");
	return resolve(dshHome, "skills");
}
/**
* Normalize an arbitrary skill identifier into a safe kebab-case DSH directory name.
*/
function normalizeSkillDirName(rawName) {
	const normalized = rawName.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64);
	if (!normalized || RESERVED_TOP_LEVEL_NAMES.has(normalized) || WINDOWS_DEVICE_RE.test(normalized)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Invalid skill directory name derived from "${rawName}"`, 400, { rawName });
	return normalized;
}
/**
* Validate a single top-level skill directory name inside the DSH Skill Root.
*/
function assertValidSkillDirName(skillDirName) {
	if (typeof skillDirName !== "string" || skillDirName.length === 0) throw new SkillManagerError("PATH_SECURITY_ERROR", "Skill directory name must be non-empty", 400);
	if (skillDirName.includes("\0") || skillDirName.includes("/") || skillDirName.includes("\\") || skillDirName.includes("..") || skillDirName.includes(":") || skillDirName.startsWith(".") || skillDirName.endsWith(".") || skillDirName !== skillDirName.trim() || RESERVED_TOP_LEVEL_NAMES.has(skillDirName) || WINDOWS_DEVICE_RE.test(skillDirName) || !SAFE_SKILL_DIR_RE.test(skillDirName)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Unsafe skill directory name "${skillDirName}" rejected by Path Guard`, 400, { skillDirName });
	return skillDirName;
}
/**
* Check whether `candidatePath` lies strictly inside `rootDir` (or equals it when `allowEqual` is true).
*/
function assertInsideRoot(rootDir, candidatePath, options = {}) {
	if (candidatePath.includes("\0") || rootDir.includes("\0")) throw new SkillManagerError("PATH_SECURITY_ERROR", "Null byte in path rejected by Path Guard", 400);
	const resolvedRoot = resolve(rootDir);
	const resolvedCandidate = resolve(candidatePath);
	const rel = relative(resolvedRoot, resolvedCandidate);
	if (rel === "") {
		if (options.allowEqual) return resolvedCandidate;
		throw new SkillManagerError("PATH_SECURITY_ERROR", `Target path "${resolvedCandidate}" must be strictly inside DSH Skill Root`, 400, {
			rootDir: resolvedRoot,
			candidatePath: resolvedCandidate
		});
	}
	if (rel === ".." || rel.startsWith(`..${sep}`) || rel.startsWith("../") || isAbsolute(rel)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Path "${candidatePath}" escapes DSH Skill Root "${resolvedRoot}"`, 400, {
		rootDir: resolvedRoot,
		candidatePath: resolvedCandidate
	});
	return resolvedCandidate;
}
async function resolveCanonicalRoot(rootDir) {
	const resolvedRoot = resolve(rootDir);
	try {
		return await realpath(resolvedRoot);
	} catch {
		return resolvedRoot;
	}
}
/**
* Ensure `rootDir` exists and is not a symlink pointing to an unexpected location, returning its canonical path.
*/
async function ensureDshSkillRoot(rootDir) {
	const resolvedRoot = resolve(rootDir);
	await mkdir(resolvedRoot, { recursive: true });
	return realpath(resolvedRoot);
}
/**
* Verify no existing segment along `targetPath` under `rootDir` is a symlink or escapes the canonical root.
*/
async function assertNoSymlinkEscape(rootDir, targetPath) {
	const resolvedTarget = assertInsideRoot(rootDir, targetPath, { allowEqual: false });
	const canonicalRoot = await resolveCanonicalRoot(rootDir);
	const resolvedRoot = resolve(rootDir);
	const rel = relative(resolvedRoot, resolvedTarget);
	const segments = rel.split(sep).filter(Boolean);
	let current = canonicalRoot;
	for (const segment of segments) {
		current = join(current, segment);
		let stats;
		try {
			stats = await lstat(current);
		} catch (error) {
			if (error.code === "ENOENT") break;
			throw error;
		}
		if (stats.isSymbolicLink()) throw new SkillManagerError("PATH_SECURITY_ERROR", `Symlink segment "${segment}" is forbidden inside DSH Skill Root`, 400, { path: current });
		assertInsideRoot(canonicalRoot, await realpath(current), { allowEqual: false });
	}
	return join(canonicalRoot, rel);
}
/**
* Resolve a safe top-level skill directory path strictly inside DSH Skill Root.
*/
async function resolveSafeSkillDir(rootDir, skillDirName) {
	const validName = assertValidSkillDirName(skillDirName);
	const canonicalRoot = await ensureDshSkillRoot(rootDir);
	return assertNoSymlinkEscape(canonicalRoot, resolve(canonicalRoot, validName));
}
/**
* Validate and resolve a relative POSIX file path from a Skills.sh snapshot into `skillDir`.
*/
async function resolveSafeSnapshotFilePath(rootDir, skillDir, relativeFilePath) {
	if (typeof relativeFilePath !== "string" || relativeFilePath.trim().length === 0) throw new SkillManagerError("PATH_SECURITY_ERROR", "Snapshot file path must be non-empty", 400);
	if (relativeFilePath.includes("\0") || relativeFilePath.includes("\\") || relativeFilePath.startsWith("/") || relativeFilePath.startsWith("~") || WINDOWS_DRIVE_RE.test(relativeFilePath)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Unsafe snapshot file path "${relativeFilePath}" rejected by Path Guard`, 400, { relativeFilePath });
	const rawSegments = relativeFilePath.split("/");
	if (rawSegments.length > MAX_SNAPSHOT_DEPTH) throw new SkillManagerError("PATH_SECURITY_ERROR", `Snapshot file path "${relativeFilePath}" exceeds max depth (${MAX_SNAPSHOT_DEPTH})`, 400, { relativeFilePath });
	for (const segment of rawSegments) if (segment.length === 0 || segment === "." || segment === ".." || segment === ".git" || segment.includes(":") || WINDOWS_DEVICE_RE.test(segment)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Unsafe path segment "${segment}" in snapshot path "${relativeFilePath}"`, 400, {
		relativeFilePath,
		segment
	});
	const normalizedRelativePath = posix.normalize(relativeFilePath);
	if (normalizedRelativePath === "." || normalizedRelativePath === ".." || normalizedRelativePath.startsWith("../") || normalizedRelativePath.startsWith("/")) throw new SkillManagerError("PATH_SECURITY_ERROR", `Normalized snapshot path "${normalizedRelativePath}" escapes skill directory`, 400, { relativeFilePath });
	const canonicalRoot = await ensureDshSkillRoot(rootDir);
	const safeSkillDir = await assertNoSymlinkEscape(canonicalRoot, skillDir);
	const candidate = resolve(safeSkillDir, ...rawSegments);
	assertInsideRoot(safeSkillDir, candidate, { allowEqual: false });
	return {
		normalizedRelativePath,
		absolutePath: await assertNoSymlinkEscape(canonicalRoot, candidate)
	};
}
/**
* Resolve the Managed Manifest path strictly inside DSH Skill Root.
*/
async function resolveManifestPath(rootDir) {
	const canonicalRoot = await ensureDshSkillRoot(rootDir);
	return assertNoSymlinkEscape(canonicalRoot, resolve(canonicalRoot, MANIFEST_FILE_NAME));
}
/**
* Resolve a staging path strictly inside `<DSH Skill Root>/.skills-sh-staging/<operationId>`.
*/
async function resolveStagingPath(rootDir, operationId) {
	if (!SAFE_OP_ID_RE.test(operationId)) throw new SkillManagerError("PATH_SECURITY_ERROR", `Invalid staging operation id "${operationId}"`, 400);
	const canonicalRoot = await ensureDshSkillRoot(rootDir);
	const stagingRoot = await assertNoSymlinkEscape(canonicalRoot, resolve(canonicalRoot, STAGING_DIR_NAME));
	await mkdir(stagingRoot, { recursive: true });
	return assertNoSymlinkEscape(canonicalRoot, resolve(stagingRoot, operationId));
}
// src/managed-store.ts
const EMPTY_MANIFEST = {
	version: 1,
	skills: {}
};
function isRecord(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
function parseManifest(raw) {
	const trimmed = raw.trim();
	if (!trimmed) return {
		...EMPTY_MANIFEST,
		skills: {}
	};
	let parsed;
	try {
		parsed = JSON.parse(trimmed);
	} catch (error) {
		throw new SkillManagerError("INVALID_INPUT", "Managed manifest JSON is corrupted and cannot be parsed", 500, void 0, error);
	}
	if (!isRecord(parsed) || parsed.version !== 1 || !isRecord(parsed.skills)) throw new SkillManagerError("INVALID_INPUT", "Managed manifest has unsupported schema", 500);
	const skills = {};
	for (const [key, entry] of Object.entries(parsed.skills)) if (isRecord(entry) && typeof entry.localName === "string" && typeof entry.id === "string") skills[key] = entry;
	return {
		version: 1,
		lastCheckedAt: typeof parsed.lastCheckedAt === "number" ? parsed.lastCheckedAt : void 0,
		skills
	};
}
var ManagedManifestStore = class {
	skillsRoot;
	writeChain = Promise.resolve();
	constructor(skillsRoot) {
		this.skillsRoot = skillsRoot;
	}
	getSkillsRoot() {
		return this.skillsRoot;
	}
	async readState() {
		const manifestPath = await resolveManifestPath(this.skillsRoot);
		try {
			return parseManifest(await readFile(manifestPath, "utf8"));
		} catch (error) {
			if (error.code === "ENOENT") return {
				version: 1,
				skills: {}
			};
			throw error;
		}
	}
	async list() {
		const state = await this.readState();
		return Object.values(state.skills).sort((a, b) => a.localName.localeCompare(b.localName));
	}
	async get(localName) {
		return (await this.readState()).skills[localName];
	}
	async findById(id) {
		const state = await this.readState();
		return Object.values(state.skills).find((record) => record.id === id);
	}
	async upsert(record) {
		await this.mutate((state) => ({
			...state,
			skills: {
				...state.skills,
				[record.localName]: record
			}
		}));
		return record;
	}
	async remove(localName) {
		let removed = false;
		await this.mutate((state) => {
			if (!(localName in state.skills)) return state;
			removed = true;
			const nextSkills = { ...state.skills };
			delete nextSkills[localName];
			return {
				...state,
				skills: nextSkills
			};
		});
		return removed;
	}
	async updateLastCheckedAt(timestamp) {
		await this.mutate((state) => ({
			...state,
			lastCheckedAt: timestamp
		}));
	}
	async mutate(updater) {
		let result;
		const run = async () => {
			const next = await updater(await this.readState());
			await this.writeAtomically(next);
			result = next;
		};
		const nextChain = this.writeChain.then(run, run);
		this.writeChain = nextChain.catch(() => {});
		await nextChain;
		return result;
	}
	async writeAtomically(state) {
		const manifestPath = await resolveManifestPath(this.skillsRoot);
		const tempPath = await resolveStagingPath(this.skillsRoot, `manifest-${randomUUID()}`);
		const payload = `${JSON.stringify(state, null, 2)}\n`;
		try {
			await writeFile(tempPath, payload, "utf8");
			await rename(tempPath, manifestPath);
		} catch (error) {
			await rm(tempPath, { force: true }).catch(() => {});
			throw error;
		}
	}
};
// src/protocol.ts
const ENTRY_ID = "skills-sh-manager";
const API_ROOT = "/api/skills-sh-manager";
const SKILLS_SH_ORIGIN = "https://www.skills.sh";
// src/routes.ts
function jsonResponse(status, payload) {
	return Response.json(payload, {
		status,
		headers: { "cache-control": "no-store" }
	});
}
async function readJsonBody(request) {
	const text = (await request.text()).trim();
	if (!text) return {};
	try {
		const parsed = JSON.parse(text);
		if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SkillManagerError("INVALID_INPUT", "Request body must be a JSON object", 400);
		return parsed;
	} catch (error) {
		if (isSkillManagerError(error)) throw error;
		throw new SkillManagerError("INVALID_INPUT", "Request body is not valid JSON", 400, void 0, error);
	}
}
function errorResponse(error) {
	if (isSkillManagerError(error)) return jsonResponse(error.httpStatus, {
		error: error.message,
		code: error.code,
		...error.details ? { details: error.details } : {}
	});
	return jsonResponse(500, {
		error: error instanceof Error ? error.message : String(error),
		code: "INTERNAL_ERROR"
	});
}
function makeSkillsManagerFetchRoutes(service) {
	const route = (method, path, handler) => ({
		path,
		methods: [method],
		requestBody: "buffered",
		fetch: async (request) => {
			if ((request.method || "GET").toUpperCase() !== method) return jsonResponse(405, {
				error: `Method ${request.method} not allowed`,
				code: "METHOD_NOT_ALLOWED"
			});
			try {
				return await handler(request, new URL(request.url, "http://localhost"));
			} catch (error) {
				return errorResponse(error);
			}
		}
	});
	return [
		route("GET", `${API_ROOT}/status`, async () => {
			return jsonResponse(200, await service.getStatus());
		}),
		route("GET", `${API_ROOT}/search`, async (_request, url) => {
			const q = url.searchParams.get("q") ?? "";
			const rawLimit = Number(url.searchParams.get("limit") ?? "20");
			const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.trunc(rawLimit), 50) : 20;
			return jsonResponse(200, await service.search(q, limit));
		}),
		route("GET", `${API_ROOT}/managed`, async () => {
			const [status, skills] = await Promise.all([service.getStatus(), service.listManaged()]);
			return jsonResponse(200, {
				skillsRoot: status.skillsRoot,
				lastCheckedAt: status.lastCheckedAt,
				skills
			});
		}),
		route("POST", `${API_ROOT}/install`, async (request) => {
			const body = await readJsonBody(request);
			const source = typeof body.source === "string" ? body.source.trim() : "";
			const skillId = typeof body.skillId === "string" ? body.skillId.trim() : "";
			if (!source || !skillId) throw new SkillManagerError("INVALID_INPUT", "Missing required fields: source, skillId", 400);
			return jsonResponse(200, {
				ok: true,
				skill: await service.install({
					source,
					skillId,
					name: typeof body.name === "string" ? body.name : void 0,
					description: typeof body.description === "string" ? body.description : void 0,
					installs: typeof body.installs === "number" ? body.installs : void 0,
					overwrite: body.overwrite === true
				})
			});
		}),
		route("POST", `${API_ROOT}/check-updates`, async (request) => {
			const body = await readJsonBody(request);
			const localName = typeof body.localName === "string" && body.localName.trim() ? body.localName.trim() : void 0;
			return jsonResponse(200, await service.checkUpdates(localName));
		}),
		route("POST", `${API_ROOT}/update`, async (request) => {
			const body = await readJsonBody(request);
			if (body.all === true) {
				const batch = await service.updateAll();
				return jsonResponse(200, {
					ok: batch.failed.length === 0,
					...batch
				});
			}
			const localName = typeof body.localName === "string" ? body.localName.trim() : "";
			if (!localName) throw new SkillManagerError("INVALID_INPUT", "Missing required field: localName (or set all: true)", 400);
			return jsonResponse(200, {
				ok: true,
				skill: await service.update(localName)
			});
		}),
		route("POST", `${API_ROOT}/uninstall`, async (request) => {
			const body = await readJsonBody(request);
			const localName = typeof body.localName === "string" ? body.localName.trim() : "";
			if (!localName) throw new SkillManagerError("INVALID_INPUT", "Missing required field: localName", 400);
			return jsonResponse(200, {
				ok: true,
				...await service.uninstall(localName)
			});
		})
	];
}
// src/frontmatter.ts
const KEBAB_NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
function unquoteYamlScalar(raw) {
	const trimmed = raw.trim();
	if (trimmed.length >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"")) return trimmed.slice(1, -1).replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "	").replace(/\\"/g, "\"").replace(/\\\\/g, "\\");
	if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) return trimmed.slice(1, -1).replace(/''/g, "'");
	return trimmed;
}
/**
* Parse YAML frontmatter fields from a SKILL.md document, supporting single-line scalars
* as well as `|` / `>` block scalars and indented continuations.
*/
function parseSkillFrontmatter(markdown) {
	const normalized = markdown.replace(/\r\n/g, "\n");
	const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(normalized);
	if (!match) return {
		hasFrontmatter: false,
		fields: {},
		body: normalized
	};
	const yamlBlock = match[1] ?? "";
	const body = match[2] ?? "";
	const lines = yamlBlock.split("\n");
	const fields = {};
	let i = 0;
	while (i < lines.length) {
		const line = lines[i] ?? "";
		const keyMatch = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
		if (!keyMatch) {
			i += 1;
			continue;
		}
		const key = keyMatch[1];
		const rest = (keyMatch[2] ?? "").trim();
		if (rest === "|" || rest === "|-" || rest === "|+" || rest === ">" || rest === ">-" || rest === ">+") {
			const folded = rest.startsWith(">");
			const blockLines = [];
			i += 1;
			while (i < lines.length) {
				const nextLine = lines[i] ?? "";
				if (nextLine.trim() === "") {
					blockLines.push("");
					i += 1;
					continue;
				}
				if (/^[ \t]+/.test(nextLine)) {
					blockLines.push(nextLine.replace(/^[ \t]+/, ""));
					i += 1;
					continue;
				}
				break;
			}
			fields[key] = folded ? blockLines.join(" ").replace(/\s+/g, " ").trim() : blockLines.join("\n").trim();
			continue;
		}
		if (rest.length > 0) {
			const parts = [unquoteYamlScalar(rest)];
			i += 1;
			while (i < lines.length && /^[ \t]+\S/.test(lines[i] ?? "")) {
				parts.push((lines[i] ?? "").trim());
				i += 1;
			}
			fields[key] = parts.join(" ").trim();
			continue;
		}
		i += 1;
	}
	return {
		hasFrontmatter: true,
		fields,
		body
	};
}
/**
* Extract a concise human-readable description from a skill snapshot's SKILL.md.
*/
function extractDescriptionFromFiles(files) {
	const skillMd = files.find((file) => file.path.toLowerCase() === "skill.md");
	if (!skillMd) return "";
	return extractDescriptionFromMarkdown(skillMd.contents);
}
function extractDescriptionFromMarkdown(markdown) {
	const parsed = parseSkillFrontmatter(markdown);
	const fmDesc = parsed.fields.description?.trim();
	if (fmDesc) return fmDesc;
	return (parsed.body.split("\n").map((line) => line.trim()).filter((line) => line.length > 0 && !line.startsWith("#") && !line.startsWith("```"))[0] ?? "").slice(0, 280);
}
/**
* Validate whether a SKILL.md satisfies DeepSeek Harness `@deepseek-ai/dsh-skill-filesystem` rules:
* YAML frontmatter with kebab-case `name` and non-empty `description`.
*/
function isDshDiscoverableSkillMd(markdown) {
	const parsed = parseSkillFrontmatter(markdown);
	if (!parsed.hasFrontmatter) return false;
	const name = parsed.fields.name?.trim() ?? "";
	const description = parsed.fields.description?.trim() ?? "";
	return KEBAB_NAME_RE.test(name) && description.length > 0;
}
function yamlQuote(value) {
	const singleLine = value.replace(/\r?\n/g, " ").replace(/\s+/g, " ").trim();
	return JSON.stringify(singleLine);
}
/**
* Guarantee the installed SKILL.md has valid DSH frontmatter (`name` in kebab-case + `description`).
* Preserves already-valid SKILL.md verbatim so upstream formatting is untouched whenever possible.
*/
function ensureDshDiscoverableSkillMd(markdown, fallbackLocalName, fallbackDescription) {
	if (isDshDiscoverableSkillMd(markdown)) return markdown;
	const parsed = parseSkillFrontmatter(markdown);
	const safeName = normalizeSkillDirName(parsed.fields.name || fallbackLocalName);
	const rawDescription = parsed.fields.description?.trim() || extractDescriptionFromMarkdown(markdown) || fallbackDescription.trim() || `Installed skill ${safeName} from skills.sh`;
	const extraLines = [];
	for (const [key, value] of Object.entries(parsed.fields)) {
		if (key === "name" || key === "description") continue;
		extraLines.push(`${key}: ${yamlQuote(value)}`);
	}
	const header = [
		"---",
		`name: ${safeName}`,
		`description: ${yamlQuote(rawDescription)}`,
		...extraLines,
		"---"
	].join("\n");
	const body = parsed.body.replace(/^\n+/, "");
	return body ? `${header}\n\n${body}` : `${header}\n`;
}
// src/skills-sh.ts
const GITHUB_SEGMENT_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/;
const SKILL_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const DEFAULT_TIMEOUT_MS = 12e3;
const DEFAULT_CACHE_TTL_MS = 6e5;
const DEFAULT_ENRICH_CONCURRENCY = 5;
/**
* Validate and split a `source` string of the form `<owner>/<repo>`.
*/
function parseSkillSource(source) {
	const parts = source.trim().split("/");
	if (parts.length !== 2) throw new SkillManagerError("INVALID_INPUT", `Invalid Skills.sh source "${source}" (expected owner/repo)`, 400);
	const [owner, repo] = parts;
	if (!GITHUB_SEGMENT_RE.test(owner) || !GITHUB_SEGMENT_RE.test(repo) || owner.includes("..") || repo.includes("..")) throw new SkillManagerError("INVALID_INPUT", `Invalid Skills.sh source "${source}"`, 400);
	return {
		owner,
		repo,
		normalized: `${owner}/${repo}`
	};
}
/**
* Validate a Skills.sh skillId segment.
*/
function assertValidSkillId(skillId) {
	const trimmed = skillId.trim();
	if (!SKILL_ID_RE.test(trimmed) || trimmed.includes("..")) throw new SkillManagerError("INVALID_INPUT", `Invalid Skills.sh skillId "${skillId}"`, 400);
	return trimmed;
}
/**
* Build the canonical `https://www.skills.sh/<owner>/<repo>/<skillId>` page URL.
*/
function buildSkillsShPageUrl(source, skillId, baseUrl = SKILLS_SH_ORIGIN) {
	const { owner, repo } = parseSkillSource(source);
	const validSkillId = assertValidSkillId(skillId);
	return `${baseUrl.replace(/\/+$/, "")}/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(validSkillId)}`;
}
/**
* Enforce ADR-0001: all outgoing online requests must stay on https://www.skills.sh (or https://skills.sh).
*/
function assertAllowedSkillsShBaseUrl(baseUrl) {
	let parsed;
	try {
		parsed = new URL(baseUrl);
	} catch {
		throw new SkillManagerError("INVALID_INPUT", `Invalid baseUrl "${baseUrl}"`, 400);
	}
	if (parsed.protocol !== "https:" || parsed.hostname !== "www.skills.sh" && parsed.hostname !== "skills.sh") throw new SkillManagerError("INVALID_INPUT", `Online data source must be https://www.skills.sh/ (got "${parsed.origin}")`, 400);
	return parsed.origin;
}
/**
* Compute deterministic skills-sh-tree-v2 SHA-256 hash when upstream omits hash.
*/
function computeSnapshotHash(files) {
	const sorted = [...files].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
	const hash = createHash("sha256").update(`skills-sh-tree-v2\n${sorted.length}\n`);
	for (const file of sorted) {
		const pathBytes = Buffer.from(file.path, "utf8");
		const contentBytes = Buffer.from(file.contents, "utf8");
		hash.update(`${pathBytes.length}\n`).update(pathBytes);
		hash.update(`${contentBytes.length}\n`).update(contentBytes);
	}
	return hash.digest("hex");
}
function decodeHtmlEntities(raw) {
	return raw.replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();
}
function extractMetaDescriptionFromHtml(html) {
	for (const re of [
		/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["'][^>]*>/i,
		/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["'][^>]*>/i,
		/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["'][^>]*>/i
	]) {
		const match = re.exec(html);
		if (match?.[1]) return decodeHtmlEntities(match[1]);
	}
	return "";
}
async function mapWithConcurrency(items, concurrency, worker) {
	const results = new Array(items.length);
	let nextIndex = 0;
	async function runWorker() {
		while (nextIndex < items.length) {
			const current = nextIndex;
			nextIndex += 1;
			results[current] = await worker(items[current], current);
		}
	}
	const poolSize = Math.min(Math.max(1, concurrency), items.length);
	await Promise.all(Array.from({ length: poolSize }, () => runWorker()));
	return results;
}
var SkillsShClient = class {
	fetchImpl;
	baseUrl;
	timeoutMs;
	cacheTtlMs;
	enrichConcurrency;
	descriptionCache = /* @__PURE__ */ new Map();
	constructor(options = {}) {
		this.fetchImpl = options.fetchImpl ?? fetch;
		this.baseUrl = assertAllowedSkillsShBaseUrl(options.baseUrl ?? "https://www.skills.sh");
		this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
		this.cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
		this.enrichConcurrency = options.enrichConcurrency ?? DEFAULT_ENRICH_CONCURRENCY;
	}
	async fetchWithTimeout(url, headers) {
		const controller = new AbortController();
		const timer = setTimeout(() => controller.abort(), this.timeoutMs);
		try {
			return await this.fetchImpl(url, {
				signal: controller.signal,
				headers: {
					"user-agent": "dsh-skills-sh-manager/0.1.0",
					...headers
				}
			});
		} catch (error) {
			if (error instanceof Error && error.name === "AbortError") throw new SkillManagerError("TIMEOUT_ERROR", `Request to skills.sh timed out after ${this.timeoutMs}ms`, 504, { url }, error);
			throw new SkillManagerError("NETWORK_ERROR", `Failed to reach skills.sh: ${error instanceof Error ? error.message : String(error)}`, 502, { url }, error);
		} finally {
			clearTimeout(timer);
		}
	}
	/**
	* Search Skills.sh by keyword and enrich each result with its description from skills.sh.
	*/
	async search(query, options = {}) {
		const normalizedQuery = query.trim();
		if (!normalizedQuery) return {
			query: "",
			skills: [],
			totalCount: 0
		};
		const limit = Math.min(Math.max(Math.trunc(options.limit ?? 20), 1), 50);
		const params = new URLSearchParams({
			q: normalizedQuery,
			limit: String(limit)
		});
		const url = `${this.baseUrl}/api/search?${params.toString()}`;
		const response = await this.fetchWithTimeout(url, { accept: "application/json" });
		if (!response.ok) throw new SkillManagerError("NETWORK_ERROR", `skills.sh search returned HTTP ${response.status}`, 502, {
			status: response.status,
			url
		});
		let data;
		try {
			data = await response.json();
		} catch (error) {
			throw new SkillManagerError("NETWORK_ERROR", "skills.sh search returned invalid JSON", 502, { url }, error);
		}
		const rawItems = Array.isArray(data.skills) ? data.skills : [];
		const validItems = [];
		for (const raw of rawItems) {
			if (!raw || typeof raw.source !== "string" || typeof raw.skillId !== "string") continue;
			try {
				const { normalized } = parseSkillSource(raw.source);
				const skillId = assertValidSkillId(raw.skillId);
				const id = typeof raw.id === "string" && raw.id.trim() ? raw.id.trim() : `${normalized}/${skillId}`;
				validItems.push({
					id,
					source: normalized,
					skillId,
					name: typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : skillId,
					installs: typeof raw.installs === "number" && Number.isFinite(raw.installs) ? raw.installs : 0,
					pageUrl: buildSkillsShPageUrl(normalized, skillId, this.baseUrl),
					inlineDescription: typeof raw.description === "string" ? raw.description.trim() : ""
				});
			} catch {}
		}
		const enrich = options.enrichDescriptions !== false;
		const skills = await mapWithConcurrency(validItems, this.enrichConcurrency, async (item) => {
			const description = item.inlineDescription || (enrich ? await this.resolveDescription(item.source, item.skillId, item.pageUrl) : "");
			return {
				id: item.id,
				source: item.source,
				skillId: item.skillId,
				name: item.name,
				description,
				installs: item.installs,
				pageUrl: item.pageUrl,
				installed: false
			};
		});
		return {
			query: normalizedQuery,
			skills,
			totalCount: typeof data.count === "number" ? data.count : skills.length
		};
	}
	/**
	* Fetch the full Skill Snapshot (files + hash) from `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>`.
	*/
	async fetchSnapshot(source, skillId) {
		const { owner, repo } = parseSkillSource(source);
		const validSkillId = assertValidSkillId(skillId);
		const url = `${this.baseUrl}/api/download/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/${encodeURIComponent(validSkillId)}`;
		const response = await this.fetchWithTimeout(url, { accept: "application/json" });
		if (response.status === 404 || response.status === 410) throw new SkillManagerError("SOURCE_UNAVAILABLE", `Skill "${owner}/${repo}/${validSkillId}" is no longer available on skills.sh (HTTP ${response.status})`, 404, {
			source: `${owner}/${repo}`,
			skillId: validSkillId,
			status: response.status
		});
		if (!response.ok) throw new SkillManagerError("NETWORK_ERROR", `skills.sh download returned HTTP ${response.status}`, 502, {
			source: `${owner}/${repo}`,
			skillId: validSkillId,
			status: response.status
		});
		let payload;
		try {
			payload = await response.json();
		} catch (error) {
			throw new SkillManagerError("INVALID_SNAPSHOT", `skills.sh returned malformed snapshot JSON for "${owner}/${repo}/${validSkillId}"`, 422, {
				source: `${owner}/${repo}`,
				skillId: validSkillId
			}, error);
		}
		if (!Array.isArray(payload.files) || payload.files.length === 0) throw new SkillManagerError("INVALID_SNAPSHOT", `skills.sh snapshot for "${owner}/${repo}/${validSkillId}" contains no files`, 422, {
			source: `${owner}/${repo}`,
			skillId: validSkillId
		});
		const files = [];
		for (const entry of payload.files) {
			if (!entry || typeof entry !== "object" || typeof entry.path !== "string" || typeof entry.contents !== "string") throw new SkillManagerError("INVALID_SNAPSHOT", `skills.sh snapshot for "${owner}/${repo}/${validSkillId}" contains an invalid file entry`, 422);
			files.push({
				path: entry.path,
				contents: entry.contents
			});
		}
		const hash = typeof payload.hash === "string" && payload.hash.trim().length > 0 ? payload.hash.trim() : computeSnapshotHash(files);
		const cacheKey = `${owner}/${repo}/${validSkillId}`;
		const description = extractDescriptionFromFiles(files);
		if (description) this.setCachedDescription(cacheKey, description);
		return {
			files,
			hash
		};
	}
	getCachedDescription(key) {
		const entry = this.descriptionCache.get(key);
		if (!entry) return void 0;
		if (Date.now() > entry.expiresAt) {
			this.descriptionCache.delete(key);
			return;
		}
		return entry.value;
	}
	setCachedDescription(key, value) {
		this.descriptionCache.set(key, {
			value,
			expiresAt: Date.now() + this.cacheTtlMs
		});
	}
	async resolveDescription(source, skillId, pageUrl) {
		const cacheKey = `${source}/${skillId}`;
		const cached = this.getCachedDescription(cacheKey);
		if (cached !== void 0) return cached;
		try {
			const desc = extractDescriptionFromFiles((await this.fetchSnapshot(source, skillId)).files);
			if (desc) {
				this.setCachedDescription(cacheKey, desc);
				return desc;
			}
		} catch {}
		try {
			const htmlRes = await this.fetchWithTimeout(pageUrl, { accept: "text/html" });
			if (htmlRes.ok) {
				const metaDesc = extractMetaDescriptionFromHtml(await htmlRes.text());
				if (metaDesc) {
					this.setCachedDescription(cacheKey, metaDesc);
					return metaDesc;
				}
			}
		} catch {}
		this.setCachedDescription(cacheKey, "");
		return "";
	}
};
// src/skill-manager.ts
async function pathExists(targetPath) {
	try {
		await access(targetPath);
		return true;
	} catch {
		return false;
	}
}
async function countFilesRecursive(dir) {
	let count = 0;
	let entries;
	try {
		entries = await readdir(dir, { withFileTypes: true });
	} catch {
		return 0;
	}
	for (const entry of entries) if (entry.isDirectory()) count += await countFilesRecursive(join(dir, entry.name));
	else if (entry.isFile()) count += 1;
	return count;
}
function normalizeSnapshotFiles(files, localName, fallbackDescription) {
	const skillMdIndex = files.findIndex((file) => file.path.toLowerCase() === "skill.md");
	if (skillMdIndex === -1) throw new SkillManagerError("INVALID_SNAPSHOT", `Snapshot for "${localName}" does not contain a top-level SKILL.md`, 422, { localName });
	const seen = /* @__PURE__ */ new Set();
	const normalized = [];
	for (let i = 0; i < files.length; i += 1) {
		const file = files[i];
		const targetPath = i === skillMdIndex ? "SKILL.md" : file.path;
		const dedupeKey = targetPath.toLowerCase();
		if (seen.has(dedupeKey)) continue;
		seen.add(dedupeKey);
		const contents = i === skillMdIndex ? ensureDshDiscoverableSkillMd(file.contents, localName, fallbackDescription) : file.contents;
		normalized.push({
			path: targetPath,
			contents
		});
	}
	return normalized;
}
var SkillManagerService = class {
	skillsRoot;
	store;
	client;
	probeDshDiscovery;
	now;
	onBeforeSwap;
	constructor(options) {
		this.skillsRoot = options.skillsRoot;
		this.store = options.store;
		this.client = options.client;
		this.probeDshDiscovery = options.probeDshDiscovery;
		this.now = options.now ?? (() => Date.now());
		this.onBeforeSwap = options.onBeforeSwap;
	}
	async getStatus() {
		const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot);
		const state = await this.store.readState();
		const records = Object.values(state.skills);
		return {
			skillsRoot: canonicalRoot,
			managedCount: records.length,
			updatesAvailableCount: records.filter((r) => r.sourceStatus === "update_available").length,
			unavailableCount: records.filter((r) => r.sourceStatus === "source_unavailable").length,
			lastCheckedAt: state.lastCheckedAt
		};
	}
	async search(query, limit = 20) {
		const [searchResult, managedRecords] = await Promise.all([this.client.search(query, {
			limit,
			enrichDescriptions: true
		}), this.store.list()]);
		const managedById = /* @__PURE__ */ new Map();
		const managedByLocalName = /* @__PURE__ */ new Map();
		for (const rec of managedRecords) {
			managedById.set(rec.id, rec);
			managedByLocalName.set(rec.localName, rec);
		}
		const enriched = searchResult.skills.map((item) => {
			const candidateLocalName = normalizeSkillDirName(item.skillId);
			const record = managedById.get(item.id) ?? managedByLocalName.get(candidateLocalName);
			if (!record) return item;
			return {
				...item,
				installed: true,
				localName: record.localName,
				updateAvailable: record.sourceStatus === "update_available",
				sourceStatus: record.sourceStatus
			};
		});
		return {
			query: searchResult.query,
			skills: enriched,
			totalCount: searchResult.totalCount
		};
	}
	async listManaged() {
		const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot);
		const records = await this.store.list();
		const probe = this.probeDshDiscovery ? await this.probeDshDiscovery().catch(() => ({
			checked: false,
			names: /* @__PURE__ */ new Set()
		})) : {
			checked: false,
			names: /* @__PURE__ */ new Set()
		};
		return Promise.all(records.map((record) => this.buildManagedView(canonicalRoot, record, probe)));
	}
	async install(input) {
		const { normalized: normalizedSource } = parseSkillSource(input.source);
		const validSkillId = assertValidSkillId(input.skillId);
		const localName = normalizeSkillDirName(validSkillId);
		const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot);
		const targetDir = await resolveSafeSkillDir(canonicalRoot, localName);
		const existingRecord = await this.store.get(localName);
		const diskExists = await pathExists(targetDir);
		if ((existingRecord || diskExists) && !input.overwrite) throw new SkillManagerError("ALREADY_EXISTS", existingRecord ? `Skill "${localName}" is already installed (${existingRecord.source}). Confirm overwrite to reinstall.` : `Directory "${localName}" already exists in DSH Skill Root. Confirm overwrite to replace it.`, 409, {
			localName,
			managed: Boolean(existingRecord),
			existingId: existingRecord?.id,
			existingSource: existingRecord?.source
		});
		const snapshot = await this.client.fetchSnapshot(normalizedSource, validSkillId);
		const fallbackDesc = input.description?.trim() || extractDescriptionFromFiles(snapshot.files);
		const normalizedFiles = normalizeSnapshotFiles(snapshot.files, localName, fallbackDesc);
		await this.writeSnapshotAtomically("install", canonicalRoot, localName, targetDir, normalizedFiles);
		const timestamp = this.now();
		const record = {
			localName,
			id: `${normalizedSource}/${validSkillId}`,
			source: normalizedSource,
			skillId: validSkillId,
			name: input.name?.trim() || validSkillId,
			description: extractDescriptionFromFiles(normalizedFiles) || fallbackDesc,
			installs: typeof input.installs === "number" && Number.isFinite(input.installs) ? input.installs : 0,
			pageUrl: buildSkillsShPageUrl(normalizedSource, validSkillId),
			installedHash: snapshot.hash,
			latestHash: snapshot.hash,
			installedAt: existingRecord?.installedAt ?? timestamp,
			updatedAt: timestamp,
			lastCheckedAt: timestamp,
			sourceStatus: "available"
		};
		await this.store.upsert(record);
		const probe = this.probeDshDiscovery ? await this.probeDshDiscovery().catch(() => ({
			checked: false,
			names: /* @__PURE__ */ new Set()
		})) : {
			checked: false,
			names: /* @__PURE__ */ new Set()
		};
		return this.buildManagedView(canonicalRoot, record, probe);
	}
	async checkUpdates(localName) {
		const records = localName !== void 0 ? [await this.requireManagedRecord(localName)] : await this.store.list();
		const checkedAt = this.now();
		const results = [];
		for (const record of records) {
			const entry = await this.checkSingleRecord(record, checkedAt);
			results.push(entry);
		}
		await this.store.updateLastCheckedAt(checkedAt);
		return {
			checkedAt,
			checkedCount: results.length,
			updatesAvailable: results.filter((r) => r.status === "update_available").length,
			unavailableCount: results.filter((r) => r.status === "source_unavailable").length,
			failedCount: results.filter((r) => r.status === "check_failed").length,
			results
		};
	}
	async update(localName) {
		const validName = assertValidSkillDirName(localName);
		const record = await this.requireManagedRecord(validName);
		const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot);
		const targetDir = await resolveSafeSkillDir(canonicalRoot, validName);
		const timestamp = this.now();
		let snapshot;
		try {
			snapshot = await this.client.fetchSnapshot(record.source, record.skillId);
		} catch (error) {
			if (isSkillManagerError(error) && error.code === "SOURCE_UNAVAILABLE") {
				await this.store.upsert({
					...record,
					lastCheckedAt: timestamp,
					sourceStatus: "source_unavailable",
					lastError: error.message
				});
				throw error;
			}
			const message = error instanceof Error ? error.message : String(error);
			await this.store.upsert({
				...record,
				lastCheckedAt: timestamp,
				sourceStatus: "check_failed",
				lastError: message
			});
			throw new SkillManagerError("UPDATE_FAILED", `Failed to update "${validName}": ${message}`, 502, { localName: validName }, error);
		}
		const fallbackDesc = extractDescriptionFromFiles(snapshot.files) || record.description;
		const normalizedFiles = normalizeSnapshotFiles(snapshot.files, validName, fallbackDesc);
		try {
			await this.writeSnapshotAtomically("update", canonicalRoot, validName, targetDir, normalizedFiles);
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			await this.store.upsert({
				...record,
				lastCheckedAt: timestamp,
				lastError: message
			});
			if (isSkillManagerError(error) && error.code === "PATH_SECURITY_ERROR") throw error;
			throw new SkillManagerError("UPDATE_FAILED", `Update failed for "${validName}" and previous version was preserved: ${message}`, 502, {
				localName: validName,
				rolledBack: true
			}, error);
		}
		const updatedRecord = {
			...record,
			description: extractDescriptionFromFiles(normalizedFiles) || record.description,
			installedHash: snapshot.hash,
			latestHash: snapshot.hash,
			updatedAt: timestamp,
			lastCheckedAt: timestamp,
			sourceStatus: "available",
			lastError: void 0
		};
		await this.store.upsert(updatedRecord);
		const probe = this.probeDshDiscovery ? await this.probeDshDiscovery().catch(() => ({
			checked: false,
			names: /* @__PURE__ */ new Set()
		})) : {
			checked: false,
			names: /* @__PURE__ */ new Set()
		};
		return this.buildManagedView(canonicalRoot, updatedRecord, probe);
	}
	async updateAll() {
		const targets = (await this.store.list()).filter((r) => r.sourceStatus === "update_available");
		const updated = [];
		const failed = [];
		for (const record of targets) try {
			const view = await this.update(record.localName);
			updated.push(view);
		} catch (error) {
			failed.push({
				localName: record.localName,
				code: isSkillManagerError(error) ? error.code : "UPDATE_FAILED",
				message: error instanceof Error ? error.message : String(error)
			});
		}
		return {
			updated,
			failed
		};
	}
	async uninstall(localName) {
		const validName = assertValidSkillDirName(localName);
		await this.requireManagedRecord(validName);
		const canonicalRoot = await ensureDshSkillRoot(this.skillsRoot);
		const targetDir = await resolveSafeSkillDir(canonicalRoot, validName);
		assertInsideRoot(canonicalRoot, targetDir, { allowEqual: false });
		try {
			if ((await lstat(targetDir)).isSymbolicLink()) throw new SkillManagerError("PATH_SECURITY_ERROR", `Refusing to delete symlink "${validName}"`, 400, { localName: validName });
		} catch (error) {
			if (error.code !== "ENOENT") throw error;
		}
		await rm(targetDir, {
			recursive: true,
			force: true
		});
		await this.store.remove(validName);
		return {
			localName: validName,
			removedPath: targetDir
		};
	}
	async requireManagedRecord(localName) {
		const validName = assertValidSkillDirName(localName);
		const record = await this.store.get(validName);
		if (!record) throw new SkillManagerError("NOT_MANAGED", `Skill "${validName}" is not managed by dsh-skills-sh-manager`, 404, { localName: validName });
		return record;
	}
	async checkSingleRecord(record, checkedAt) {
		try {
			const snapshot = await this.client.fetchSnapshot(record.source, record.skillId);
			const status = snapshot.hash !== record.installedHash ? "update_available" : "available";
			await this.store.upsert({
				...record,
				latestHash: snapshot.hash,
				lastCheckedAt: checkedAt,
				sourceStatus: status,
				lastError: void 0
			});
			return {
				localName: record.localName,
				id: record.id,
				status,
				installedHash: record.installedHash,
				latestHash: snapshot.hash
			};
		} catch (error) {
			const status = isSkillManagerError(error) && error.code === "SOURCE_UNAVAILABLE" ? "source_unavailable" : "check_failed";
			const message = error instanceof Error ? error.message : String(error);
			await this.store.upsert({
				...record,
				lastCheckedAt: checkedAt,
				sourceStatus: status,
				lastError: message
			});
			return {
				localName: record.localName,
				id: record.id,
				status,
				installedHash: record.installedHash,
				error: message
			};
		}
	}
	async writeSnapshotAtomically(operation, canonicalRoot, localName, targetDir, files) {
		const stagedDir = await resolveStagingPath(canonicalRoot, `${operation}-${randomUUID()}`);
		const backupDir = await resolveStagingPath(canonicalRoot, `backup-${randomUUID()}`);
		let movedOriginalToBackup = false;
		try {
			await mkdir(stagedDir, { recursive: true });
			for (const file of files) {
				const { absolutePath } = await resolveSafeSnapshotFilePath(canonicalRoot, stagedDir, file.path);
				await mkdir(dirname(absolutePath), { recursive: true });
				await writeFile(absolutePath, file.contents, "utf8");
			}
			if (this.onBeforeSwap) await this.onBeforeSwap({
				operation,
				localName,
				stagedDir
			});
			if (await pathExists(targetDir)) {
				await rename(targetDir, backupDir);
				movedOriginalToBackup = true;
			}
			await rename(stagedDir, targetDir);
			if (movedOriginalToBackup) await rm(backupDir, {
				recursive: true,
				force: true
			}).catch(() => {});
		} catch (error) {
			if (movedOriginalToBackup) {
				await rm(targetDir, {
					recursive: true,
					force: true
				}).catch(() => {});
				await rename(backupDir, targetDir).catch(() => {});
			}
			await rm(stagedDir, {
				recursive: true,
				force: true
			}).catch(() => {});
			throw error;
		}
	}
	async buildManagedView(canonicalRoot, record, probe) {
		const installedPath = join(canonicalRoot, record.localName);
		const skillMdPath = join(installedPath, "SKILL.md");
		let dshDiscovery = "missing";
		try {
			if (!isDshDiscoverableSkillMd(await readFile(skillMdPath, "utf8"))) dshDiscovery = "invalid";
			else if (probe.checked && probe.names.has(record.localName)) dshDiscovery = "discovered";
			else dshDiscovery = "disk_only";
		} catch {
			dshDiscovery = "missing";
		}
		const filesCount = await countFilesRecursive(installedPath);
		return {
			...record,
			filesCount,
			dshDiscovery,
			updateAvailable: record.sourceStatus === "update_available",
			installedPath
		};
	}
};
// src/index.ts
const name = ENTRY_ID;
function apply(ctx, options = {}) {
	const skillsRoot = resolveDshSkillRoot({ dshHome: options.dshHome });
	const store = new ManagedManifestStore(skillsRoot);
	const client = new SkillsShClient({ fetchImpl: options.fetchImpl });
	ctx.inject(["connection"], (host) => {
		const disposers = makeSkillsManagerFetchRoutes(new SkillManagerService({
			skillsRoot,
			store,
			client,
			probeDshDiscovery: () => probeDshLiveDiscovery(host)
		})).map((route) => host.connection.fetch.register(route));
		host.logger?.info?.(`[${ENTRY_ID}] registered ${disposers.length} routes (skillsRoot=${skillsRoot})`);
		return () => {
			for (const dispose of disposers) dispose();
		};
	});
}
export { ManagedManifestStore, SkillManagerError, SkillManagerService, SkillsShClient, apply, isSkillManagerError, makeSkillsManagerFetchRoutes, name, resolveDshSkillRoot };

//# sourceMappingURL=index.js.map