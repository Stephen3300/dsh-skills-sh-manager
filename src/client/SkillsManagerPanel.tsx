import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import type {
  DshDiscoveryState,
  ManagedSkillView,
  RemoteSkillListing,
  SourceStatus,
} from '../protocol.ts'
import { isApiRequestError, type SkillsManagerApiClient } from './api.ts'
import { IconExternalLink, IconSkillsSh } from './icons.tsx'

export interface SkillsManagerPanelProps {
  readonly api: SkillsManagerApiClient
  readonly title?: string
}

type ActiveTab = 'discover' | 'managed'

type ConfirmDialogState =
  | {
    readonly kind: 'overwrite'
    readonly item: RemoteSkillListing
    readonly reason: string
  }
  | {
    readonly kind: 'update'
    readonly skill: ManagedSkillView
  }
  | {
    readonly kind: 'update-all'
    readonly count: number
  }
  | {
    readonly kind: 'uninstall'
    readonly skill: ManagedSkillView
  }

interface NoticeBanner {
  readonly tone: 'info' | 'success' | 'warning' | 'error'
  readonly message: string
}

const QUICK_QUERIES = ['find-skills', 'react', 'typescript', 'testing', 'git']

export function formatInstalls(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0'
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`
  return String(count)
}

function formatTimestamp(ms?: number): string {
  if (!ms) return '未检查'
  try {
    return new Date(ms).toLocaleString()
  } catch {
    return String(ms)
  }
}

function discoveryLabel(state: DshDiscoveryState): { text: string; tone: string } {
  switch (state) {
    case 'discovered':
      return { text: 'DSH 已发现', tone: 'success' }
    case 'disk_only':
      return { text: '已写入 DSH 目录', tone: 'info' }
    case 'invalid':
      return { text: 'SKILL.md 格式异常', tone: 'warning' }
    case 'missing':
      return { text: '本机文件缺失', tone: 'danger' }
  }
}

function sourceStatusLabel(status: SourceStatus): { text: string; tone: string } {
  switch (status) {
    case 'available':
      return { text: '最新', tone: 'success' }
    case 'update_available':
      return { text: '有更新', tone: 'warning' }
    case 'source_unavailable':
      return { text: '来源失效', tone: 'danger' }
    case 'check_failed':
      return { text: '检查失败', tone: 'danger' }
  }
}

const PANEL_STYLES = `
.dsm-root {
  position: relative;
  display: flex;
  flex-direction: column;
  height: clamp(460px, calc(100vh - 210px), 680px);
  min-height: 420px;
  color: var(--dsw-alias-label-primary, #1f2937);
  font-size: 13px;
  line-height: 1.5;
  box-sizing: border-box;
}
.dsm-root * { box-sizing: border-box; }
.dsm-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.12));
}
.dsm-title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #111827);
  margin: 0;
}
.dsm-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsm-root-path {
  margin-top: 6px;
  display: inline-block;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.06));
  color: var(--dsw-alias-label-secondary, #374151);
  border: 1px solid var(--dsw-alias-border-l3, rgba(15, 23, 42, 0.08));
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsm-tabs {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.dsm-tab {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  background: transparent;
  color: var(--dsw-alias-label-secondary, #4b5563);
  padding: 6px 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
}
.dsm-tab:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.05));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-tab[aria-selected="true"] {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent);
  border-color: var(--dsw-alias-state-business-primary, #2563eb);
  color: var(--dsw-alias-state-business-primary, #1d4ed8);
  font-weight: 600;
}
.dsm-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  border: 1px solid transparent;
}
.dsm-badge-info {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 12%, transparent);
  color: var(--dsw-alias-state-business-primary, #1d4ed8);
  border-color: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 28%, transparent);
}
.dsm-badge-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 12%, transparent);
  color: var(--dsw-alias-state-success-primary, #15803d);
  border-color: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 28%, transparent);
}
.dsm-badge-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 14%, transparent);
  color: var(--dsw-alias-state-warning-primary, #b45309);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 32%, transparent);
}
.dsm-badge-danger {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent);
  color: var(--dsw-alias-state-error-primary, #dc2626);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 30%, transparent);
}
.dsm-notice {
  margin-top: 10px;
  padding: 8px 12px;
  border-radius: 8px;
  font-size: 12px;
  color: var(--dsw-alias-label-primary, #1f2937);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.dsm-notice-info {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 28%, transparent);
}
.dsm-notice-success {
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-success-primary, #15803d) 28%, transparent);
}
.dsm-notice-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 12%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 30%, transparent);
}
.dsm-notice-error {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 10%, transparent);
  border: 1px solid color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 30%, transparent);
}
.dsm-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
  flex-wrap: wrap;
}
.dsm-input {
  flex: 1;
  min-width: 180px;
  height: 34px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.2));
  background: var(--dsw-alias-bg-base, #ffffff);
  color: var(--dsw-alias-label-primary, #111827);
  font-size: 13px;
}
.dsm-input::placeholder {
  color: var(--dsw-alias-label-tertiary, #6b7280);
}
.dsm-btn {
  appearance: none;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.18));
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.05));
  color: var(--dsw-alias-label-primary, #1f2937);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.dsm-btn:hover:not(:disabled) {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.09));
}
.dsm-btn:disabled { opacity: 0.5; cursor: not-allowed; }
.dsm-btn-primary {
  background: var(--dsw-alias-state-business-primary, #2563eb);
  border-color: var(--dsw-alias-state-business-primary, #2563eb);
  color: #ffffff;
}
.dsm-btn-primary:hover:not(:disabled) {
  background: color-mix(in srgb, var(--dsw-alias-state-business-primary, #2563eb) 88%, #000000);
}
.dsm-btn-danger {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 12%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary, #dc2626) 35%, transparent);
  color: var(--dsw-alias-state-error-primary, #dc2626);
}
.dsm-btn-warning {
  background: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 14%, transparent);
  border-color: color-mix(in srgb, var(--dsw-alias-state-warning-primary, #d97706) 38%, transparent);
  color: var(--dsw-alias-state-warning-primary, #b45309);
}
.dsm-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.dsm-chip {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.04));
  color: var(--dsw-alias-label-secondary, #374151);
  border-radius: 999px;
  padding: 2px 10px;
  font-size: 11px;
  cursor: pointer;
}
.dsm-chip:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(15, 23, 42, 0.08));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-body {
  flex: 1;
  overflow-y: auto;
  margin-top: 12px;
  padding-right: 4px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.dsm-card {
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.14));
  border-radius: 10px;
  padding: 12px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.03));
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.dsm-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.dsm-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--dsw-alias-label-primary, #111827);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.dsm-card-desc {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary, #374151);
}
.dsm-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 11px;
  color: var(--dsw-alias-label-tertiary, #4b5563);
}
.dsm-link {
  color: var(--dsw-alias-state-business-primary, #2563eb);
  text-decoration: none;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.dsm-link:hover { text-decoration: underline; }
.dsm-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.dsm-empty {
  border: 1px dashed var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.2));
  border-radius: 10px;
  padding: 28px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary, #4b5563);
}
.dsm-error-text {
  font-size: 11px;
  color: var(--dsw-alias-state-error-primary, #dc2626);
  margin: 4px 0 0;
}
.dsm-modal-backdrop {
  position: absolute;
  inset: 0;
  background: var(--dsw-alias-bg-mask-1, rgba(15, 23, 42, 0.45));
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 20;
  border-radius: 10px;
}
.dsm-modal {
  width: min(440px, 100%);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-base, #ffffff));
  color: var(--dsw-alias-label-primary, #111827);
  border: 1px solid var(--dsw-alias-border-l2, rgba(15, 23, 42, 0.16));
  border-radius: 12px;
  padding: 16px;
  box-shadow: 0 18px 42px rgba(0, 0, 0, 0.24);
}
.dsm-modal h4 { margin: 0 0 8px; font-size: 15px; color: var(--dsw-alias-label-primary, #111827); }
.dsm-modal p { margin: 0 0 12px; font-size: 12px; color: var(--dsw-alias-label-secondary, #374151); }
.dsm-modal code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11px;
  padding: 1px 4px;
  border-radius: 4px;
  background: var(--dsw-alias-bg-module-platform, rgba(15, 23, 42, 0.06));
  color: var(--dsw-alias-label-primary, #111827);
}
.dsm-modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
`

export function SkillsManagerPanel({ api, title = 'Skills.sh 技能管理' }: SkillsManagerPanelProps) {
  const [activeTab, setActiveTab] = useState<ActiveTab>('discover')
  const [skillsRoot, setSkillsRoot] = useState<string>('')
  const [lastCheckedAt, setLastCheckedAt] = useState<number | undefined>(undefined)

  // Discover state
  const [queryInput, setQueryInput] = useState<string>('')
  const [submittedQuery, setSubmittedQuery] = useState<string>('')
  const [searchResults, setSearchResults] = useState<readonly RemoteSkillListing[]>([])
  const [searchLoading, setSearchLoading] = useState<boolean>(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState<boolean>(false)

  // Managed state
  const [managedSkills, setManagedSkills] = useState<readonly ManagedSkillView[]>([])
  const [managedLoading, setManagedLoading] = useState<boolean>(false)
  const [managedError, setManagedError] = useState<string | null>(null)

  // Operation state
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [checkingUpdates, setCheckingUpdates] = useState<boolean>(false)
  const [notice, setNotice] = useState<NoticeBanner | null>(null)
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null)

  const refreshManaged = useCallback(async (showSuccessNotice = false) => {
    setManagedLoading(true)
    setManagedError(null)
    try {
      const res = await api.listManaged()
      setManagedSkills(res.skills)
      setSkillsRoot(res.skillsRoot)
      setLastCheckedAt(res.lastCheckedAt)
      if (showSuccessNotice) {
        setNotice({
          tone: 'success',
          message: `已刷新本机受管技能列表（共 ${res.skills.length} 项）。`,
        })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      setManagedError(message)
      if (showSuccessNotice) {
        setNotice({
          tone: 'error',
          message: `刷新失败：${message}`,
        })
      }
    } finally {
      setManagedLoading(false)
    }
  }, [api])

  useEffect(() => {
    void refreshManaged()
  }, [refreshManaged])

  // Escape closes confirmation modal without bubbling to outer DSH Settings modal
  useEffect(() => {
    if (!confirmDialog) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation()
        setConfirmDialog(null)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [confirmDialog])

  const runSearch = useCallback(async (rawQuery: string) => {
    const trimmed = rawQuery.trim()
    setSubmittedQuery(trimmed)
    setSearchError(null)
    setNotice(null)

    if (!trimmed) {
      setSearchResults([])
      setHasSearched(false)
      return
    }

    setSearchLoading(true)
    setHasSearched(true)
    try {
      const res = await api.search(trimmed, 20)
      setSearchResults(res.skills)
    } catch (error) {
      setSearchResults([])
      setSearchError(error instanceof Error ? error.message : String(error))
    } finally {
      setSearchLoading(false)
    }
  }, [api])

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault()
    void runSearch(queryInput)
  }

  const managedById = useMemo(() => {
    const map = new Map<string, ManagedSkillView>()
    for (const item of managedSkills) {
      map.set(item.id, item)
    }
    return map
  }, [managedSkills])

  const updatesAvailableCount = useMemo(
    () => managedSkills.filter((s) => s.updateAvailable).length,
    [managedSkills],
  )

  const unavailableCount = useMemo(
    () => managedSkills.filter((s) => s.sourceStatus === 'source_unavailable').length,
    [managedSkills],
  )

  const executeInstall = useCallback(async (item: RemoteSkillListing, overwrite: boolean) => {
    setBusyKey(`install:${item.id}`)
    setNotice(null)
    try {
      const res = await api.install({
        source: item.source,
        skillId: item.skillId,
        name: item.name,
        description: item.description,
        installs: item.installs,
        overwrite,
      })
      await refreshManaged()
      setSearchResults((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? {
              ...entry,
              installed: true,
              localName: res.skill.localName,
              updateAvailable: false,
              sourceStatus: 'available',
            }
            : entry,
        ),
      )
      setNotice({
        tone: 'success',
        message: overwrite
          ? `已覆盖安装「${res.skill.name}」到 DSH 技能目录（${res.skill.localName}）。`
          : `已安装「${res.skill.name}」到 DSH 技能目录（${res.skill.localName}），DSH 将自动发现。`,
      })
    } catch (error) {
      if (isApiRequestError(error) && error.code === 'ALREADY_EXISTS' && !overwrite) {
        setConfirmDialog({
          kind: 'overwrite',
          item,
          reason: error.message,
        })
        return
      }
      setNotice({
        tone: 'error',
        message: `安装「${item.name}」失败：${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setBusyKey(null)
    }
  }, [api, refreshManaged])

  const handleInstallClick = (item: RemoteSkillListing) => {
    const isInstalled = item.installed || managedById.has(item.id)
    if (isInstalled) {
      setConfirmDialog({
        kind: 'overwrite',
        item,
        reason: `技能「${item.name}」已安装在本机 DSH 技能目录中。继续操作将覆盖现有文件。`,
      })
      return
    }
    void executeInstall(item, false)
  }

  const handleCheckUpdates = useCallback(async (localName?: string) => {
    setCheckingUpdates(true)
    setNotice(null)
    try {
      const summary = await api.checkUpdates(localName)
      await refreshManaged()
      if (summary.checkedCount === 0) {
        setNotice({ tone: 'info', message: '当前没有由本插件管理的技能可检查。' })
      } else if (summary.unavailableCount > 0 || summary.failedCount > 0) {
        setNotice({
          tone: 'warning',
          message: `检查完成（共 ${summary.checkedCount} 项）：${summary.updatesAvailable} 项可更新，${summary.unavailableCount} 项来源失效，${summary.failedCount} 项检查失败。`,
        })
      } else if (summary.updatesAvailable > 0) {
        setNotice({
          tone: 'info',
          message: `发现 ${summary.updatesAvailable} 个技能有可用更新，请确认后执行更新。`,
        })
      } else {
        setNotice({
          tone: 'success',
          message: `已检查 ${summary.checkedCount} 个受管技能，均为最新版本。`,
        })
      }
    } catch (error) {
      setNotice({
        tone: 'error',
        message: `检查更新失败：${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setCheckingUpdates(false)
    }
  }, [api, refreshManaged])

  const executeUpdate = useCallback(async (skill: ManagedSkillView) => {
    setBusyKey(`update:${skill.localName}`)
    setNotice(null)
    try {
      const res = await api.update(skill.localName)
      await refreshManaged()
      setNotice({
        tone: 'success',
        message: `已更新「${res.skill.name}」至最新版本（${res.skill.installedHash.slice(0, 8)}）。`,
      })
    } catch (error) {
      await refreshManaged()
      const isUnavailable = isApiRequestError(error) && error.code === 'SOURCE_UNAVAILABLE'
      setNotice({
        tone: 'error',
        message: isUnavailable
          ? `无法更新「${skill.name}」：上游来源已失效（skills.sh 返回 404），已保留本机旧版本。`
          : `更新「${skill.name}」失败（已保留本机旧版本）：${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setBusyKey(null)
    }
  }, [api, refreshManaged])

  const executeUpdateAll = useCallback(async () => {
    setBusyKey('update:all')
    setNotice(null)
    try {
      const res = await api.updateAll()
      await refreshManaged()
      if (res.failed.length === 0) {
        setNotice({ tone: 'success', message: `已成功更新全部 ${res.updated.length} 个技能。` })
      } else {
        setNotice({
          tone: 'warning',
          message: `批量更新完成：成功 ${res.updated.length} 项，失败 ${res.failed.length} 项（失败项均保留原版本）。`,
        })
      }
    } catch (error) {
      setNotice({
        tone: 'error',
        message: `批量更新失败：${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setBusyKey(null)
    }
  }, [api, refreshManaged])

  const executeUninstall = useCallback(async (skill: ManagedSkillView) => {
    setBusyKey(`uninstall:${skill.localName}`)
    setNotice(null)
    try {
      await api.uninstall(skill.localName)
      await refreshManaged()
      setSearchResults((prev) =>
        prev.map((entry) =>
          entry.id === skill.id
            ? { ...entry, installed: false, localName: undefined, updateAvailable: false, sourceStatus: undefined }
            : entry,
        ),
      )
      setNotice({
        tone: 'success',
        message: `已从 DSH 技能目录卸载「${skill.name}」。`,
      })
    } catch (error) {
      setNotice({
        tone: 'error',
        message: `卸载「${skill.name}」失败：${error instanceof Error ? error.message : String(error)}`,
      })
    } finally {
      setBusyKey(null)
    }
  }, [api, refreshManaged])

  const handleConfirmAction = () => {
    const current = confirmDialog
    if (!current) return
    setConfirmDialog(null)
    if (current.kind === 'overwrite') {
      void executeInstall(current.item, true)
    } else if (current.kind === 'update') {
      void executeUpdate(current.skill)
    } else if (current.kind === 'update-all') {
      void executeUpdateAll()
    } else if (current.kind === 'uninstall') {
      void executeUninstall(current.skill)
    }
  }

  return (
    <div className="dsm-root" data-testid="skills-sh-manager-panel">
      <style>{PANEL_STYLES}</style>

      <header className="dsm-header">
        <div>
          <h3 className="dsm-title-row">
            <IconSkillsSh size={18} />
            <span>{title}</span>
          </h3>
          <p className="dsm-subtitle">在线数据源：仅使用 https://www.skills.sh/ · 所有变更严格限定在 DSH 技能目录内</p>
          {skillsRoot && <span className="dsm-root-path" title={skillsRoot}>DSH 技能目录：{skillsRoot}</span>}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <span className="dsm-badge dsm-badge-info">受管 {managedSkills.length}</span>
          {updatesAvailableCount > 0 && (
            <span className="dsm-badge dsm-badge-warning">可更新 {updatesAvailableCount}</span>
          )}
          {unavailableCount > 0 && (
            <span className="dsm-badge dsm-badge-danger">来源失效 {unavailableCount}</span>
          )}
        </div>
      </header>

      <div className="dsm-tabs" role="tablist" aria-label="Skills.sh 导航">
        <button
          type="button"
          role="tab"
          className="dsm-tab"
          aria-selected={activeTab === 'discover'}
          onClick={() => setActiveTab('discover')}
        >
          <span>探索与安装</span>
        </button>
        <button
          type="button"
          role="tab"
          className="dsm-tab"
          aria-selected={activeTab === 'managed'}
          onClick={() => {
            setActiveTab('managed')
            void refreshManaged()
          }}
        >
          <span>已安装技能 ({managedSkills.length})</span>
        </button>
      </div>

      {notice && (
        <div className={`dsm-notice dsm-notice-${notice.tone}`} role="status">
          <span>{notice.message}</span>
          <button type="button" className="dsm-btn" style={{ height: 24, padding: '0 8px' }} onClick={() => setNotice(null)}>
            关闭
          </button>
        </div>
      )}

      {activeTab === 'discover' ? (
        <>
          <form className="dsm-toolbar" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              className="dsm-input"
              aria-label="搜索 Skills.sh 技能关键词"
              placeholder="输入关键词搜索 Skills.sh（例如 find-skills、react、testing）"
              value={queryInput}
              onChange={(event) => setQueryInput(event.target.value)}
            />
            <button type="submit" className="dsm-btn dsm-btn-primary" disabled={searchLoading}>
              {searchLoading ? '搜索中…' : '搜索'}
            </button>
          </form>

          <div className="dsm-chips" aria-label="快捷关键词">
            <span style={{ fontSize: 11, color: 'var(--dsw-alias-label-secondary, #4b5563)' }}>推荐：</span>
            {QUICK_QUERIES.map((keyword) => (
              <button
                key={keyword}
                type="button"
                className="dsm-chip"
                onClick={() => {
                  setQueryInput(keyword)
                  void runSearch(keyword)
                }}
              >
                {keyword}
              </button>
            ))}
          </div>

          <div className="dsm-body">
            {searchLoading && (
              <div className="dsm-empty" role="status">
                正在从 skills.sh 检索技能与简介…
              </div>
            )}

            {!searchLoading && searchError && (
              <div className="dsm-empty" role="alert">
                <p style={{ margin: '0 0 10px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' }}>搜索失败：{searchError}</p>
                <button
                  type="button"
                  className="dsm-btn"
                  onClick={() => void runSearch(submittedQuery || queryInput)}
                >
                  重试
                </button>
              </div>
            )}

            {!searchLoading && !searchError && !hasSearched && (
              <div className="dsm-empty">
                输入关键词或点击上方推荐标签，从 https://www.skills.sh/ 浏览和安装技能。
              </div>
            )}

            {!searchLoading && !searchError && hasSearched && searchResults.length === 0 && (
              <div className="dsm-empty">
                未找到与「{submittedQuery}」匹配的 Skills.sh 技能，请尝试其他关键词。
              </div>
            )}

            {!searchLoading && !searchError && searchResults.map((item) => {
              const managed = managedById.get(item.id)
              const isInstalled = item.installed || Boolean(managed)
              const installing = busyKey === `install:${item.id}`
              return (
                <article key={item.id} className="dsm-card" data-testid={`remote-skill-${item.skillId}`}>
                  <div className="dsm-card-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="dsm-card-title">
                        <span>{item.name}</span>
                        {isInstalled && <span className="dsm-badge dsm-badge-success">已安装</span>}
                        {managed?.updateAvailable && <span className="dsm-badge dsm-badge-warning">有更新</span>}
                        {managed?.sourceStatus === 'source_unavailable' && (
                          <span className="dsm-badge dsm-badge-danger">来源失效</span>
                        )}
                      </div>
                      <p className="dsm-card-desc">
                        {item.description || '该技能在 skills.sh 上未提供简介。'}
                      </p>
                    </div>
                    <div className="dsm-actions">
                      <button
                        type="button"
                        className={`dsm-btn ${isInstalled ? 'dsm-btn-warning' : 'dsm-btn-primary'}`}
                        disabled={busyKey !== null}
                        onClick={() => handleInstallClick(item)}
                      >
                        {installing ? '安装中…' : isInstalled ? '覆盖安装' : '安装'}
                      </button>
                    </div>
                  </div>
                  <div className="dsm-meta">
                    <span>来源：{item.source}</span>
                    <span>安装量：{formatInstalls(item.installs)}</span>
                    <a
                      className="dsm-link"
                      href={item.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Skills.sh 页面</span>
                      <IconExternalLink />
                    </a>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      ) : (
        <>
          <div className="dsm-toolbar">
            <button
              type="button"
              className="dsm-btn dsm-btn-primary"
              disabled={checkingUpdates || busyKey !== null || managedSkills.length === 0}
              onClick={() => void handleCheckUpdates()}
            >
              {checkingUpdates ? '检查更新中…' : '检查全部更新'}
            </button>
            {updatesAvailableCount > 0 && (
              <button
                type="button"
                className="dsm-btn dsm-btn-warning"
                disabled={busyKey !== null}
                onClick={() => setConfirmDialog({ kind: 'update-all', count: updatesAvailableCount })}
              >
                {busyKey === 'update:all' ? '批量更新中…' : `更新全部 (${updatesAvailableCount})`}
              </button>
            )}
            <button
              type="button"
              className="dsm-btn"
              disabled={managedLoading}
              onClick={() => void refreshManaged(true)}
            >
              {managedLoading ? '刷新中…' : '刷新'}
            </button>
            <span style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--dsw-alias-label-secondary, #4b5563)' }}>
              上次检查：{formatTimestamp(lastCheckedAt)}
            </span>
          </div>

          <div className="dsm-body">
            {managedLoading && managedSkills.length === 0 && (
              <div className="dsm-empty" role="status">正在加载本机受管技能…</div>
            )}

            {!managedLoading && managedError && (
              <div className="dsm-empty" role="alert">
                <p style={{ margin: '0 0 10px', color: 'var(--dsw-alias-state-error-primary, #dc2626)' }}>读取本机受管技能失败：{managedError}</p>
                <button type="button" className="dsm-btn" onClick={() => void refreshManaged()}>
                  重试
                </button>
              </div>
            )}

            {!managedLoading && !managedError && managedSkills.length === 0 && (
              <div className="dsm-empty">
                <p style={{ margin: '0 0 10px' }}>尚未通过本插件安装任何 Skills.sh 技能。</p>
                <button type="button" className="dsm-btn dsm-btn-primary" onClick={() => setActiveTab('discover')}>
                  前往搜索并安装
                </button>
              </div>
            )}

            {managedSkills.map((skill) => {
              const discovery = discoveryLabel(skill.dshDiscovery)
              const sourceBadge = sourceStatusLabel(skill.sourceStatus)
              const isUpdating = busyKey === `update:${skill.localName}`
              const isUninstalling = busyKey === `uninstall:${skill.localName}`
              return (
                <article key={skill.localName} className="dsm-card" data-testid={`managed-skill-${skill.localName}`}>
                  <div className="dsm-card-top">
                    <div style={{ minWidth: 0 }}>
                      <div className="dsm-card-title">
                        <span>{skill.name}</span>
                        <span className={`dsm-badge dsm-badge-${discovery.tone}`}>{discovery.text}</span>
                        <span className={`dsm-badge dsm-badge-${sourceBadge.tone}`}>{sourceBadge.text}</span>
                      </div>
                      <p className="dsm-card-desc">
                        {skill.description || '无简介'}
                      </p>
                      {skill.lastError && (
                        <p className="dsm-error-text">最近异常：{skill.lastError}</p>
                      )}
                    </div>
                    <div className="dsm-actions">
                      <button
                        type="button"
                        className="dsm-btn"
                        disabled={checkingUpdates || busyKey !== null}
                        onClick={() => void handleCheckUpdates(skill.localName)}
                      >
                        检查更新
                      </button>
                      {skill.updateAvailable && (
                        <button
                          type="button"
                          className="dsm-btn dsm-btn-warning"
                          disabled={busyKey !== null}
                          onClick={() => setConfirmDialog({ kind: 'update', skill })}
                        >
                          {isUpdating ? '更新中…' : '更新'}
                        </button>
                      )}
                      <button
                        type="button"
                        className="dsm-btn dsm-btn-danger"
                        disabled={busyKey !== null}
                        onClick={() => setConfirmDialog({ kind: 'uninstall', skill })}
                      >
                        {isUninstalling ? '卸载中…' : '卸载'}
                      </button>
                    </div>
                  </div>
                  <div className="dsm-meta">
                    <span>来源：{skill.source}</span>
                    <span>目录名：{skill.localName}</span>
                    <span>文件数：{skill.filesCount}</span>
                    <span>版本：{skill.installedHash.slice(0, 8)}</span>
                    {skill.updateAvailable && skill.latestHash && (
                      <span>最新：{skill.latestHash.slice(0, 8)}</span>
                    )}
                    <a
                      className="dsm-link"
                      href={skill.pageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <span>Skills.sh 页面</span>
                      <IconExternalLink />
                    </a>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}

      {confirmDialog && (
        <div
          className="dsm-modal-backdrop"
          role="dialog"
          aria-modal="true"
          data-testid="confirmation-dialog"
        >
          <div className="dsm-modal">
            {confirmDialog.kind === 'overwrite' && (
              <>
                <h4>确认覆盖安装</h4>
                <p>{confirmDialog.reason}</p>
                <p>
                  来源：<strong>{confirmDialog.item.source}</strong> · 技能：<strong>{confirmDialog.item.name}</strong>
                </p>
              </>
            )}
            {confirmDialog.kind === 'update' && (
              <>
                <h4>确认更新技能</h4>
                <p>
                  将从 skills.sh 下载最新快照并更新 <strong>{confirmDialog.skill.name}</strong>（
                  {confirmDialog.skill.installedHash.slice(0, 8)} → {confirmDialog.skill.latestHash.slice(0, 8)}）。
                  若更新失败将自动回滚并保留当前版本。
                </p>
              </>
            )}
            {confirmDialog.kind === 'update-all' && (
              <>
                <h4>确认批量更新</h4>
                <p>
                  将为 {confirmDialog.count} 个有新版本的受管技能执行更新。单个技能更新失败不会影响其他技能，并自动回滚保留旧版。
                </p>
              </>
            )}
            {confirmDialog.kind === 'uninstall' && (
              <>
                <h4>确认卸载技能</h4>
                <p>
                  即将从 DSH 技能目录永久删除 <strong>{confirmDialog.skill.name}</strong>（目录：
                  <code>{confirmDialog.skill.installedPath}</code>），删除后 DSH 将不再加载该技能。
                </p>
              </>
            )}
            <div className="dsm-modal-footer">
              <button type="button" className="dsm-btn" onClick={() => setConfirmDialog(null)}>
                取消
              </button>
              <button
                type="button"
                className={`dsm-btn ${confirmDialog.kind === 'uninstall' ? 'dsm-btn-danger' : 'dsm-btn-primary'}`}
                data-testid="confirm-dialog-submit"
                onClick={handleConfirmAction}
              >
                {confirmDialog.kind === 'overwrite' && '确认覆盖安装'}
                {confirmDialog.kind === 'update' && '确认更新'}
                {confirmDialog.kind === 'update-all' && '确认更新全部'}
                {confirmDialog.kind === 'uninstall' && '确认卸载'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
