import { type DshHostLike } from './dsh-discovery.ts';
import { type ConnectionFetchRoute } from './routes.ts';
export declare const name = "skills-sh-manager";
export interface HostConnectionLike {
    readonly fetch: {
        register(route: ConnectionFetchRoute): () => Promise<void> | void;
    };
}
export interface HostContextLike extends DshHostLike {
    readonly connection?: HostConnectionLike;
    readonly logger?: {
        info?: (...args: unknown[]) => void;
        warn?: (...args: unknown[]) => void;
    };
    inject(deps: readonly string[], callback: (host: HostContextLike & {
        readonly connection: HostConnectionLike;
    }) => void | (() => void)): void;
}
export interface HostApplyOptions {
    readonly dshHome?: string;
    readonly fetchImpl?: typeof fetch;
}
export declare function apply(ctx: HostContextLike, options?: HostApplyOptions): void;
export { ManagedManifestStore } from './managed-store.ts';
export { SkillManagerError, isSkillManagerError } from './errors.ts';
export { resolveDshSkillRoot } from './path-guard.ts';
export { makeSkillsManagerFetchRoutes } from './routes.ts';
export { SkillManagerService } from './skill-manager.ts';
export { SkillsShClient } from './skills-sh.ts';
export type * from './protocol.ts';
//# sourceMappingURL=index.d.ts.map