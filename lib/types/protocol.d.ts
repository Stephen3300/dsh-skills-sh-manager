export declare const PACKAGE_NAME = "dsh-skills-sh-manager";
export declare const ENTRY_ID = "skills-sh-manager";
export declare const API_ROOT = "/api/skills-sh-manager";
export declare const SKILLS_SH_ORIGIN = "https://www.skills.sh";
export type SourceStatus = 'available' | 'update_available' | 'source_unavailable' | 'check_failed';
export type DshDiscoveryState = 'discovered' | 'disk_only' | 'invalid' | 'missing';
export interface RemoteSkillListing {
    readonly id: string;
    readonly source: string;
    readonly skillId: string;
    readonly name: string;
    readonly description: string;
    readonly installs: number;
    readonly pageUrl: string;
    readonly installed: boolean;
    readonly localName?: string;
    readonly updateAvailable?: boolean;
    readonly sourceStatus?: SourceStatus;
}
export interface SnapshotFile {
    readonly path: string;
    readonly contents: string;
}
export interface SkillSnapshot {
    readonly files: readonly SnapshotFile[];
    readonly hash: string;
}
export interface ManagedSkillRecord {
    readonly localName: string;
    readonly id: string;
    readonly source: string;
    readonly skillId: string;
    readonly name: string;
    readonly description: string;
    readonly installs: number;
    readonly pageUrl: string;
    readonly installedHash: string;
    readonly latestHash: string;
    readonly installedAt: number;
    readonly updatedAt: number;
    readonly lastCheckedAt?: number;
    readonly sourceStatus: SourceStatus;
    readonly lastError?: string;
}
export interface ManagedSkillView extends ManagedSkillRecord {
    readonly filesCount: number;
    readonly dshDiscovery: DshDiscoveryState;
    readonly updateAvailable: boolean;
    readonly installedPath: string;
}
export interface ManagerStatus {
    readonly skillsRoot: string;
    readonly managedCount: number;
    readonly updatesAvailableCount: number;
    readonly unavailableCount: number;
    readonly lastCheckedAt?: number;
}
export interface UpdateCheckEntry {
    readonly localName: string;
    readonly id: string;
    readonly status: SourceStatus;
    readonly installedHash: string;
    readonly latestHash?: string;
    readonly error?: string;
}
export interface UpdateCheckSummary {
    readonly checkedAt: number;
    readonly checkedCount: number;
    readonly updatesAvailable: number;
    readonly unavailableCount: number;
    readonly failedCount: number;
    readonly results: readonly UpdateCheckEntry[];
}
export interface BatchUpdateSummary {
    readonly updated: readonly ManagedSkillView[];
    readonly failed: readonly {
        localName: string;
        code: string;
        message: string;
    }[];
}
//# sourceMappingURL=protocol.d.ts.map