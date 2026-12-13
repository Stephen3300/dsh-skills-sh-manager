import {
  API_ROOT,
  type BatchUpdateSummary,
  type ManagedSkillView,
  type ManagerStatus,
  type RemoteSkillListing,
  type UpdateCheckSummary,
} from '../protocol.ts'

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly details?: Record<string, unknown>

  constructor(message: string, status: number, code: string, details?: Record<string, unknown>) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
    this.details = details
  }
}

export function isApiRequestError(error: unknown): error is ApiRequestError {
  return error instanceof ApiRequestError
}

function resolveApiUrl(path: string): string {
  if (!path.startsWith('/') || typeof document === 'undefined') return path
  try {
    return new URL(path.slice(1), document.baseURI).href
  } catch {
    return path
  }
}

export interface SkillsManagerApiClient {
  getStatus(): Promise<ManagerStatus>
  search(query: string, limit?: number): Promise<{ query: string; skills: readonly RemoteSkillListing[]; totalCount: number }>
  listManaged(): Promise<{ skillsRoot: string; lastCheckedAt?: number; skills: readonly ManagedSkillView[] }>
  install(input: {
    source: string
    skillId: string
    name?: string
    description?: string
    installs?: number
    overwrite?: boolean
  }): Promise<{ ok: boolean; skill: ManagedSkillView }>
  checkUpdates(localName?: string): Promise<UpdateCheckSummary>
  update(localName: string): Promise<{ ok: boolean; skill: ManagedSkillView }>
  updateAll(): Promise<{ ok: boolean } & BatchUpdateSummary>
  uninstall(localName: string): Promise<{ ok: boolean; localName: string; removedPath: string }>
}

export class SkillsManagerApi implements SkillsManagerApiClient {
  private readonly fetchImpl: typeof fetch

  constructor(fetchImpl?: typeof fetch) {
    this.fetchImpl = fetchImpl ?? ((input, init) => fetch(input, init))
  }

  private async requestJson<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response
    try {
      response = await this.fetchImpl(resolveApiUrl(path), {
        credentials: 'same-origin',
        ...init,
        headers: {
          'content-type': 'application/json',
          ...(init?.headers ?? {}),
        },
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      throw new ApiRequestError(`Network request failed: ${message}`, 0, 'NETWORK_ERROR')
    }

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string
      code?: string
      details?: Record<string, unknown>
    } & T

    if (!response.ok) {
      throw new ApiRequestError(
        payload.error || `Request failed with HTTP ${response.status}`,
        response.status,
        payload.code || 'HTTP_ERROR',
        payload.details,
      )
    }

    return payload
  }

  getStatus(): Promise<ManagerStatus> {
    return this.requestJson<ManagerStatus>(`${API_ROOT}/status`)
  }

  search(
    query: string,
    limit = 20,
  ): Promise<{ query: string; skills: readonly RemoteSkillListing[]; totalCount: number }> {
    const params = new URLSearchParams({ q: query, limit: String(limit) })
    return this.requestJson(`${API_ROOT}/search?${params.toString()}`)
  }

  listManaged(): Promise<{ skillsRoot: string; lastCheckedAt?: number; skills: readonly ManagedSkillView[] }> {
    return this.requestJson(`${API_ROOT}/managed`)
  }

  install(input: {
    source: string
    skillId: string
    name?: string
    description?: string
    installs?: number
    overwrite?: boolean
  }): Promise<{ ok: boolean; skill: ManagedSkillView }> {
    return this.requestJson(`${API_ROOT}/install`, {
      method: 'POST',
      body: JSON.stringify(input),
    })
  }

  checkUpdates(localName?: string): Promise<UpdateCheckSummary> {
    return this.requestJson(`${API_ROOT}/check-updates`, {
      method: 'POST',
      body: JSON.stringify(localName ? { localName } : {}),
    })
  }

  update(localName: string): Promise<{ ok: boolean; skill: ManagedSkillView }> {
    return this.requestJson(`${API_ROOT}/update`, {
      method: 'POST',
      body: JSON.stringify({ localName }),
    })
  }

  updateAll(): Promise<{ ok: boolean } & BatchUpdateSummary> {
    return this.requestJson(`${API_ROOT}/update`, {
      method: 'POST',
      body: JSON.stringify({ all: true }),
    })
  }

  uninstall(localName: string): Promise<{ ok: boolean; localName: string; removedPath: string }> {
    return this.requestJson(`${API_ROOT}/uninstall`, {
      method: 'POST',
      body: JSON.stringify({ localName }),
    })
  }
}
