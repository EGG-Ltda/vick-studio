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
const { SalonInput } = await import('../src/components/selection/SalonInput')
const { maskDateEdit } = await import('../src/components/selection/dateMask')
const roots: ReturnType<typeof createRoot>[] = []
function mount(node: React.ReactNode) {
  const container = document.createElement('div')
  document.body.append(container)
  const root = createRoot(container)
  roots.push(root)
  act(() => root.render(node))
  return root
}
function edit(
  field: HTMLInputElement,
  value: string,
  position = value.length,
  inputType = 'insertText',
) {
  act(() => {
    field.focus()
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(field, value)
    field.setSelectionRange(position, position)
    field.dispatchEvent(
      new dom.window.InputEvent('input', { bubbles: true, inputType }),
    )
  })
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount())
  document.body.innerHTML = ''
})

test('progressive typing inserts slashes and commits only a full four-digit year to the API control', () => {
  const received: string[] = []
  function Fixture() {
    const [value, setValue] = useState('')
    return h(
      'form',
      {},
      h(
        'label',
        {},
        'Nascimento',
        h(SalonInput, {
          type: 'date',
          name: 'birthDate',
          value,
          required: true,
          onChange: (event) => {
            received.push(event.target.value)
            setValue(event.target.value)
          },
        }),
      ),
    )
  }
  mount(h(Fixture))
  const field = document.querySelector(
    'input[type="text"]',
  )! as HTMLInputElement
  for (const digit of '02102004') {
    const raw =
      field.value.slice(0, field.selectionStart ?? 0) +
      digit +
      field.value.slice(field.selectionEnd ?? 0)
    edit(field, raw)
    if (raw === '02') {
      assert.equal(field.value, '02/')
      assert.equal(field.selectionStart, 3)
    }
    if (raw === '02/10') {
      assert.equal(field.value, '02/10/')
      assert.equal(field.selectionStart, 6)
    }
  }
  assert.equal(field.value, '02/10/2004')
  assert.deepEqual(received, ['2004-10-02'])
  assert.equal(
    new dom.window.FormData(document.querySelector('form')!).get('birthDate'),
    '2004-10-02',
  )
  assert.equal(field.inputMode, 'numeric')
})

test('paste, middle replacement, deletion across slashes and cursor position stay usable', () => {
  mount(h(SalonInput, { type: 'date', name: 'date' }))
  const field = document.querySelector(
    'input[type="text"]',
  )! as HTMLInputElement
  edit(field, '02102004', 8, 'insertFromPaste')
  assert.equal(field.value, '02/10/2004')
  assert.equal(field.selectionStart, 10)
  edit(field, '02/09/2004', 5, 'insertReplacementText')
  assert.equal(field.value, '02/09/2004')
  assert.equal(field.selectionStart, 6)
  edit(field, '03/09/2004', 1)
  assert.equal(field.selectionStart, 1)
  edit(field, '')
  assert.equal(field.value, '')
  assert.equal(field.selectionStart, 0)
  edit(field, '02')
  edit(field, '02', 2, 'deleteContentBackward')
  assert.equal(field.value, '0')
  assert.equal(field.selectionStart, 1)
  assert.deepEqual(
    maskDateEdit('0210/2004', 2, '02/10/2004', 'deleteContentForward'),
    { text: '02/02/004', caret: 2 },
  )
})

test('invalid dates, short years, bounds and required values prevent submission', () => {
  const received: string[] = []
  mount(
    h(
      'form',
      {},
      h(SalonInput, {
        type: 'date',
        name: 'birthDate',
        required: true,
        min: '1900-01-01',
        max: '2026-12-14',
        onChange: (event) => received.push(event.target.value),
      }),
    ),
  )
  const field = document.querySelector(
    'input[type="text"]',
  )! as HTMLInputElement
  const form = document.querySelector('form')!
  for (const invalid of [
    '021004',
    '31042004',
    '29022003',
    '01012027',
    '01011899',
  ]) {
    edit(field, invalid, invalid.length, 'insertFromPaste')
    act(() => assert.equal(form.checkValidity(), false, invalid))
    assert.equal(field.getAttribute('aria-invalid'), 'true')
  }
  // Complete dates outside bounds are emitted for existing handlers but remain invalid.
  assert.ok(!received.includes('2004-10-02'))
  edit(field, '29022004', 8, 'insertFromPaste')
  assert.equal(form.checkValidity(), true)
  assert.equal(received.at(-1), '2004-02-29')
  edit(field, '')
  act(() => assert.equal(form.checkValidity(), false))
  assert.match(
    document.querySelector('[role="alert"]')!.textContent!,
    /Preencha/,
  )
})

test('calendar and external values remain synchronized, datetime keeps its time, month and time remain unchanged', () => {
  const root = mount(
    h(SalonInput, { type: 'date', defaultValue: '2004-10-02' }),
  )
  let field = document.querySelector('input[type="text"]')! as HTMLInputElement
  edit(field, '03102004', 8, 'insertFromPaste')
  act(() =>
    (
      document.querySelector('.salon-temporal-open')! as HTMLButtonElement
    ).click(),
  )
  const selected = document.querySelector('[aria-selected="true"] button')!
  assert.equal(selected.textContent, '3')
  act(() => (selected as HTMLButtonElement).click())
  assert.equal(field.value, '03/10/2004')
  act(() =>
    root.render(
      h(SalonInput, {
        key: 'external',
        type: 'date',
        value: '2005-12-31',
        readOnly: true,
      }),
    ),
  )
  field = document.querySelector('input[type="text"]')! as HTMLInputElement
  assert.equal(field.value, '31/12/2005')
  assert.equal(field.readOnly, true)
  act(() =>
    root.render(
      h(SalonInput, { key: 'datetime', type: 'datetime-local', name: 'at' }),
    ),
  )
  field = document.querySelector('input[type="text"]')! as HTMLInputElement
  edit(field, '021020041430', 12, 'insertFromPaste')
  assert.equal(field.value, '02/10/2004 14:30')
  assert.equal(
    document.querySelector<HTMLInputElement>('input[type="datetime-local"]')!
      .value,
    '2004-10-02T14:30',
  )
  act(() =>
    root.render(
      h(SalonInput, {
        key: 'time',
        type: 'time',
        value: '14:30',
        readOnly: true,
      }),
    ),
  )
  field = document.querySelector('input[type="text"]')! as HTMLInputElement
  assert.equal(field.value, '14:30')
  act(() =>
    root.render(
      h(SalonInput, {
        key: 'month',
        type: 'month',
        value: '2004-10',
        readOnly: true,
      }),
    ),
  )
  field = document.querySelector('input[type="text"]')! as HTMLInputElement
  assert.equal(field.value, '10/2004')
})
