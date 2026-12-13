import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

describe('DSH plugin bundle manifest and built client artifact', () => {
  it('declares valid dsh.bundle and dsh.client metadata in package.json', async () => {
    const pkgPath = resolve(process.cwd(), 'package.json')
    const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as {
      name: string
      engines?: { dsh?: string }
      exports?: Record<string, unknown>
      dsh?: { bundle?: { patch?: string }; client?: { platform?: string } }
    }

    expect(pkg.name).toBe('dsh-skills-sh-manager')
    expect(pkg.dsh?.bundle?.patch).toBe('./cordis.patch.yml')
    expect(pkg.dsh?.client?.platform).toBe('web')
    expect(pkg.exports?.['.']).toBeDefined()
    expect(pkg.exports?.['./client']).toBeDefined()
    expect(pkg.engines?.dsh).toBeTruthy()
  })

  it('loads lib/client.js through DSH window.__ModuleLoader__.load factory contract', async () => {
    const clientCode = await readFile(resolve(process.cwd(), 'lib/client.js'), 'utf8')
    let registeredId = ''
    let registeredFactory: ((req: (id: string) => unknown) => Record<string, unknown>) | undefined

    const loader = {
      load(spec: { id: string; factory: (req: (id: string) => unknown) => Record<string, unknown> }) {
        registeredId = spec.id
        registeredFactory = spec.factory
      },
    }

    const execute = new Function('window', clientCode)
    execute({ __ModuleLoader__: loader })

    expect(registeredId).toBe('dsh-skills-sh-manager')
    expect(typeof registeredFactory).toBe('function')

    const exportsObj = registeredFactory!((id) => {
      if (id === 'react') return { useState: () => [], useEffect: () => {}, useCallback: (fn: unknown) => fn, useMemo: (fn: () => unknown) => fn() }
      if (id === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') }
      throw new Error(`Unexpected external require: ${id}`)
    })

    expect(Array.isArray(exportsObj.inject)).toBe(true)
    expect(typeof exportsObj.apply).toBe('function')
  })
})
