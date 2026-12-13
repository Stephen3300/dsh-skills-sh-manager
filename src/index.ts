import { probeDshLiveDiscovery, type DshHostLike } from './dsh-discovery.ts'
import { ManagedManifestStore } from './managed-store.ts'
import { resolveDshSkillRoot } from './path-guard.ts'
import { ENTRY_ID } from './protocol.ts'
import { makeSkillsManagerFetchRoutes, type ConnectionFetchRoute } from './routes.ts'
import { SkillManagerService } from './skill-manager.ts'
import { SkillsShClient } from './skills-sh.ts'

export const name = ENTRY_ID

export interface HostConnectionLike {
  readonly fetch: {
    register(route: ConnectionFetchRoute): () => Promise<void> | void
  }
}

export interface HostContextLike extends DshHostLike {
  readonly connection?: HostConnectionLike
  readonly logger?: {
    info?: (...args: unknown[]) => void
    warn?: (...args: unknown[]) => void
  }
  inject(
    deps: readonly string[],
    callback: (host: HostContextLike & { readonly connection: HostConnectionLike }) => void | (() => void),
  ): void
}

export interface HostApplyOptions {
  readonly dshHome?: string
  readonly fetchImpl?: typeof fetch
}

export function apply(ctx: HostContextLike, options: HostApplyOptions = {}): void {
  const skillsRoot = resolveDshSkillRoot({ dshHome: options.dshHome })
  const store = new ManagedManifestStore(skillsRoot)
  const client = new SkillsShClient({ fetchImpl: options.fetchImpl })

  // Register transport-agnostic /api/skills-sh-manager/* routes on connection.fetch
  // so both Web and Desktop requests pass through DSH's centralized trust & auth fence.
  ctx.inject(['connection'], (host) => {
    const service = new SkillManagerService({
      skillsRoot,
      store,
      client,
      probeDshDiscovery: () => probeDshLiveDiscovery(host),
    })

    const disposers = makeSkillsManagerFetchRoutes(service).map((route) => host.connection.fetch.register(route))
    host.logger?.info?.(`[${ENTRY_ID}] registered ${disposers.length} routes (skillsRoot=${skillsRoot})`)

    return () => {
      for (const dispose of disposers) {
        void dispose()
      }
    }
  })
}

export { ManagedManifestStore } from './managed-store.ts'
export { SkillManagerError, isSkillManagerError } from './errors.ts'
export { resolveDshSkillRoot } from './path-guard.ts'
export { makeSkillsManagerFetchRoutes } from './routes.ts'
export { SkillManagerService } from './skill-manager.ts'
export { SkillsShClient } from './skills-sh.ts'
export type * from './protocol.ts'
