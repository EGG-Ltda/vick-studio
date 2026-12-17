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

Object.defineProperty(globalThis, 'FileReader', {
  configurable: true,
  value: dom.window.FileReader,
})
const { ServiceImageEditor } = await import(
  '../src/components/ServiceImageEditor'
)
const { ServiceImage } = await import('../src/components/ServiceImage')
const roots: ReturnType<typeof createRoot>[] = []
const originalFetch = globalThis.fetch
function mount(node: React.ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  act(() => root.render(node))
}
async function choose(file: File) {
  const input = document.querySelector('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.innerHTML = ''
  globalThis.fetch = originalFetch
})

test('invalid type and files larger than 3 MB never upload or discard the previous image', async () => {
  let calls = 0
  globalThis.fetch = async () => {
    calls++
    throw Error('Unexpected upload')
  }
  mount(
    h(ServiceImageEditor, {
      imageId: 7,
      imageAlt: 'Foto existente',
      disabled: false,
      onBusyChange: () => {},
      onChange: () => assert.fail('must retain image'),
    }),
  )
  await choose(
    new dom.window.File(['svg'], 'image.svg', { type: 'image/svg+xml' }),
  )
  assert.match(document.querySelector('[role="alert"]')!.textContent!, /3 MB/)
  await choose(
    new dom.window.File([new Uint8Array(3145729)], 'big.png', {
      type: 'image/png',
    }),
  )
  assert.equal(calls, 0)
  assert.match(document.querySelector('img')!.src, /\/7$/)
})

test('valid upload shows preview, saves its ID, supports alt text and explicit removal', async () => {
  const changes: unknown[] = []
  const busy: boolean[] = []
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(String(init?.body))
    assert.equal(body.mime, 'image/png')
    assert.ok(body.base64)
    return new Response(JSON.stringify({ success: true, data: { id: 8 } }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }
  function Fixture() {
    const [imageId, setId] = useState<number | null>(7)
    const [imageAlt, setAlt] = useState('Imagem anterior')
    return h(ServiceImageEditor, {
      imageId,
      imageAlt,
      disabled: false,
      onBusyChange: (value) => busy.push(value),
      onChange: (id, alt) => {
        changes.push([id, alt])
        setId(id)
        setAlt(alt)
      },
    })
  }
  mount(h(Fixture))
  await choose(
    new dom.window.File(['image bytes'], 'work.png', { type: 'image/png' }),
  )
  assert.match(document.querySelector('img')!.src, /^data:image\/png;base64,/)
  assert.deepEqual(changes[0], [8, 'Imagem anterior'])
  assert.deepEqual(busy, [true, false])
  const alt = document.querySelector('input[type="text"]')! as HTMLInputElement
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(alt, 'Unhas em gel')
    alt.dispatchEvent(new Event('input', { bubbles: true }))
  })
  assert.equal(document.querySelector('img')!.alt, 'Unhas em gel')
  act(() => (document.querySelector('button')! as HTMLButtonElement).click())
  assert.deepEqual(changes.at(-1), [null, ''])
  assert.equal(document.querySelector('img'), null)
})

test('failed upload preserves the saved image and allows retry', async () => {
  const busy: boolean[] = []
  globalThis.fetch = async () => {
    throw Error('Falha no envio')
  }
  mount(
    h(ServiceImageEditor, {
      imageId: 7,
      imageAlt: 'Foto existente',
      disabled: false,
      onBusyChange: (value) => busy.push(value),
      onChange: () => assert.fail('must retain image'),
    }),
  )
  await choose(
    new dom.window.File(['image bytes'], 'work.webp', { type: 'image/webp' }),
  )
  assert.match(document.querySelector('[role="alert"]')!.textContent!, /Falha/)
  assert.match(document.querySelector('img')!.src, /\/7$/)
  assert.deepEqual(busy, [true, false])
  assert.equal(
    (document.querySelector('fieldset')! as HTMLFieldSetElement).disabled,
    false,
  )
})

test('public image failure leaves service information usable and no image is required', () => {
  mount(
    h(
      'article',
      {},
      h(ServiceImage, { imageId: 3, alt: 'Unhas em gel' }),
      h('h3', {}, 'Unha'),
      h('p', {}, 'R$ 100 · 60 minutos'),
    ),
  )
  act(() => document.querySelector('img')!.dispatchEvent(new Event('error')))
  assert.equal(document.querySelector('img'), null)
  assert.match(document.querySelector('article')!.textContent!, /R\$ 100/)
})
