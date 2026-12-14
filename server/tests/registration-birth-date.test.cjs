const { test } = require('node:test')
const assert = require('node:assert/strict')
const {
  RegistrationSchema,
  LoginSchema,
} = require('../dist/modules/booking/schemas')
const registration = {
  name: 'Cliente Teste',
  cpf: '52998224725',
  email: 'cliente@example.test',
  phone: '11999999999',
}

test('public registration requires a real birth date, including four-digit years and leap years', () => {
  for (const birthDate of [
    undefined,
    null,
    '',
    '02/10/2004',
    '2004-2-9',
    '04-10-02',
    '2003-02-29',
    '2004-04-31',
    '0000-01-01',
    '2999-01-01',
    '2004-10-02T00:00:00Z',
  ])
    assert.equal(
      RegistrationSchema.safeParse({ ...registration, birthDate }).success,
      false,
      String(birthDate),
    )
  assert.equal(
    RegistrationSchema.parse({ ...registration, birthDate: '2004-02-29' })
      .birthDate,
    '2004-02-29',
  )
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
  assert.equal(
    RegistrationSchema.safeParse({ ...registration, birthDate: today }).success,
    true,
  )
})

test('existing-customer identification still requires only CPF and email', () => {
  assert.deepEqual(
    LoginSchema.parse({ cpf: registration.cpf, email: registration.email }),
    { cpf: registration.cpf, email: registration.email },
  )
})
