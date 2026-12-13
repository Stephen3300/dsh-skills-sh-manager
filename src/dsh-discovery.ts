import type { DshDiscoveryProbeResult } from './skill-manager.ts'

export interface DshSkillSummaryLike {
  readonly name?: string
  readonly source?: string
}

export interface DshSkillsRegistryLike {
  list?: (options?: { cwd?: string; scope?: unknown }) => Promise<readonly DshSkillSummaryLike[]>
  snapshot?: (options?: { cwd?: string; scope?: unknown }) => Promise<{
    readonly skills?: readonly DshSkillSummaryLike[]
  }>
}

export interface DshPresetScopeLeaseLike {
  readonly key?: unknown
  readonly [Symbol.asyncDispose]?: () => Promise<void>
  readonly dispose?: () => Promise<void> | void
}

export interface DshAgentPresetsLike {
  list?: () =>
    | readonly { readonly id: string; readonly broken?: boolean }[]
    | Promise<readonly { readonly id: string; readonly broken?: boolean }[]>
  acquireScope?: (id: string) => Promise<DshPresetScopeLeaseLike | undefined>
}

export interface DshHostLike {
  get?: (name: string) => unknown
}

function collectNames(summaries: readonly DshSkillSummaryLike[] | undefined, target: Set<string>): boolean {
  if (!Array.isArray(summaries)) return false
  let sawLocal = false
  for (const item of summaries) {
    if (typeof item?.name === 'string' && item.name.trim()) {
      target.add(item.name.trim())
    }
    if (
      item?.source === 'user-dsh'
      || item?.source === 'user-agents'
      || item?.source === 'project-dsh'
      || item?.source === 'project-agents'
    ) {
      sawLocal = true
    }
  }
  return sawLocal
}

async function readSkillsFromRegistry(
  registry: DshSkillsRegistryLike,
  scope?: unknown,
): Promise<readonly DshSkillSummaryLike[]> {
  if (typeof registry.snapshot === 'function') {
    const snap = await registry.snapshot(scope !== undefined ? { scope } : {})
    if (Array.isArray(snap?.skills)) return snap.skills
  }
  if (typeof registry.list === 'function') {
    const listed = await registry.list(scope !== undefined ? { scope } : {})
    if (Array.isArray(listed)) return listed
  }
  return []
}

/**
 * Probe DSH's live skill registry (across preset scopes on DSH 0.2.x/0.3.x, falling back to global scope)
 * to report whether installed skills have been discovered by DSH.
 */
export async function probeDshLiveDiscovery(host: DshHostLike): Promise<DshDiscoveryProbeResult> {
  const names = new Set<string>()
  const registry = host.get?.('skills') as DshSkillsRegistryLike | undefined
  if (!registry) {
    return { checked: false, names }
  }

  let sawAnyLocal = false
  const presets = host.get?.('agentPresets') as DshAgentPresetsLike | undefined
  if (presets && typeof presets.list === 'function' && typeof presets.acquireScope === 'function') {
    const rawList = await presets.list()
    const list = Array.isArray(rawList) ? rawList : []
    for (const preset of list) {
      if (!preset || preset.broken) continue
      let lease: DshPresetScopeLeaseLike | undefined
      try {
        lease = await presets.acquireScope(preset.id)
        if (!lease) continue
        const skills = await readSkillsFromRegistry(registry, lease.key)
        if (collectNames(skills, names)) {
          sawAnyLocal = true
        }
      } catch {
        // Ignore individual preset errors so one misconfigured preset never breaks discovery checks.
      } finally {
        try {
          const asyncDispose = lease?.[Symbol.asyncDispose]
          if (typeof asyncDispose === 'function') {
            await asyncDispose.call(lease)
          } else if (typeof lease?.dispose === 'function') {
            await lease.dispose()
          }
        } catch {
          // Ignore lease disposal errors.
        }
      }
    }
  }

  if (!sawAnyLocal) {
    try {
      const globalSkills = await readSkillsFromRegistry(registry)
      if (collectNames(globalSkills, names)) {
        sawAnyLocal = true
      }
    } catch {
      // Ignore fallback failures.
    }
  }

  return {
    checked: sawAnyLocal || names.size > 0,
    names,
  }
}
