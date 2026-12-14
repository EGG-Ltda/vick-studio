import { registerHooks } from 'node:module'
registerHooks({
  load(url, context, next) {
    return url.endsWith('.css')
      ? { format: 'module', source: '', shortCircuit: true }
      : next(url, context)
  },
})
import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost',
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
  'KeyboardEvent',
  'FocusEvent',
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
  ResizeObserver: class {
    observe() {}
    disconnect() {}
  },
  requestAnimationFrame: (callback: FrameRequestCallback) =>
    setTimeout(() => callback(Date.now()), 0),
  cancelAnimationFrame: clearTimeout,
})
dom.window.HTMLElement.prototype.scrollIntoView = function () {}
dom.window.HTMLDialogElement.prototype.showModal = function () {
  this.setAttribute('open', '')
}
dom.window.HTMLDialogElement.prototype.close = function () {
  this.removeAttribute('open')
}
const React = await import('react')
const { act, createElement: h, useState } = React
const { createRoot } = await import('react-dom/client')
const { SalonModal } = await import('../src/components/SalonModal')
const { default: FinanceEntryForm } = await import(
  '../src/pages/dashboard/FinanceEntryForm'
)
const roots: ReturnType<typeof createRoot>[] = []
function mount(node: React.ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  act(() => root.render(node))
}
function click(element: Element) {
  act(() => (element as HTMLElement).click())
}
function cancel(dialog: HTMLDialogElement) {
  const event = new Event('cancel', { cancelable: true })
  act(() => dialog.dispatchEvent(event))
  assert.equal(event.defaultPrevented, true)
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.innerHTML = ''
})

test('shared modal preserves drafts on backdrop and Escape; X dismisses and restores focus', () => {
  const trigger = document.createElement('button')
  document.body.append(trigger)
  trigger.focus()
  let closed = 0
  function Fixture() {
    const [open, setOpen] = useState(true)
    return open
      ? h(
          SalonModal,
          {
            title: 'Cadastro',
            description: 'Teste',
            onClose: () => {
              closed++
              setOpen(false)
            },
          },
          h('input', { defaultValue: 'Regina' }),
        )
      : null
  }
  mount(h(Fixture))
  const dialog = document.querySelector('dialog')!
  const input = dialog.querySelector('input')!
  input.value = 'Nome em edição'
  click(dialog)
  cancel(dialog)
  assert.equal(closed, 0)
  assert.equal(dialog.open, true)
  assert.equal(input.value, 'Nome em edição')
  const close = dialog.querySelector(
    'button[aria-label="Fechar formulário"]',
  )! as HTMLButtonElement
  close.focus()
  assert.equal(document.activeElement, close)
  assert.equal(close.type, 'button')
  click(close)
  assert.equal(closed, 1)
  assert.equal(document.querySelector('dialog'), null)
  assert.equal(document.activeElement, trigger)
})

test('busy modal ignores external dismissal and disables X', () => {
  mount(
    h(
      SalonModal,
      {
        title: 'Salvando',
        description: 'Teste',
        busy: true,
        onClose: () => assert.fail('must stay open'),
      },
      h('input', { defaultValue: 'Preservar' }),
    ),
  )
  const dialog = document.querySelector('dialog')!
  click(dialog)
  cancel(dialog)
  click(dialog.querySelector('button')!)
  assert.equal(dialog.open, true)
  assert.equal(dialog.querySelector('button')!.disabled, true)
})

test('financial form preserves data after failed save and closes after success', async () => {
  const originalFetch = globalThis.fetch
  let fail = true
  let saved = 0
  globalThis.fetch = async () =>
    new Response(
      JSON.stringify(
        fail
          ? { success: false, message: 'Falha ao salvar' }
          : { success: true, data: { id: 1 } },
      ),
      {
        status: fail ? 500 : 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )
  function Fixture() {
    const [open, setOpen] = useState(true)
    return open
      ? h(FinanceEntryForm, {
          kind: 'product',
          options: {
            employees: [],
            products: [],
            customers: [],
            treatments: [],
          },
          pending: [],
          onClose: () => assert.fail('must stay open'),
          onSaved: () => {
            saved++
            setOpen(false)
          },
        })
      : null
  }
  try {
    mount(h(Fixture))
    const dialog = document.querySelector('dialog')!
    const inputs = dialog.querySelectorAll('input')
    for (const [index, value] of ['Produto teste', '25'].entries())
      act(() => {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          'value',
        )!.set!.call(inputs[index], value)
        inputs[index].dispatchEvent(new Event('input', { bubbles: true }))
      })
    click(dialog)
    cancel(dialog)
    const form = dialog.querySelector('form')!
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    assert.ok(dialog.querySelector('[role="alert"]'))
    assert.equal(inputs[0].value, 'Produto teste')
    assert.equal(dialog.open, true)
    assert.equal(saved, 0)
    fail = false
    await act(async () => {
      form.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      )
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    assert.equal(saved, 1)
    assert.equal(document.querySelector('dialog'), null)
  } finally {
    globalThis.fetch = originalFetch
  }
})
