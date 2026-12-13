import type { DshDiscoveryProbeResult } from './skill-manager.ts';
export interface DshSkillSummaryLike {
    readonly name?: string;
    readonly source?: string;
}
export interface DshSkillsRegistryLike {
    list?: (options?: {
        cwd?: string;
        scope?: unknown;
    }) => Promise<readonly DshSkillSummaryLike[]>;
    snapshot?: (options?: {
        cwd?: string;
        scope?: unknown;
    }) => Promise<{
        readonly skills?: readonly DshSkillSummaryLike[];
    }>;
}
export interface DshPresetScopeLeaseLike {
    readonly key?: unknown;
    readonly [Symbol.asyncDispose]?: () => Promise<void>;
    readonly dispose?: () => Promise<void> | void;
}
export interface DshAgentPresetsLike {
    list?: () => readonly {
        readonly id: string;
        readonly broken?: boolean;
    }[] | Promise<readonly {
        readonly id: string;
        readonly broken?: boolean;
    }[]>;
    acquireScope?: (id: string) => Promise<DshPresetScopeLeaseLike | undefined>;
}
export interface DshHostLike {
    get?: (name: string) => unknown;
}
/**
 * Probe DSH's live skill registry (across preset scopes on DSH 0.2.x/0.3.x, falling back to global scope)
 * to report whether installed skills have been discovered by DSH.
 */
export declare function probeDshLiveDiscovery(host: DshHostLike): Promise<DshDiscoveryProbeResult>;
//# sourceMappingURL=dsh-discovery.d.ts.map