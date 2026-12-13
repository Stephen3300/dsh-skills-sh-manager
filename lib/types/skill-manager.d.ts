import type { ManagedManifestStore } from './managed-store.ts';
import type { BatchUpdateSummary, ManagedSkillView, ManagerStatus, UpdateCheckSummary } from './protocol.ts';
import { type SkillsShClient, type SkillsShSearchResult } from './skills-sh.ts';
export interface InstallSkillInput {
    readonly source: string;
    readonly skillId: string;
    readonly name?: string;
    readonly description?: string;
    readonly installs?: number;
    readonly overwrite?: boolean;
}
export interface DshDiscoveryProbeResult {
    readonly checked: boolean;
    readonly names: ReadonlySet<string>;
}
export interface SkillManagerServiceOptions {
    readonly skillsRoot: string;
    readonly store: ManagedManifestStore;
    readonly client: SkillsShClient;
    readonly probeDshDiscovery?: () => Promise<DshDiscoveryProbeResult>;
    readonly now?: () => number;
    /** Internal test seam to simulate a failure during atomic swap so rollback can be verified. */
    readonly onBeforeSwap?: (context: {
        operation: 'install' | 'update';
        localName: string;
        stagedDir: string;
    }) => Promise<void>;
}
export declare class SkillManagerService {
    private readonly skillsRoot;
    private readonly store;
    private readonly client;
    private readonly probeDshDiscovery?;
    private readonly now;
    private readonly onBeforeSwap?;
    constructor(options: SkillManagerServiceOptions);
    getStatus(): Promise<ManagerStatus>;
    search(query: string, limit?: number): Promise<SkillsShSearchResult>;
    listManaged(): Promise<ManagedSkillView[]>;
    install(input: InstallSkillInput): Promise<ManagedSkillView>;
    checkUpdates(localName?: string): Promise<UpdateCheckSummary>;
    update(localName: string): Promise<ManagedSkillView>;
    updateAll(): Promise<BatchUpdateSummary>;
    uninstall(localName: string): Promise<{
        readonly localName: string;
        readonly removedPath: string;
    }>;
    private requireManagedRecord;
    private checkSingleRecord;
    private writeSnapshotAtomically;
    private buildManagedView;
}
//# sourceMappingURL=skill-manager.d.ts.map