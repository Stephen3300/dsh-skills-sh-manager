import { type LocaleKey } from './locales.ts';
export interface SlotRegistration {
    readonly name: string;
    readonly id?: string;
    readonly key?: string;
    readonly order?: number;
    readonly label?: () => string;
    readonly locale?: string;
    readonly inject?: () => object;
}
export interface ClientSlotsLike {
    inject(name: string, factory: () => () => void): () => void;
    register(spec: SlotRegistration, component?: unknown): () => void;
}
export interface ClientLocaleLike {
    register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void;
    bind(namespace: string): (key: LocaleKey) => string;
}
export interface ClientContextLike {
    readonly slots: ClientSlotsLike;
    readonly locale?: ClientLocaleLike;
    effect(factory: () => (() => void) | void, label?: string): void;
}
export declare const inject: string[];
export declare function apply(ctx: ClientContextLike): void;
//# sourceMappingURL=index.d.ts.map