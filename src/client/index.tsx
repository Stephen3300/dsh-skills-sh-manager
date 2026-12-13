import { ENTRY_ID, PACKAGE_NAME } from '../protocol.ts'
import { SkillsManagerApi } from './api.ts'
import { IconSkillsSh } from './icons.tsx'
import { en, zh, type LocaleKey } from './locales.ts'
import { SkillsManagerPanel } from './SkillsManagerPanel.tsx'

export interface SlotRegistration {
  readonly name: string
  readonly id?: string
  readonly key?: string
  readonly order?: number
  readonly label?: () => string
  readonly locale?: string
  readonly inject?: () => object
}

export interface ClientSlotsLike {
  inject(name: string, factory: () => () => void): () => void
  register(spec: SlotRegistration, component?: unknown): () => void
}

export interface ClientLocaleLike {
  register(namespace: string, dictionaries: Record<string, Record<string, string>>): () => void
  bind(namespace: string): (key: LocaleKey) => string
}

export interface ClientContextLike {
  readonly slots: ClientSlotsLike
  readonly locale?: ClientLocaleLike
  effect(factory: () => (() => void) | void, label?: string): void
}

export const inject = ['slots', 'locale', 'connection']

export function apply(ctx: ClientContextLike): void {
  const api = new SkillsManagerApi()

  if (ctx.locale) {
    ctx.effect(
      () => ctx.locale!.register(PACKAGE_NAME, { zh, en }),
      `${PACKAGE_NAME}: dictionaries`,
    )
  }

  const labelFor = (key: LocaleKey): string => {
    if (ctx.locale) {
      try {
        return ctx.locale.bind(PACKAGE_NAME)(key)
      } catch {
        return zh[key]
      }
    }
    return zh[key]
  }

  ctx.effect(
    () =>
      ctx.slots.inject('settings.section', () =>
        ctx.slots.register(
          {
            name: 'settings.section',
            id: ENTRY_ID,
            order: 15,
            label: () => labelFor('nav'),
            locale: PACKAGE_NAME,
            inject: () => ({}),
          },
          () => <SkillsManagerPanel api={api} title={labelFor('title')} />,
        )),
    `${PACKAGE_NAME}: settings section`,
  )

  ctx.effect(
    () =>
      ctx.slots.inject('settings.section.icon', () =>
        ctx.slots.register(
          {
            name: 'settings.section.icon',
            id: ENTRY_ID,
            order: 0,
            inject: () => ({}),
          },
          (owner: { size?: number }) => <IconSkillsSh size={owner?.size ?? 16} />,
        )),
    `${PACKAGE_NAME}: settings section icon`,
  )
}
