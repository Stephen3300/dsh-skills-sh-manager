import type { SkillManagerService } from './skill-manager.ts';
export type ConnectionFetchMethod = 'GET' | 'HEAD' | 'POST';
export interface ConnectionFetchRoute {
    readonly path: string;
    readonly methods: readonly ConnectionFetchMethod[];
    readonly requestBody: 'buffered' | 'streaming';
    readonly fetch: (request: Request) => Promise<Response>;
}
export declare function makeSkillsManagerFetchRoutes(service: SkillManagerService): ConnectionFetchRoute[];
//# sourceMappingURL=routes.d.ts.map