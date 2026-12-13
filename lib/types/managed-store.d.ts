import type { ManagedSkillRecord } from './protocol.ts';
export interface ManagedManifestState {
    readonly version: 1;
    readonly lastCheckedAt?: number;
    readonly skills: Record<string, ManagedSkillRecord>;
}
export declare class ManagedManifestStore {
    private readonly skillsRoot;
    private writeChain;
    constructor(skillsRoot: string);
    getSkillsRoot(): string;
    readState(): Promise<ManagedManifestState>;
    list(): Promise<ManagedSkillRecord[]>;
    get(localName: string): Promise<ManagedSkillRecord | undefined>;
    findById(id: string): Promise<ManagedSkillRecord | undefined>;
    upsert(record: ManagedSkillRecord): Promise<ManagedSkillRecord>;
    remove(localName: string): Promise<boolean>;
    updateLastCheckedAt(timestamp: number): Promise<void>;
    mutate(updater: (state: ManagedManifestState) => ManagedManifestState | Promise<ManagedManifestState>): Promise<ManagedManifestState>;
    private writeAtomically;
}
//# sourceMappingURL=managed-store.d.ts.map