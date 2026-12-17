import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { registerHooks } from 'node:module'
import { JSDOM } from 'jsdom'

registerHooks({
  load(url, context, next) {
    return /\.(css|webp)$/.test(url)
      ? {
          format: 'module',
          source: url.endsWith('.css') ? '' : 'export default "logo.webp"',
          shortCircuit: true,
        }
      : next(url, context)
  },
})
const dom = new JSDOM('<!doctype html><html><body></body></html>', {
  url: 'http://localhost/agendar',
  pretendToBeVisual: true,
})
for (const key of [
  'window',
  'document',
  'HTMLElement',
  'HTMLInputElement',
  'HTMLSelectElement',
  'Node',
  'Event',
  'MouseEvent',
  'MutationObserver',
  'sessionStorage',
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
const { act, createElement: h } = await import('react')
const { createRoot } = await import('react-dom/client')
const { MemoryRouter } = await import('react-router-dom')
const { default: BookingPage } = await import(
  '../src/pages/booking/BookingPage'
)
const originalFetch = globalThis.fetch
let root: ReturnType<typeof createRoot> | undefined
afterEach(() => {
  if (root) act(() => root!.unmount())
  root = undefined
  document.body.innerHTML = ''
  sessionStorage.clear()
  globalThis.fetch = originalFetch
})
function label(name: string) {
  const node = [...document.querySelectorAll('label')].find(
    (e) => e.textContent?.trim() === name,
  )
  assert.ok(node, `Missing label ${name}`)
  return node.querySelector('input')!
}
function button(name: string) {
  const node = [...document.querySelectorAll('button')].find(
    (e) => e.textContent?.trim() === name,
  )
  assert.ok(node, `Missing button ${name}`)
  return node
}
function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function mount(fail = false) {
  const requests: { url: string; body: Record<string, string> | null }[] = []
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    requests.push({
      url,
      body: init?.body ? JSON.parse(String(init.body)) : null,
    })
    let status = 200,
      data: unknown = { identified: true, scope: 'booking' },
      message = ''
    if (url.endsWith('/customer/session')) status = 401
    else if (url.endsWith('/booking/catalog'))
      data = { settings: { enabled: true }, employees: [], treatments: [] }
    else if (url.endsWith('/public/promotions')) data = { items: [] }
    else if (fail) {
      status = 401
      message = 'Confira o CPF e o e-mail informados.'
    }
    return new Response(
      JSON.stringify({ success: status === 200, data, message }),
      { status, headers: { 'Content-Type': 'application/json' } },
    )
  }
  const container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
  await act(async () => {
    root!.render(
      h(MemoryRouter, { initialEntries: ['/agendar'] }, h(BookingPage)),
    )
  })
  return requests
}
test('public first booking has five mandatory fields including a masked birth date and submits no password or history requests', async () => {
  const requests = await mount()
  act(() => button('Primeiro agendamento').click())
  assert.equal(
    document.querySelectorAll('input[required]:not(.salon-selection-native)')
      .length,
    5,
  )
  assert.equal(document.querySelector('input[type=password]'), null)
  for (const [name, value] of Object.entries({
    'Nome completo': 'Cliente Teste',
    'Data de nascimento': '02102004',
    CPF: '52998224725',
    Telefone: '11999999999',
    'E-mail': 'cliente@example.test',
  }))
    type(label(name), value)
  await act(async () => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  assert.deepEqual(
    requests.find((r) => r.url.endsWith('/customer/register'))?.body,
    {
      name: 'Cliente Teste',
      birthDate: '2004-10-02',
      cpf: '52998224725',
      phone: '11999999999',
      email: 'cliente@example.test',
    },
  )
  assert.ok(document.body.textContent?.includes('Escolha seu atendimento'))
  assert.equal(
    requests.some((r) => /\/customer\/(bookings|packages)$/.test(r.url)),
    false,
  )
})
test('birth date uses the shared mask and rejects missing, short, impossible and future dates', async () => {
  const requests = await mount()
  act(() => button('Primeiro agendamento').click())
  const field = label('Data de nascimento')
  assert.equal(field.required, true)
  assert.equal(field.autocomplete, 'bday')
  assert.equal(field.inputMode, 'numeric')
  for (const invalid of ['', '021004', '29022003', '01012999']) {
    type(field, invalid)
    act(() => assert.equal(field.checkValidity(), false))
  }
  type(field, '02102004')
  assert.equal(field.value, '02/10/2004')
  assert.equal(field.checkValidity(), true)
  assert.equal(
    requests.some((request) => request.url.endsWith('/customer/register')),
    false,
  )
})

test('existing customer enters only CPF and email and can retry after a generic identification error', async () => {
  const requests = await mount(true)
  act(() => button('Já possuo cadastro').click())
  assert.equal(document.querySelectorAll('input[required]').length, 2)
  assert.equal(document.querySelector('input[type=password]'), null)
  type(label('CPF'), '52998224725')
  type(label('E-mail'), 'cliente@example.test')
  await act(async () => {
    document
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  assert.deepEqual(
    requests.find((r) => r.url.endsWith('/customer/login'))?.body,
    { cpf: '52998224725', email: 'cliente@example.test' },
  )
  assert.equal(
    document.querySelector('[role=alert]')?.textContent?.trim(),
    'Confira o CPF e o e-mail informados.',
  )
  assert.equal(label('CPF').value, '52998224725')
  assert.equal(button('Continuar para o agendamento').disabled, false)
})
