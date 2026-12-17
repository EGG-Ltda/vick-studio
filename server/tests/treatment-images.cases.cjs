const assert = require('node:assert/strict')
module.exports = async ({
  t,
  request,
  requireStatus,
  db,
  master,
  professional,
  base,
}) => {
  const image = {
    mime: 'image/png',
    base64:
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMZkAAAAASUVORK5CYII=',
  }
  const data = {
    name: 'Serviço com foto opcional',
    description: 'Resultado do Studio',
    price: 100,
    durationMinutes: 60,
  }
  let service, imageId
  await t.test(
    'service images: optional creation, upload permission and content validation',
    async () => {
      service = requireStatus(
        await request('POST', '/treatments', master.cookie, data),
        200,
      ).body.data
      assert.equal(service.imageId, null)
      requireStatus(await request('POST', '/treatment-images', '', image), 401)
      requireStatus(
        await request('POST', '/treatment-images', professional.cookie, image),
        403,
      )
      for (const invalid of [
        { ...image, mime: 'image/svg+xml' },
        {
          ...image,
          base64: Buffer.from('not an image at all').toString('base64'),
        },
        { ...image, mime: 'image/jpeg' },
        { ...image, base64: Buffer.alloc(3145729).toString('base64') },
      ])
        requireStatus(
          await request('POST', '/treatment-images', master.cookie, invalid),
          400,
        )
      imageId = requireStatus(
        await request('POST', '/treatment-images', master.cookie, image),
        200,
      ).body.data.id
      assert.equal(
        (
          await db.query(
            'SELECT mime,length(data) AS size FROM promotion_art WHERE id=$1',
            [imageId],
          )
        ).rows[0].size,
        Buffer.from(image.base64, 'base64').length,
      )
      const response = await fetch(
        base + '/api/public/treatment-images/' + imageId,
      )
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('content-type'), 'image/png')
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
      assert.deepEqual(
        Buffer.from(await response.arrayBuffer()),
        Buffer.from(image.base64, 'base64'),
      )
      requireStatus(
        await request('GET', '/public/treatment-images/2147483647'),
        404,
      )
    },
  )
  await t.test(
    'service images: add, replace, public catalog, omission compatibility and remove',
    async () => {
      const update = {
        ...data,
        isActive: true,
        imageId,
        imageAlt: 'Unhas em gel feitas no Studio',
      }
      const saved = requireStatus(
        await request(
          'PUT',
          '/treatments/' + service.id,
          master.cookie,
          update,
        ),
        200,
      ).body.data
      assert.equal(saved.imageId, imageId)
      assert.equal(saved.imageAlt, update.imageAlt)
      let page = 0,
        found
      while (!found && page < 20) {
        const batch = requireStatus(
          await request('GET', '/public/treatments?page=' + page++),
          200,
        ).body.data
        found = batch.find((row) => row.id === service.id)
        if (!batch.length) break
      }
      assert.equal(found.imageId, imageId)
      assert.equal(found.imageAlt, update.imageAlt)
      const preserved = requireStatus(
        await request('PUT', '/treatments/' + service.id, master.cookie, {
          ...data,
          isActive: true,
        }),
        200,
      ).body.data
      assert.equal(preserved.imageId, imageId)
      const replacement = requireStatus(
        await request('POST', '/treatment-images', master.cookie, image),
        200,
      ).body.data.id
      assert.notEqual(replacement, imageId)
      requireStatus(
        await request('PUT', '/treatments/' + service.id, professional.cookie, {
          ...update,
          imageId: replacement,
        }),
        403,
      )
      const replaced = requireStatus(
        await request('PUT', '/treatments/' + service.id, master.cookie, {
          ...update,
          imageId: replacement,
        }),
        200,
      ).body.data
      assert.equal(replaced.imageId, replacement)
      assert.equal(replaced.price, 100)
      assert.equal(replaced.durationMinutes, 60)
      requireStatus(
        await request('PUT', '/treatments/' + service.id, master.cookie, {
          ...update,
          imageId: 2147483647,
        }),
        400,
      )
      requireStatus(
        await request('PUT', '/treatments/' + service.id, master.cookie, {
          ...update,
          imageAlt: 'x'.repeat(256),
        }),
        400,
      )
      const removed = requireStatus(
        await request('PUT', '/treatments/' + service.id, master.cookie, {
          ...update,
          imageId: null,
        }),
        200,
      ).body.data
      assert.equal(removed.imageId, null)
      assert.equal(removed.imageAlt, '')
      assert.equal(removed.price, service.price)
      assert.equal(removed.durationMinutes, service.durationMinutes)
      assert.deepEqual(removed.dependencies, service.dependencies)
    },
  )
}
