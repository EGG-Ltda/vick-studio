const assert = require('node:assert/strict')
module.exports = async ({
  t,
  request,
  requireStatus,
  db,
  master,
  manager,
  professional,
  cpf,
}) => {
  const get = async (path, cookie = master.cookie) =>
    requireStatus(await request('GET', path, cookie), 200).body.data
  const send = async (
    method,
    path,
    body,
    cookie = master.cookie,
    status = 200,
  ) =>
    requireStatus(await request(method, path, cookie, body), status).body.data
  const ids = []
  for (let i = 0; i < 5; i++)
    ids.push(
      (
        await db.query(
          'INSERT INTO app_users(login,email,hash_password,is_active,created_at) SELECT $1,$2,hash_password,true,now() FROM app_users WHERE id=1 RETURNING id',
          ['identity.user.' + i, 'identity.' + i + '@example.test'],
        )
      ).rows[0].id,
    )
  const doc = cpf(193847560)
  const person = (
    await db.query(
      "INSERT INTO persons(name,cpf_cnpj,is_pj,created_at) VALUES('Gabriel Vieira',$1,false,now()) RETURNING id",
      [doc],
    )
  ).rows[0].id
  const customer = (
    await db.query(
      'INSERT INTO customers(person_id,created_at) VALUES($1,now()) RETURNING id',
      [person],
    )
  ).rows[0].id
  const treatment = (
    await db.query(
      'SELECT id FROM salon_treatments WHERE is_active ORDER BY id LIMIT 1',
    )
  ).rows[0].id
  const form = {
    name: 'Regina Imolene',
    cpf: doc,
    userId: ids[0],
    active: true,
    treatmentIds: [treatment],
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    opensAt: '09:00',
    closesAt: '18:00',
  }
  let employee, legacy, schedule, item
  await t.test(
    'employee identity: creation persists the supplied name independently of creator, login and an existing person',
    async () => {
      employee = await send('POST', '/booking/employees', form)
      const registered = (await get('/booking/employees')).employees.find(
        (e) => e.id === employee.id,
      )
      assert.equal(registered.name, 'Regina Imolene')
      assert.equal(registered.userId, ids[0])
      assert.equal(
        (await get('/booking/catalog', '')).employees.find(
          (e) => e.id === employee.id,
        ).name,
        'Regina Imolene',
      )
      assert.equal(
        (await db.query('SELECT name FROM persons WHERE id=$1', [person]))
          .rows[0].name,
        'Gabriel Vieira',
        'Shared customer/person identity must not be renamed',
      )
      const audit = (
        await db.query(
          "SELECT actor_id,target_user_id,current_data FROM access_audit WHERE action='create_employee' AND current_data->>'employeeId'=$1",
          [String(employee.id)],
        )
      ).rows[0]
      assert.equal(audit.actor_id, 1)
      assert.equal(audit.target_user_id, ids[0])
      assert.equal(audit.current_data.name, 'Regina Imolene')
    },
  )
  await t.test(
    'employee identity: repeated and concurrent normalized CPF registrations cannot share a person',
    async () => {
      const formatted =
        doc.slice(0, 3) +
        '.' +
        doc.slice(3, 6) +
        '.' +
        doc.slice(6, 9) +
        '-' +
        doc.slice(9)
      await send(
        'POST',
        '/booking/employees',
        { ...form, cpf: formatted, userId: ids[1], name: 'Outro Profissional' },
        master.cookie,
        409,
      )
      const data = {
        ...form,
        cpf: cpf(193847561),
        name: 'Profissional Concorrente',
      }
      const results = await Promise.all([
        request('POST', '/booking/employees', master.cookie, {
          ...data,
          userId: ids[1],
        }),
        request('POST', '/booking/employees', master.cookie, {
          ...data,
          userId: ids[2],
        }),
      ])
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 409])
    },
  )
  await t.test(
    'employee identity: ADMIN and MASTER edit only the selected employee, including legacy shared-person records',
    async () => {
      legacy = (
        await db.query(
          'INSERT INTO employees(person_id,user_id,is_active,created_at) VALUES($1,$2,true,now()) RETURNING id',
          [person, ids[3]],
        )
      ).rows[0].id
      await send(
        'PUT',
        '/booking/employees/' + employee.id,
        { ...form, name: 'Regina Imolene Atualizada' },
        manager.cookie,
      )
      let names = (await get('/booking/employees')).employees
      assert.equal(
        names.find((e) => e.id === employee.id).name,
        'Regina Imolene Atualizada',
      )
      assert.equal(names.find((e) => e.id === legacy).name, 'Gabriel Vieira')
      await send('PUT', '/booking/employees/' + legacy, {
        ...form,
        userId: ids[3],
        name: 'Profissional Independente',
      })
      names = (await get('/booking/employees')).employees
      assert.equal(
        names.find((e) => e.id === employee.id).name,
        'Regina Imolene Atualizada',
      )
      assert.equal(
        names.find((e) => e.id === legacy).name,
        'Profissional Independente',
      )
      assert.equal(
        (await db.query('SELECT name FROM persons WHERE id=$1', [person]))
          .rows[0].name,
        'Gabriel Vieira',
      )
      const audit = (
        await db.query(
          "SELECT actor_id,target_user_id,previous_data,current_data FROM access_audit WHERE action='update_employee_profile' AND current_data->>'employeeId'=$1 ORDER BY id LIMIT 1",
          [String(employee.id)],
        )
      ).rows[0]
      assert.equal(audit.actor_id, 2)
      assert.equal(audit.target_user_id, ids[0])
      assert.equal(audit.previous_data.name, 'Regina Imolene')
      assert.equal(audit.current_data.name, 'Regina Imolene Atualizada')
      await send(
        'PUT',
        '/booking/employees/' + employee.id,
        { ...form, name: 'Não autorizado' },
        professional.cookie,
        403,
      )
      await send(
        'PUT',
        '/booking/employees/' + employee.id,
        { ...form, userId: ids[4] },
        master.cookie,
        400,
      )
    },
  )
  await t.test(
    'employee identity: Agenda, order, public catalog, commissions and reports use the employee identity',
    async () => {
      schedule = (
        await db.query(
          "INSERT INTO salon_schedules(customer_id,schedule_started_at,schedule_ended_at,no_treatments,total_price,status,created_at) VALUES($1,'2020-06-11 09:00-03','2020-06-11 09:30-03',1,80,'completed',now()) RETURNING id",
          [customer],
        )
      ).rows[0].id
      item = (
        await db.query(
          'INSERT INTO salon_schedule_treatments(employee_id,schedule_id,treatment_id,price) VALUES($1,$2,$3,80) RETURNING id',
          [employee.id, schedule, treatment],
        )
      ).rows[0].id
      assert.equal(
        (
          await get(
            '/schedules?start=2020-06-11T00:00:00-03:00&end=2020-06-12T00:00:00-03:00',
          )
        ).find((s) => s.id === schedule).employeeName,
        'Regina Imolene Atualizada',
      )
      assert.equal(
        (await get('/booking/orders/' + schedule)).employeeName,
        'Regina Imolene Atualizada',
      )
      assert.equal(
        (
          await get('/customers/' + customer + '/history?view=all&page=0')
        ).items.find((s) => s.id === schedule).treatments[0].employeeName,
        'Regina Imolene Atualizada',
      )
      for (const path of [
        '/schedules/options',
        '/finance-reports/options',
        '/commissions/options',
      ])
        assert.equal(
          (await get(path)).employees.find((e) => e.id === employee.id).name,
          'Regina Imolene Atualizada',
        )
      assert.equal(
        (await get('/commissions/employees/' + employee.id)).employee.name,
        'Regina Imolene Atualizada',
      )
      const query = 'start=2020-06-11&end=2020-06-11&employeeId=' + employee.id
      assert.equal(
        (await get('/finance-reports/report?' + query)).records[0].employee,
        'Regina Imolene Atualizada',
      )
    },
  )
  await t.test(
    'employee identity: name edits preserve financial snapshots, prices, attribution and permissions',
    async () => {
      await db.query(
        "INSERT INTO finance_treatment_records(schedule_item_id,schedule_id,employee_id,customer_id,treatment_id,employee_name,customer_name,treatment_name,performed_on,quantity,unit_price_cents,created_by) VALUES($1,$2,$3,$4,$5,'Nome histórico preservado','Cliente histórico','Serviço histórico','2020-06-11',1,8000,1)",
        [item, schedule, employee.id, customer, treatment],
      )
      await send('PUT', '/booking/employees/' + employee.id, {
        ...form,
        name: 'Regina Nome Final',
      })
      const snapshot = (
        await db.query(
          'SELECT employee_name,final_cents,employee_id FROM finance_treatment_records WHERE schedule_item_id=$1',
          [item],
        )
      ).rows[0]
      assert.equal(snapshot.employee_name, 'Nome histórico preservado')
      assert.equal(Number(snapshot.final_cents), 8000)
      assert.equal(snapshot.employee_id, employee.id)
      assert.equal(
        (
          await get(
            '/finance-reports/report?start=2020-06-11&end=2020-06-11&employeeId=' +
              employee.id,
          )
        ).records[0].employee,
        'Nome histórico preservado',
      )
      assert.equal(
        (await get('/booking/catalog', '')).employees.find(
          (e) => e.id === employee.id,
        ).name,
        'Regina Nome Final',
      )
      assert.equal(
        (
          await db.query(
            'SELECT user_id,person_id FROM employees WHERE id=$1',
            [employee.id],
          )
        ).rows[0].user_id,
        ids[0],
      )
    },
  )
}
