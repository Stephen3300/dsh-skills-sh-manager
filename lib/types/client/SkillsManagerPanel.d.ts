import { type SkillsManagerApiClient } from './api.ts';
export interface SkillsManagerPanelProps {
    readonly api: SkillsManagerApiClient;
    readonly title?: string;
}
export declare function formatInstalls(count: number): string;
export declare function SkillsManagerPanel({ api, title }: SkillsManagerPanelProps): import("react").JSX.Element;
//# sourceMappingURL=SkillsManagerPanel.d.ts.map