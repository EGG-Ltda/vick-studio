const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
module.exports = async ({ t, request, requireStatus, db, cpf, employeeId }) => {
  const profile = {
    name: 'Cliente Sem Senha',
    birthDate: '2004-02-29',
    cpf: cpf(129876543),
    email: 'sem.senha@example.test',
    phone: '(11) 98888-7777',
  }
  let identified, account, bookingBody
  const identify = async (data = profile) =>
    requireStatus(
      await request('POST', '/customer/login', '', {
        cpf: data.cpf,
        email: data.email,
      }),
      200,
    )
  await t.test(
    'passwordless: five mandatory fields including birth date, normalization, no credentials or personal data returned',
    async () => {
      for (const changes of [
        { name: 'Só' },
        { birthDate: undefined },
        { birthDate: '2003-02-29' },
        { cpf: '11111111111' },
        { phone: '' },
        { email: 'inválido' },
      ])
        requireStatus(
          await request('POST', '/customer/register', '', {
            ...profile,
            ...changes,
          }),
          400,
        )
      identified = requireStatus(
        await request('POST', '/customer/register', '', {
          ...profile,
          email: '  SEM.SENHA@example.test  ',
        }),
        200,
      )
      assert.deepEqual(identified.body.data, {
        identified: true,
        scope: 'booking',
      })
      assert.match(identified.cookie, /customerSession=/)
      account = (
        await db.query(
          'SELECT a.*,p.name,p.cpf_cnpj,p.born_at::text AS born_at FROM customer_accounts a JOIN customers c ON c.id=a.customer_id JOIN persons p ON p.id=c.person_id WHERE a.email=$1',
          [profile.email],
        )
      ).rows[0]
      assert.equal(account.password_hash, null)
      assert.equal(account.phone, '11988887777')
      assert.equal(account.born_at, profile.birthDate)
      assert.deepEqual(
        requireStatus(
          await request('GET', '/customer/session', identified.cookie),
          200,
        ).body.data,
        { identified: true, scope: 'booking' },
      )
    },
  )
  await t.test(
    'passwordless: duplicate CPF cannot overwrite data or create a second customer',
    async () => {
      requireStatus(
        await request('POST', '/customer/register', '', {
          ...profile,
          name: 'Não sobrescrever',
          birthDate: '2000-01-01',
          email: 'outro@example.test',
        }),
        409,
      )
      const same = (
        await db.query(
          'SELECT p.name,p.born_at::text AS birth_date,a.email,a.phone FROM persons p JOIN customers c ON c.person_id=p.id JOIN customer_accounts a ON a.customer_id=c.id WHERE p.cpf_cnpj=$1',
          [profile.cpf],
        )
      ).rows
      assert.deepEqual(same, [
        {
          name: profile.name,
          birth_date: profile.birthDate,
          email: profile.email,
          phone: '11988887777',
        },
      ])
      const next = {
        ...profile,
        cpf: cpf(129876544),
        email: 'concorrente@example.test',
      }
      const concurrent = await Promise.all([
        request('POST', '/customer/register', '', next),
        request('POST', '/customer/register', '', next),
      ])
      assert.deepEqual(concurrent.map((r) => r.status).sort(), [200, 409])
    },
  )
  await t.test(
    'passwordless: existing credentials are preserved; mismatches have the same generic response',
    async () => {
      const oldHash =
        '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYFzQWqgkYq8LN2P6s3JfO1YhW6Y7t5W'
      await db.query(
        'UPDATE customer_accounts SET password_hash=$2 WHERE id=$1',
        [account.id, oldHash],
      )
      identified = await identify({
        ...profile,
        cpf:
          profile.cpf.slice(0, 3) +
          '.' +
          profile.cpf.slice(3, 6) +
          '.' +
          profile.cpf.slice(6, 9) +
          '-' +
          profile.cpf.slice(9),
        email: ' SEM.SENHA@EXAMPLE.TEST ',
      })
      const wrong = requireStatus(
        await request('POST', '/customer/login', '', {
          cpf: profile.cpf,
          email: 'nao.existe@example.test',
        }),
        401,
      )
      const unknown = requireStatus(
        await request('POST', '/customer/login', '', {
          cpf: cpf(129876545),
          email: profile.email,
        }),
        401,
      )
      assert.deepEqual(wrong.body, unknown.body)
      requireStatus(
        await request('POST', '/customer/login', '', {
          email: profile.email,
          password: 'qualquer',
        }),
        401,
      )
      assert.equal(
        (
          await db.query(
            'SELECT password_hash FROM customer_accounts WHERE id=$1',
            [account.id],
          )
        ).rows[0].password_hash,
        oldHash,
      )
    },
  )
  await t.test(
    'passwordless: offline customer is reused only when CPF and email match',
    async () => {
      const offlineCpf = cpf(129876546),
        email = 'offline.sem.senha@example.test'
      const person = (
        await db.query(
          "INSERT INTO persons(name,cpf_cnpj,is_pj,created_at) VALUES('Cliente Offline',$1,false,now()) RETURNING id",
          [offlineCpf],
        )
      ).rows[0].id
      const customer = (
        await db.query(
          "INSERT INTO customers(person_id,contact_email,contact_phone,created_at) VALUES($1,$2,'11955554444',now()) RETURNING id",
          [person, email],
        )
      ).rows[0].id
      const response = await identify({ cpf: offlineCpf, email })
      assert.equal(
        (await db.query('SELECT born_at FROM persons WHERE id=$1', [person]))
          .rows[0].born_at,
        null,
      )
      assert.deepEqual(response.body.data, {
        identified: true,
        scope: 'booking',
      })
      assert.equal(
        (
          await db.query(
            'SELECT count(*)::int AS n FROM customers WHERE person_id=$1',
            [person],
          )
        ).rows[0].n,
        1,
      )
      assert.equal(
        (
          await db.query(
            'SELECT customer_id FROM customer_accounts WHERE email=$1',
            [email],
          )
        ).rows[0].customer_id,
        customer,
      )
    },
  )
  await t.test(
    'passwordless: identification grants no history, financial, staff or existing-package access',
    async () => {
      for (const path of ['/customer/bookings', '/customer/packages'])
        requireStatus(await request('GET', path, identified.cookie), 403)
      for (const path of [
        '/customers/' + account.customer_id,
        '/customers/' + account.customer_id + '/history',
        '/orders/1',
        '/booking/orders/1',
      ])
        requireStatus(await request('GET', path, identified.cookie), 401)
      requireStatus(
        await request('POST', '/customer/package-plan', identified.cookie, {
          purchaseId: 1,
        }),
        403,
      )
      requireStatus(
        await request('POST', '/customer/package-slots', identified.cookie, {
          purchaseId: 1,
          key: 'use:1',
          employeeId,
          date: '2030-01-01',
        }),
        403,
      )
    },
  )
  await t.test(
    'passwordless: new reservations work, retry once, and cannot replay through another identification',
    async () => {
      await db.query('UPDATE employees SET is_active=true WHERE id=$1', [
        employeeId,
      ])
      await db.query(
        'UPDATE app_users SET is_active=true,removed_at=null WHERE id=(SELECT user_id FROM employees WHERE id=$1)',
        [employeeId],
      )
      await db.query('UPDATE booking_settings SET enabled=true')
      const treatment = (
        await db.query(
          "INSERT INTO salon_treatments(name,description,price,duration_minutes,is_active,created_at) VALUES('Novo sem senha','Teste',60,30,true,now()) RETURNING id",
        )
      ).rows[0].id
      await db.query(
        'INSERT INTO employee_salon_treatments(employee_id,treatment_id,created_at) VALUES($1,$2,now())',
        [employeeId, treatment],
      )
      let slot
      for (let offset = 35; offset < 43 && !slot; offset++) {
        const date = new Date(Date.now() + offset * 86400000)
          .toISOString()
          .slice(0, 10)
        const result = requireStatus(
          await request(
            'GET',
            `/customer/slots?employeeId=${employeeId}&treatmentIds=${treatment}&date=${date}`,
            identified.cookie,
          ),
          200,
        )
        slot = result.body.data[0]
      }
      assert.ok(slot, 'A professional working day must offer a new reservation')
      bookingBody = {
        employeeId,
        treatmentIds: [treatment],
        startsAt: slot.startsAt,
        requestKey: randomUUID(),
        expectedTotal: slot.total,
        expectedDeposit: slot.deposit,
        expectedDeadline: slot.deadline,
        expectedInstructions: slot.instructions,
      }
      const first = requireStatus(
        await request(
          'POST',
          '/customer/bookings',
          identified.cookie,
          bookingBody,
        ),
        200,
      )
      assert.equal('customerName' in first.body.data, false)
      assert.equal('customerId' in first.body.data, false)
      assert.equal(
        requireStatus(
          await request(
            'POST',
            '/customer/bookings',
            identified.cookie,
            bookingBody,
          ),
          200,
        ).body.data.id,
        first.body.data.id,
      )
      const other = await identify()
      requireStatus(
        await request('POST', '/customer/bookings', other.cookie, bookingBody),
        403,
      )
      requireStatus(
        await request('GET', '/customer/bookings', other.cookie),
        403,
      )
      await request('POST', '/customer/logout', other.cookie)
      requireStatus(
        await request('GET', '/customer/session', other.cookie),
        401,
      )
    },
  )
  await t.test(
    'passwordless: login is rate-limited and session expiration is enforced',
    async () => {
      const failures = []
      for (let i = 0; i < 11; i++)
        failures.push(
          await request('POST', '/customer/login', '', {
            cpf: profile.cpf,
            email: 'errado@example.test',
          }),
        )
      assert.ok(failures.some((r) => r.status === 429))
      await db.query(
        "UPDATE customer_sessions SET expires_at=now()-interval '1 second' WHERE account_id=$1",
        [account.id],
      )
      requireStatus(
        await request('GET', '/customer/session', identified.cookie),
        401,
      )
    },
  )
}
