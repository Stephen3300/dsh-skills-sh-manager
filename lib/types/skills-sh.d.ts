import { type RemoteSkillListing, type SkillSnapshot, type SnapshotFile } from './protocol.ts';
export interface SkillsShRawSearchItem {
    readonly id?: string;
    readonly source?: string;
    readonly skillId?: string;
    readonly name?: string;
    readonly installs?: number;
    readonly description?: string;
}
export interface SkillsShSearchResult {
    readonly query: string;
    readonly skills: readonly RemoteSkillListing[];
    readonly totalCount: number;
}
export interface SkillsShClientOptions {
    readonly fetchImpl?: typeof fetch;
    readonly baseUrl?: string;
    readonly timeoutMs?: number;
    readonly cacheTtlMs?: number;
    readonly enrichConcurrency?: number;
}
/**
 * Validate and split a `source` string of the form `<owner>/<repo>`.
 */
export declare function parseSkillSource(source: string): {
    readonly owner: string;
    readonly repo: string;
    readonly normalized: string;
};
/**
 * Validate a Skills.sh skillId segment.
 */
export declare function assertValidSkillId(skillId: string): string;
/**
 * Build the canonical `https://www.skills.sh/<owner>/<repo>/<skillId>` page URL.
 */
export declare function buildSkillsShPageUrl(source: string, skillId: string, baseUrl?: string): string;
/**
 * Enforce ADR-0001: all outgoing online requests must stay on https://www.skills.sh (or https://skills.sh).
 */
export declare function assertAllowedSkillsShBaseUrl(baseUrl: string): string;
/**
 * Compute deterministic skills-sh-tree-v2 SHA-256 hash when upstream omits hash.
 */
export declare function computeSnapshotHash(files: readonly SnapshotFile[]): string;
export declare function extractMetaDescriptionFromHtml(html: string): string;
export declare class SkillsShClient {
    private readonly fetchImpl;
    private readonly baseUrl;
    private readonly timeoutMs;
    private readonly cacheTtlMs;
    private readonly enrichConcurrency;
    private readonly descriptionCache;
    constructor(options?: SkillsShClientOptions);
    private fetchWithTimeout;
    /**
     * Search Skills.sh by keyword and enrich each result with its description from skills.sh.
     */
    search(query: string, options?: {
        readonly limit?: number;
        readonly enrichDescriptions?: boolean;
    }): Promise<SkillsShSearchResult>;
    /**
     * Fetch the full Skill Snapshot (files + hash) from `https://www.skills.sh/api/download/<owner>/<repo>/<skillId>`.
     */
    fetchSnapshot(source: string, skillId: string): Promise<SkillSnapshot>;
    private getCachedDescription;
    private setCachedDescription;
    private resolveDescription;
}
//# sourceMappingURL=skills-sh.d.ts.map