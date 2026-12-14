const assert = require('node:assert/strict')
module.exports = async ({
  t,
  request,
  requireStatus,
  db,
  base,
  master,
  manager,
  professional,
  alice,
}) => {
  const customerId = alice.body.data.customerId
  const route = '/customers/' + customerId + '/photo'
  const image = {
    mime: 'image/png',
    base64:
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMZkAAAAASUVORK5CYII=',
  }
  const profile = async () =>
    (
      await db.query(
        'SELECT p.name,p.cpf_cnpj,p.born_at::text,c.contact_email,c.contact_phone FROM customers c JOIN persons p ON p.id=c.person_id WHERE c.id=$1',
        [customerId],
      )
    ).rows[0]
  const before = await profile()
  const publicCount = (
    await db.query('SELECT count(*)::int AS n FROM promotion_art')
  ).rows[0].n
  const person = (
    await db.query(
      "INSERT INTO persons(name,cpf_cnpj,is_pj,created_at) VALUES('Cliente de foto privada','photo-private',false,now()) RETURNING id",
    )
  ).rows[0].id
  const foreignId = (
    await db.query(
      'INSERT INTO customers(person_id,created_at) VALUES($1,now()) RETURNING id',
      [person],
    )
  ).rows[0].id
  const raw = (cookie, id = customerId) =>
    fetch(base + '/api/customers/' + id + '/photo', {
      headers: { Cookie: cookie },
    })
  let version
  await t.test(
    'customer photos: optional avatar, protected bytes, no public storage and private no-store responses',
    async () => {
      requireStatus(await request('GET', route, master.cookie), 404)
      requireStatus(await request('GET', route), 401)
      requireStatus(await request('PUT', route, alice.cookie, image), 401)
      requireStatus(await request('DELETE', route, alice.cookie), 401)
      version = requireStatus(
        await request('PUT', route, master.cookie, image),
        200,
      ).body.data.photoVersion
      assert.ok(version)
      const response = await raw(master.cookie)
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/png')
      assert.equal(response.headers.get('cache-control'), 'private, no-store')
      assert.match(response.headers.get('vary'), /Cookie/)
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
      assert.deepEqual(
        Buffer.from(await response.arrayBuffer()),
        Buffer.from(image.base64, 'base64'),
      )
      assert.equal(
        requireStatus(
          await request('GET', '/customers/' + customerId, master.cookie),
          200,
        ).body.data.photoVersion,
        version,
      )
      assert.equal(
        (await db.query('SELECT count(*)::int AS n FROM promotion_art')).rows[0]
          .n,
        publicCount,
      )
      requireStatus(
        await request('GET', '/public/customer-photos/' + customerId),
        404,
      )
    },
  )
  await t.test(
    'customer photos: invalid uploads preserve prior image; ADMIN replaces without changing profile or history',
    async () => {
      for (const invalid of [
        { ...image, mime: 'image/svg+xml' },
        { ...image, mime: 'image/jpeg' },
        { ...image, base64: Buffer.from('not an image').toString('base64') },
        { ...image, base64: Buffer.alloc(3145729).toString('base64') },
      ])
        requireStatus(await request('PUT', route, master.cookie, invalid), 400)
      assert.equal(
        (
          await db.query(
            'SELECT updated_at::text AS version FROM customer_photos WHERE customer_id=$1',
            [customerId],
          )
        ).rows[0].version,
        version,
      )
      const counts = async () =>
        (
          await db.query(
            'SELECT (SELECT count(*) FROM salon_schedules WHERE customer_id=$1)::int AS schedules,(SELECT count(*) FROM salon_transactions)::int AS payments',
            [customerId],
          )
        ).rows[0]
      const beforeCounts = await counts()
      const updated = requireStatus(
        await request('PUT', route, manager.cookie, image),
        200,
      ).body.data
      assert.notEqual(updated.photoVersion, version)
      assert.deepEqual(await profile(), before)
      assert.deepEqual(await counts(), beforeCounts)
      const audit = (
        await db.query(
          'SELECT changed_by,current_data FROM customer_profile_changes WHERE customer_id=$1 ORDER BY id DESC LIMIT 1',
          [customerId],
        )
      ).rows[0]
      assert.equal(audit.changed_by, 2)
      assert.deepEqual(Object.keys(audit.current_data), ['photoVersion'])
      assert.ok(!JSON.stringify(audit).includes(image.base64))
    },
  )
  await t.test(
    'customer photos: custom own-scope permissions guard reads, writes, deletion and live revocation',
    async () => {
      const originalClass = (
        await db.query('SELECT access_class_id FROM app_users WHERE id=3')
      ).rows[0].access_class_id
      const catalog = requireStatus(
        await request('GET', '/access/classes', master.cookie),
        200,
      ).body.data.catalog
      const makeClass = async (name, keys) =>
        requireStatus(
          await request('POST', '/access/classes', master.cookie, {
            name,
            description: 'Teste de foto privada',
            level: 'operational',
            dataScope: 'own',
            active: true,
            adminManageable: false,
            permissions: catalog.map((item) => ({
              key: item.key,
              allowed: keys.includes(item.key),
              delegatable: false,
            })),
          }),
          200,
        ).body.data
      const assign = async (classId) =>
        requireStatus(
          await request('PUT', '/access/users/3/class', master.cookie, {
            classId,
          }),
          200,
        )
      try {
        const own = await makeClass('Foto própria autorizada', [
          'clients.view',
        ])
        await assign(own.id)
        assert.equal((await raw(professional.cookie)).status, 200)
        requireStatus(
          await request('PUT', route, professional.cookie, image),
          403,
        )
        const foreign = '/customers/' + foreignId + '/photo'
        requireStatus(await request('PUT', foreign, master.cookie, image), 200)
        for (const method of ['GET', 'PUT', 'DELETE'])
          requireStatus(
            await request(
              method,
              foreign,
              professional.cookie,
              method === 'PUT' ? image : undefined,
            ),
            method === 'GET' ? 404 : 403,
          )
        const readOnly = await makeClass('Foto própria consulta', [
          'clients.view',
        ])
        await assign(readOnly.id)
        assert.equal((await raw(professional.cookie)).status, 200)
        requireStatus(
          await request('PUT', route, professional.cookie, image),
          403,
        )
        requireStatus(await request('DELETE', route, professional.cookie), 403)
        const none = await makeClass('Sem acesso a fotos', [])
        await assign(none.id)
        requireStatus(await request('GET', route, professional.cookie), 403)
      } finally {
        await assign(originalClass)
      }
    },
  )
  await t.test(
    'customer photos: removal keeps identity and records intact and subsequent download returns 404',
    async () => {
      const result = requireStatus(
        await request('DELETE', route, master.cookie),
        200,
      ).body.data
      assert.equal(result.photoVersion, null)
      requireStatus(await request('GET', route, master.cookie), 404)
      assert.deepEqual(await profile(), before)
      assert.equal(
        requireStatus(
          await request('GET', '/customers/' + customerId, master.cookie),
          200,
        ).body.data.photoVersion,
        null,
      )
      assert.equal(
        (
          await db.query(
            'SELECT count(*)::int AS n FROM customer_photos WHERE customer_id=$1',
            [customerId],
          )
        ).rows[0].n,
        0,
      )
    },
  )
}
