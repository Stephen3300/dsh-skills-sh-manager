export type SkillManagerErrorCode =
  | 'PATH_SECURITY_ERROR'
  | 'INVALID_INPUT'
  | 'ALREADY_EXISTS'
  | 'NOT_MANAGED'
  | 'SKILL_NOT_FOUND'
  | 'SOURCE_UNAVAILABLE'
  | 'INVALID_SNAPSHOT'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'UPDATE_FAILED'

export interface SkillManagerErrorDetails {
  readonly [key: string]: unknown
}

export class SkillManagerError extends Error {
  readonly code: SkillManagerErrorCode
  readonly httpStatus: number
  readonly details?: SkillManagerErrorDetails

  constructor(
    code: SkillManagerErrorCode,
    message: string,
    httpStatus = 400,
    details?: SkillManagerErrorDetails,
    cause?: unknown,
  ) {
    super(message, cause !== undefined ? { cause } : undefined)
    this.name = 'SkillManagerError'
    this.code = code
    this.httpStatus = httpStatus
    this.details = details
  }
}

export function isSkillManagerError(error: unknown): error is SkillManagerError {
  return error instanceof SkillManagerError
}
