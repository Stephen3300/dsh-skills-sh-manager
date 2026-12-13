export declare const MANIFEST_FILE_NAME = ".skills-sh-manager.json";
export declare const STAGING_DIR_NAME = ".skills-sh-staging";
export interface ResolveDshSkillRootOptions {
    readonly dshHome?: string;
    readonly env?: NodeJS.ProcessEnv;
    readonly homeDir?: string;
}
/**
 * Resolve the canonical DSH Skill Root (`<DSH_HOME>/skills`, defaulting to `~/.dsh/skills`).
 */
export declare function resolveDshSkillRoot(options?: ResolveDshSkillRootOptions): string;
/**
 * Normalize an arbitrary skill identifier into a safe kebab-case DSH directory name.
 */
export declare function normalizeSkillDirName(rawName: string): string;
/**
 * Validate a single top-level skill directory name inside the DSH Skill Root.
 */
export declare function assertValidSkillDirName(skillDirName: string): string;
/**
 * Check whether `candidatePath` lies strictly inside `rootDir` (or equals it when `allowEqual` is true).
 */
export declare function assertInsideRoot(rootDir: string, candidatePath: string, options?: {
    allowEqual?: boolean;
}): string;
/**
 * Ensure `rootDir` exists and is not a symlink pointing to an unexpected location, returning its canonical path.
 */
export declare function ensureDshSkillRoot(rootDir: string): Promise<string>;
/**
 * Verify no existing segment along `targetPath` under `rootDir` is a symlink or escapes the canonical root.
 */
export declare function assertNoSymlinkEscape(rootDir: string, targetPath: string): Promise<string>;
/**
 * Resolve a safe top-level skill directory path strictly inside DSH Skill Root.
 */
export declare function resolveSafeSkillDir(rootDir: string, skillDirName: string): Promise<string>;
/**
 * Validate and resolve a relative POSIX file path from a Skills.sh snapshot into `skillDir`.
 */
export declare function resolveSafeSnapshotFilePath(rootDir: string, skillDir: string, relativeFilePath: string): Promise<{
    readonly normalizedRelativePath: string;
    readonly absolutePath: string;
}>;
/**
 * Resolve the Managed Manifest path strictly inside DSH Skill Root.
 */
export declare function resolveManifestPath(rootDir: string): Promise<string>;
/**
 * Resolve a staging path strictly inside `<DSH Skill Root>/.skills-sh-staging/<operationId>`.
 */
export declare function resolveStagingPath(rootDir: string, operationId: string): Promise<string>;
//# sourceMappingURL=path-guard.d.ts.map