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
const { CustomerAvatar } = await import('../src/pages/dashboard/CustomerAvatar')
const { CustomerPhotoModal } = await import(
  '../src/pages/dashboard/CustomerPhotoModal'
)
const roots: ReturnType<typeof createRoot>[] = []
const originalFetch = globalThis.fetch
function mount(node: React.ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  act(() => root.render(node))
  return root
}
async function choose(file: File) {
  const input = document.querySelector('input[type="file"]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [file] })
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 40))
  })
}
async function save() {
  await act(async () => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
  })
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.innerHTML = ''
  globalThis.fetch = originalFetch
})

test('avatar uses protected URL, displays initials without photo or on image failure, and refreshes a new version', () => {
  const root = mount(
    h(CustomerAvatar, { id: 2, name: 'Carla Silva', photoVersion: null }),
  )
  assert.equal(document.querySelector('img'), null)
  assert.equal(document.querySelector('.customer-avatar')!.textContent, 'CS')
  act(() =>
    root.render(
      h(CustomerAvatar, { id: 2, name: 'Carla Silva', photoVersion: 'v1' }),
    ),
  )
  const image = document.querySelector('img')!
  assert.match(image.src, /\/api\/customers\/2\/photo\?v=v1$/)
  act(() => image.dispatchEvent(new Event('error')))
  assert.equal(document.querySelector('img'), null)
  act(() =>
    root.render(
      h(CustomerAvatar, { id: 2, name: 'Carla Silva', photoVersion: 'v2' }),
    ),
  )
  const refreshed = document.querySelector('img')!
  act(() => refreshed.dispatchEvent(new Event('load')))
  assert.equal(
    document.querySelector('.customer-avatar')!.getAttribute('aria-busy'),
    'false',
  )
  assert.ok(refreshed.classList.contains('is-loaded'))
})

test('invalid photo files are rejected without requests or losing the original avatar', async () => {
  globalThis.fetch = async () => {
    assert.fail('invalid files must not upload')
  }
  mount(
    h(CustomerPhotoModal, {
      id: 2,
      name: 'Carla Silva',
      photoVersion: 'v1',
      onClose: () => {},
      onSaved: () => assert.fail('must not save'),
    }),
  )
  for (const file of [
    new dom.window.File(['svg'], 'photo.svg', { type: 'image/svg+xml' }),
    new dom.window.File([new Uint8Array(3145729)], 'big.png', {
      type: 'image/png',
    }),
  ]) {
    await choose(file)
    assert.match(document.querySelector('[role="alert"]')!.textContent!, /3 MB/)
    assert.match(document.querySelector('img')!.src, /v=v1$/)
  }
})

test('photo is previewed before saving; a failed upload stays open and retry updates only the protected photo', async () => {
  let calls = 0
  const versions: (string | null)[] = []
  globalThis.fetch = async (url, options) => {
    calls++
    assert.equal(url, '/api/customers/2/photo')
    assert.equal(options?.method, 'PUT')
    assert.equal(options?.credentials, 'include')
    assert.deepEqual(Object.keys(JSON.parse(String(options?.body))).sort(), [
      'base64',
      'mime',
    ])
    return new Response(
      JSON.stringify(
        calls === 1
          ? { success: false, message: 'Falha no envio' }
          : { success: true, data: { photoVersion: 'v2' } },
      ),
      { status: calls === 1 ? 500 : 200 },
    )
  }
  function Fixture() {
    const [open, setOpen] = useState(true)
    return open
      ? h(CustomerPhotoModal, {
          id: 2,
          name: 'Carla Silva',
          photoVersion: 'v1',
          onClose: () => setOpen(false),
          onSaved: (version) => {
            versions.push(version)
            setOpen(false)
          },
        })
      : null
  }
  mount(h(Fixture))
  await choose(
    new dom.window.File(['image bytes'], 'photo.png', { type: 'image/png' }),
  )
  assert.equal(calls, 0)
  assert.match(document.querySelector('img')!.src, /^data:image\/png;base64,/)
  await save()
  assert.match(document.querySelector('[role="alert"]')!.textContent!, /Falha/)
  assert.equal(document.querySelector('dialog')!.open, true)
  assert.deepEqual(versions, [])
  assert.match(document.querySelector('img')!.src, /^data:image\/png;base64,/)
  await save()
  assert.deepEqual(versions, ['v2'])
  assert.equal(document.querySelector('dialog'), null)
})

test('removing a photo is staged until explicit save and sends DELETE without profile changes', async () => {
  let calls = 0
  let version: string | null = 'v1'
  globalThis.fetch = async (url, options) => {
    calls++
    assert.equal(url, '/api/customers/2/photo')
    assert.equal(options?.method, 'DELETE')
    assert.equal(options?.body, undefined)
    return new Response(
      JSON.stringify({ success: true, data: { photoVersion: null } }),
    )
  }
  mount(
    h(CustomerPhotoModal, {
      id: 2,
      name: 'Carla Silva',
      photoVersion: 'v1',
      onClose: () => {},
      onSaved: (value) => {
        version = value
      },
    }),
  )
  act(() =>
    [...document.querySelectorAll('button')]
      .find((button) => button.textContent === 'Remover foto')!
      .click(),
  )
  assert.equal(calls, 0)
  assert.equal(document.querySelector('img'), null)
  await save()
  assert.equal(calls, 1)
  assert.equal(version, null)
})
