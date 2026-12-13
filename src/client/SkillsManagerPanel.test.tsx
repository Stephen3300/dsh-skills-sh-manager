// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ManagedSkillView, RemoteSkillListing } from '../protocol.ts'
import { ApiRequestError, type SkillsManagerApiClient } from './api.ts'
import { apply as applyClient, type ClientContextLike } from './index.tsx'
import { SkillsManagerPanel, formatInstalls } from './SkillsManagerPanel.tsx'

;(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function flush(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

function sampleRemote(overrides: Partial<RemoteSkillListing> = {}): RemoteSkillListing {
  return {
    id: 'vercel-labs/skills/find-skills',
    source: 'vercel-labs/skills',
    skillId: 'find-skills',
    name: 'find-skills',
    description: 'Helps users discover and install agent skills.',
    installs: 4_784_234,
    pageUrl: 'https://www.skills.sh/vercel-labs/skills/find-skills',
    installed: false,
    ...overrides,
  }
}

function sampleManaged(overrides: Partial<ManagedSkillView> = {}): ManagedSkillView {
  return {
    localName: 'find-skills',
    id: 'vercel-labs/skills/find-skills',
    source: 'vercel-labs/skills',
    skillId: 'find-skills',
    name: 'find-skills',
    description: 'Helps users discover and install agent skills.',
    installs: 4_784_234,
    pageUrl: 'https://www.skills.sh/vercel-labs/skills/find-skills',
    installedHash: '1111aaaa2222bbbb',
    latestHash: '1111aaaa2222bbbb',
    installedAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
    lastCheckedAt: 1_700_000_000_000,
    sourceStatus: 'available',
    filesCount: 2,
    dshDiscovery: 'discovered',
    updateAvailable: false,
    installedPath: '/home/user/.dsh/skills/find-skills',
    ...overrides,
  }
}

describe('SkillsManagerPanel and DSH Settings slot registration', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(async () => {
    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it('registers independent settings.section and settings.section.icon slots cleanly', () => {
    const registered: Array<{ name: string; id?: string }> = []
    const disposers: Array<() => void> = []

    const ctx: ClientContextLike = {
      locale: {
        register: () => () => {},
        bind: () => (key) => key,
      },
      slots: {
        inject: (_name, factory) => factory(),
        register: (spec) => {
          registered.push({ name: spec.name, id: spec.id })
          return () => {}
        },
      },
      effect: (factory) => {
        const d = factory()
        if (typeof d === 'function') disposers.push(d)
      },
    }

    applyClient(ctx)
    expect(registered).toEqual([
      { name: 'settings.section', id: 'skills-sh-manager' },
      { name: 'settings.section.icon', id: 'skills-sh-manager' },
    ])
    expect(disposers.length).toBe(3)
    expect(formatInstalls(4_784_234)).toBe('4.8M')
    expect(formatInstalls(12_500)).toBe('12.5K')
  })

  it('renders search results with metadata, empty results, network errors, and overwrite confirmation gate', async () => {
    const installCalls: Array<{ overwrite?: boolean }> = []
    let searchMode: 'ok' | 'empty' | 'error' = 'ok'

    const api: SkillsManagerApiClient = {
      getStatus: vi.fn(),
      listManaged: vi.fn(async () => ({ skillsRoot: '/mock/.dsh/skills', skills: [] })),
      search: vi.fn(async (q: string) => {
        if (searchMode === 'error') throw new ApiRequestError('skills.sh unreachable', 502, 'NETWORK_ERROR')
        if (searchMode === 'empty') return { query: q, skills: [], totalCount: 0 }
        return { query: q, skills: [sampleRemote()], totalCount: 1 }
      }),
      install: vi.fn(async (input) => {
        installCalls.push({ overwrite: input.overwrite })
        if (!input.overwrite) {
          throw new ApiRequestError('Directory find-skills already exists', 409, 'ALREADY_EXISTS')
        }
        return { ok: true, skill: sampleManaged() }
      }),
      checkUpdates: vi.fn(),
      update: vi.fn(),
      updateAll: vi.fn(),
      uninstall: vi.fn(),
    }

    await act(async () => {
      root.render(<SkillsManagerPanel api={api} />)
      await flush()
    })

    const submitSearch = async (keyword: string) => {
      const input = container.querySelector('input[type="search"]') as HTMLInputElement
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      await act(async () => {
        setter?.call(input, keyword)
        input.dispatchEvent(new Event('input', { bubbles: true }))
        await flush()
      })
      const form = container.querySelector('form')!
      await act(async () => {
        form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
        await flush()
      })
    }

    // Trigger search via search form
    await submitSearch('find-skills')

    const card = container.querySelector('[data-testid="remote-skill-find-skills"]')!
    expect(card.textContent).toContain('find-skills')
    expect(card.textContent).toContain('Helps users discover and install agent skills.')
    expect(card.textContent).toContain('vercel-labs/skills')
    expect(card.textContent).toContain('4.8M')
    const link = card.querySelector('a')!
    expect(link.getAttribute('href')).toBe('https://www.skills.sh/vercel-labs/skills/find-skills')

    // Click Install -> backend returns 409 ALREADY_EXISTS -> confirmation dialog opens
    const installBtn = Array.from(card.querySelectorAll('button')).find((b) => b.textContent === '安装')!
    await act(async () => {
      installBtn.click()
      await flush()
    })

    expect(installCalls).toEqual([{ overwrite: false }])
    const dialog = container.querySelector('[data-testid="confirmation-dialog"]')!
    expect(dialog.textContent).toContain('确认覆盖安装')

    // Confirm overwrite -> calls install with overwrite: true
    const confirmBtn = container.querySelector('[data-testid="confirm-dialog-submit"]') as HTMLButtonElement
    await act(async () => {
      confirmBtn.click()
      await flush()
    })
    expect(installCalls).toEqual([{ overwrite: false }, { overwrite: true }])

    // Empty result state
    searchMode = 'empty'
    await submitSearch('find-skills')
    expect(container.textContent).toContain('没有搜索到与「find-skills」相关的技能')

    // Network error state with Retry
    searchMode = 'error'
    await submitSearch('find-skills')
    expect(container.textContent).toContain('网络请求失败：无法连接 skills.sh')
    expect(container.textContent).toContain('skills.sh unreachable')
    expect(container.textContent).toContain('重试')
  })

  it('requires explicit confirmation before updating or uninstalling managed skills and displays unavailable sources', async () => {
    let managedList: ManagedSkillView[] = [
      sampleManaged({
        localName: 'find-skills',
        latestHash: '9999eeee8888ffff',
        sourceStatus: 'update_available',
        updateAvailable: true,
      }),
      sampleManaged({
        localName: 'gone-skill',
        id: 'acme/repo/gone-skill',
        skillId: 'gone-skill',
        name: 'gone-skill',
        sourceStatus: 'source_unavailable',
        updateAvailable: false,
        lastError: 'Skill is no longer available on skills.sh (HTTP 404)',
      }),
    ]

    const updateSpy = vi.fn(async () => {
      managedList = managedList.map((s) =>
        s.localName === 'find-skills'
          ? { ...s, installedHash: '9999eeee8888ffff', sourceStatus: 'available', updateAvailable: false }
          : s,
      )
      return { ok: true, skill: managedList[0]! }
    })

    const uninstallSpy = vi.fn(async (localName: string) => {
      managedList = managedList.filter((s) => s.localName !== localName)
      return { ok: true, localName, removedPath: `/mock/.dsh/skills/${localName}` }
    })

    const api: SkillsManagerApiClient = {
      getStatus: vi.fn(),
      search: vi.fn(),
      listManaged: vi.fn(async () => ({ skillsRoot: '/mock/.dsh/skills', skills: managedList })),
      install: vi.fn(),
      checkUpdates: vi.fn(async () => ({
        checkedAt: Date.now(),
        checkedCount: 2,
        updatesAvailable: 1,
        unavailableCount: 1,
        failedCount: 0,
        results: [],
      })),
      update: updateSpy,
      updateAll: vi.fn(),
      uninstall: uninstallSpy,
    }

    await act(async () => {
      root.render(<SkillsManagerPanel api={api} />)
      await flush()
    })

    // Switch to Managed tab
    const managedTab = Array.from(container.querySelectorAll('[role="tab"]'))[1] as HTMLButtonElement
    await act(async () => {
      managedTab.click()
      await flush()
    })

    const goneCard = container.querySelector('[data-testid="managed-skill-gone-skill"]')!
    expect(goneCard.textContent).toContain('来源失效')

    // Click Refresh -> shows explicit refresh success notice
    const refreshBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === '刷新')!
    await act(async () => {
      refreshBtn.click()
      await flush()
    })
    expect(container.textContent).toContain('已刷新本机受管技能列表（共 2 项）')

    // Click Update on find-skills -> must NOT call update until confirmed
    const findCard = container.querySelector('[data-testid="managed-skill-find-skills"]')!
    const updateBtn = Array.from(findCard.querySelectorAll('button')).find((b) => b.textContent === '更新')!
    await act(async () => {
      updateBtn.click()
      await flush()
    })
    expect(updateSpy).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="confirmation-dialog"]')?.textContent).toContain('确认更新技能')

    await act(async () => {
      ;(container.querySelector('[data-testid="confirm-dialog-submit"]') as HTMLButtonElement).click()
      await flush()
    })
    expect(updateSpy).toHaveBeenCalledWith('find-skills')

    // Click Uninstall on gone-skill -> must NOT call uninstall until confirmed
    const goneCardAfter = container.querySelector('[data-testid="managed-skill-gone-skill"]')!
    const uninstallBtn = Array.from(goneCardAfter.querySelectorAll('button')).find((b) => b.textContent === '卸载')!
    await act(async () => {
      uninstallBtn.click()
      await flush()
    })
    expect(uninstallSpy).not.toHaveBeenCalled()
    expect(container.querySelector('[data-testid="confirmation-dialog"]')?.textContent).toContain('确认卸载技能')

    await act(async () => {
      ;(container.querySelector('[data-testid="confirm-dialog-submit"]') as HTMLButtonElement).click()
      await flush()
    })
    expect(uninstallSpy).toHaveBeenCalledWith('gone-skill')
  })
})
