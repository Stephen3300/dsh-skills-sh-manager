import { SkillManagerError, isSkillManagerError } from './errors.ts'
import { API_ROOT } from './protocol.ts'
import type { SkillManagerService } from './skill-manager.ts'

export type ConnectionFetchMethod = 'GET' | 'HEAD' | 'POST'

export interface ConnectionFetchRoute {
  readonly path: string
  readonly methods: readonly ConnectionFetchMethod[]
  readonly requestBody: 'buffered' | 'streaming'
  readonly fetch: (request: Request) => Promise<Response>
}

function jsonResponse(status: number, payload: unknown): Response {
  return Response.json(payload, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  const text = (await request.text()).trim()
  if (!text) return {}
  try {
    const parsed = JSON.parse(text) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new SkillManagerError('INVALID_INPUT', 'Request body must be a JSON object', 400)
    }
    return parsed as Record<string, unknown>
  } catch (error) {
    if (isSkillManagerError(error)) throw error
    throw new SkillManagerError('INVALID_INPUT', 'Request body is not valid JSON', 400, undefined, error)
  }
}

function errorResponse(error: unknown): Response {
  if (isSkillManagerError(error)) {
    return jsonResponse(error.httpStatus, {
      error: error.message,
      code: error.code,
      ...(error.details ? { details: error.details } : {}),
    })
  }
  const message = error instanceof Error ? error.message : String(error)
  return jsonResponse(500, {
    error: message,
    code: 'INTERNAL_ERROR',
  })
}

export function makeSkillsManagerFetchRoutes(service: SkillManagerService): ConnectionFetchRoute[] {
  const route = (
    method: 'GET' | 'POST',
    path: string,
    handler: (request: Request, url: URL) => Promise<Response>,
  ): ConnectionFetchRoute => ({
    path,
    methods: [method],
    requestBody: 'buffered',
    fetch: async (request) => {
      if ((request.method || 'GET').toUpperCase() !== method) {
        return jsonResponse(405, {
          error: `Method ${request.method} not allowed`,
          code: 'METHOD_NOT_ALLOWED',
        })
      }
      try {
        const url = new URL(request.url, 'http://localhost')
        return await handler(request, url)
      } catch (error) {
        return errorResponse(error)
      }
    },
  })

  return [
    route('GET', `${API_ROOT}/status`, async () => {
      const status = await service.getStatus()
      return jsonResponse(200, status)
    }),

    route('GET', `${API_ROOT}/search`, async (_request, url) => {
      const q = url.searchParams.get('q') ?? ''
      const rawLimit = Number(url.searchParams.get('limit') ?? '20')
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.trunc(rawLimit), 50) : 20
      const result = await service.search(q, limit)
      return jsonResponse(200, result)
    }),

    route('GET', `${API_ROOT}/managed`, async () => {
      const [status, skills] = await Promise.all([service.getStatus(), service.listManaged()])
      return jsonResponse(200, {
        skillsRoot: status.skillsRoot,
        lastCheckedAt: status.lastCheckedAt,
        skills,
      })
    }),

    route('POST', `${API_ROOT}/install`, async (request) => {
      const body = await readJsonBody(request)
      const source = typeof body.source === 'string' ? body.source.trim() : ''
      const skillId = typeof body.skillId === 'string' ? body.skillId.trim() : ''
      if (!source || !skillId) {
        throw new SkillManagerError('INVALID_INPUT', 'Missing required fields: source, skillId', 400)
      }
      const installed = await service.install({
        source,
        skillId,
        name: typeof body.name === 'string' ? body.name : undefined,
        description: typeof body.description === 'string' ? body.description : undefined,
        installs: typeof body.installs === 'number' ? body.installs : undefined,
        overwrite: body.overwrite === true,
      })
      return jsonResponse(200, { ok: true, skill: installed })
    }),

    route('POST', `${API_ROOT}/check-updates`, async (request) => {
      const body = await readJsonBody(request)
      const localName = typeof body.localName === 'string' && body.localName.trim()
        ? body.localName.trim()
        : undefined
      const summary = await service.checkUpdates(localName)
      return jsonResponse(200, summary)
    }),

    route('POST', `${API_ROOT}/update`, async (request) => {
      const body = await readJsonBody(request)
      if (body.all === true) {
        const batch = await service.updateAll()
        return jsonResponse(200, { ok: batch.failed.length === 0, ...batch })
      }
      const localName = typeof body.localName === 'string' ? body.localName.trim() : ''
      if (!localName) {
        throw new SkillManagerError('INVALID_INPUT', 'Missing required field: localName (or set all: true)', 400)
      }
      const updated = await service.update(localName)
      return jsonResponse(200, { ok: true, skill: updated })
    }),

    route('POST', `${API_ROOT}/uninstall`, async (request) => {
      const body = await readJsonBody(request)
      const localName = typeof body.localName === 'string' ? body.localName.trim() : ''
      if (!localName) {
        throw new SkillManagerError('INVALID_INPUT', 'Missing required field: localName', 400)
      }
      const result = await service.uninstall(localName)
      return jsonResponse(200, { ok: true, ...result })
    }),
  ]
}
