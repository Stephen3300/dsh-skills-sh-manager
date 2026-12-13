import { type BatchUpdateSummary, type ManagedSkillView, type ManagerStatus, type RemoteSkillListing, type UpdateCheckSummary } from '../protocol.ts';
export declare class ApiRequestError extends Error {
    readonly status: number;
    readonly code: string;
    readonly details?: Record<string, unknown>;
    constructor(message: string, status: number, code: string, details?: Record<string, unknown>);
}
export declare function isApiRequestError(error: unknown): error is ApiRequestError;
export interface SkillsManagerApiClient {
    getStatus(): Promise<ManagerStatus>;
    search(query: string, limit?: number): Promise<{
        query: string;
        skills: readonly RemoteSkillListing[];
        totalCount: number;
    }>;
    listManaged(): Promise<{
        skillsRoot: string;
        lastCheckedAt?: number;
        skills: readonly ManagedSkillView[];
    }>;
    install(input: {
        source: string;
        skillId: string;
        name?: string;
        description?: string;
        installs?: number;
        overwrite?: boolean;
    }): Promise<{
        ok: boolean;
        skill: ManagedSkillView;
    }>;
    checkUpdates(localName?: string): Promise<UpdateCheckSummary>;
    update(localName: string): Promise<{
        ok: boolean;
        skill: ManagedSkillView;
    }>;
    updateAll(): Promise<{
        ok: boolean;
    } & BatchUpdateSummary>;
    uninstall(localName: string): Promise<{
        ok: boolean;
        localName: string;
        removedPath: string;
    }>;
}
export declare class SkillsManagerApi implements SkillsManagerApiClient {
    private readonly fetchImpl;
    constructor(fetchImpl?: typeof fetch);
    private requestJson;
    getStatus(): Promise<ManagerStatus>;
    search(query: string, limit?: number): Promise<{
        query: string;
        skills: readonly RemoteSkillListing[];
        totalCount: number;
    }>;
    listManaged(): Promise<{
        skillsRoot: string;
        lastCheckedAt?: number;
        skills: readonly ManagedSkillView[];
    }>;
    install(input: {
        source: string;
        skillId: string;
        name?: string;
        description?: string;
        installs?: number;
        overwrite?: boolean;
    }): Promise<{
        ok: boolean;
        skill: ManagedSkillView;
    }>;
    checkUpdates(localName?: string): Promise<UpdateCheckSummary>;
    update(localName: string): Promise<{
        ok: boolean;
        skill: ManagedSkillView;
    }>;
    updateAll(): Promise<{
        ok: boolean;
    } & BatchUpdateSummary>;
    uninstall(localName: string): Promise<{
        ok: boolean;
        localName: string;
        removedPath: string;
    }>;
}
//# sourceMappingURL=api.d.ts.map