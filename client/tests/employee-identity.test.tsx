import assert from 'node:assert/strict'
import { test } from 'node:test'
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'
registerHooks({
  load(url, context, next) {
    return url.endsWith('.css')
      ? { format: 'module', source: '', shortCircuit: true }
      : next(url, context)
  },
})
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/funcionarios',
  pretendToBeVisual: true,
})
for (const key of [
  'window',
  'document',
  'HTMLElement',
  'HTMLInputElement',
  'HTMLSelectElement',
  'HTMLButtonElement',
  'HTMLDialogElement',
  'Node',
  'Event',
  'MouseEvent',
  'MutationObserver',
])
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: (dom.window as any)[key],
  })
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: dom.window.navigator,
})
Object.assign(globalThis, {
  IS_REACT_ACT_ENVIRONMENT: true,
  requestAnimationFrame: (cb: FrameRequestCallback) =>
    setTimeout(() => cb(Date.now()), 0),
  cancelAnimationFrame: clearTimeout,
})
dom.window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '')
}
dom.window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open')
}
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter } = await import('react-router-dom')
const { AuthContext } = await import('../src/core/auth/authContext')
const { default: EmployeesPage } = await import(
  '../src/pages/dashboard/EmployeesPage'
)
function input(name: string) {
  const label = [...document.querySelectorAll('label')].find(
    (e) => e.textContent?.trim() === name,
  )
  assert.ok(label, name)
  return label.querySelector('input')!
}
function type(node: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(node, value)
    node.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
test('employee form keeps the entered employee name separate from the acting user and linked account on create and edit', async () => {
  const oldFetch = globalThis.fetch,
    posts: Record<string, unknown>[] = [],
    user = {
      id: 1,
      login: 'Gabriel Vieira',
      email: 'criador@example.test',
      isMaster: true,
      isAdmin: true,
      role: 'MASTER' as const,
      permissions: [],
      mustChangePassword: false,
      canManagePasswords: true,
    }
  let employee: Record<string, unknown> | null = null
  globalThis.fetch = async (url, options) => {
    const path = String(url)
    let data: unknown = { pendingCount: 0 }
    if (path.includes('/booking/catalog')) data = { treatments: [] }
    else if (path.includes('/booking/employees')) {
      if (options?.body) {
        const submitted = JSON.parse(String(options.body))
        posts.push(submitted)
        employee = {
          ...submitted,
          id: 101,
          email: 'regina@example.test',
          hours: submitted.hours,
        }
        data = { id: 101 }
      } else
        data = {
          employees: employee ? [employee] : [],
          users: [
            { id: 17, login: 'regina.imolene', email: 'regina@example.test' },
          ],
        }
    }
    return new Response(JSON.stringify({ success: true, data }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  try {
    const context = {
      user,
      isAuthenticated: true,
      isLoading: false,
      mustChangePassword: false,
      refreshAccess: async () => {},
      signIn: async () => user,
      signOut: async () => {},
      changePassword: async () => {},
    }
    await act(async () => {
      root.render(
        h(
          MemoryRouter,
          null,
          h(AuthContext.Provider, { value: context }, h(EmployeesPage)),
        ),
      )
    })
    act(() =>
      [...document.querySelectorAll('button')]
        .find((b) => b.textContent?.trim() === 'Novo funcionário')!
        .click(),
    )
    type(input('Nome completo'), 'Regina Imolene')
    type(input('CPF'), '52998224725')
    const select = document.querySelector('dialog select')!
    act(() => {
      Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'value',
      )!.set!.call(select, '17')
      select.dispatchEvent(new Event('change', { bubbles: true }))
    })
    await act(async () => {
      document
        .querySelector('dialog form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.equal(posts[0].name, 'Regina Imolene')
    assert.equal(posts[0].userId, 17)
    const card = document.querySelector('.employee-card')!
    assert.ok(card.textContent?.includes('Regina Imolene'))
    assert.ok(!card.textContent?.includes('Gabriel Vieira'))
    act(() =>
      document
        .querySelector<HTMLButtonElement>(
          '[aria-label="Editar cadastro e disponibilidade de Regina Imolene"]',
        )!
        .click(),
    )
    assert.equal(input('Nome completo').value, 'Regina Imolene')
    type(input('Nome completo'), 'Regina Imolene Atualizada')
    await act(async () => {
      document
        .querySelector('dialog form')!
        .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })
    assert.equal(posts[1].name, 'Regina Imolene Atualizada')
    assert.equal(posts[1].userId, 17)
  } finally {
    act(() => root.unmount())
    document.body.innerHTML = ''
    globalThis.fetch = oldFetch
  }
})
