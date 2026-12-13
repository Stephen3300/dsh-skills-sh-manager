export type SkillManagerErrorCode = 'PATH_SECURITY_ERROR' | 'INVALID_INPUT' | 'ALREADY_EXISTS' | 'NOT_MANAGED' | 'SKILL_NOT_FOUND' | 'SOURCE_UNAVAILABLE' | 'INVALID_SNAPSHOT' | 'NETWORK_ERROR' | 'TIMEOUT_ERROR' | 'UPDATE_FAILED';
export interface SkillManagerErrorDetails {
    readonly [key: string]: unknown;
}
export declare class SkillManagerError extends Error {
    readonly code: SkillManagerErrorCode;
    readonly httpStatus: number;
    readonly details?: SkillManagerErrorDetails;
    constructor(code: SkillManagerErrorCode, message: string, httpStatus?: number, details?: SkillManagerErrorDetails, cause?: unknown);
}
export declare function isSkillManagerError(error: unknown): error is SkillManagerError;
//# sourceMappingURL=errors.d.ts.map