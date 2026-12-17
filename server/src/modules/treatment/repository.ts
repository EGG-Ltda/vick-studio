import {
  databaseServiceId,
  IDatabaseService,
  IGenericDatabaseClient,
} from '@/core/db'
import {
  GetTreatmentsOptions,
  ITreatmentRepository,
  TreatmentCreate,
  TreatmentUpdate,
} from '@/core/treatment'
import { inject, injectable } from 'inversify'

@injectable()
export class TreatmentRepository implements ITreatmentRepository {
  public constructor(
    @inject(databaseServiceId)
    private readonly dbService: IDatabaseService,
  ) {}

  public async get(options: GetTreatmentsOptions): Promise<any> {
    const params: any[] = []
    const limit: number = 20
    const offset: number = options.page * limit

    let query: string = `
      SELECT
        id,
        COALESCE((SELECT json_agg(json_build_object('requiredTreatmentId',d.required_treatment_id,'position',d.position,'sameDay',d.same_day,'consecutive',d.consecutive,'minMinutes',d.min_minutes,'maxMinutes',d.max_minutes) ORDER BY d.required_treatment_id) FROM treatment_dependencies d WHERE d.treatment_id=salon_treatments.id),'[]') AS dependencies,
        image_id::int AS "imageId",
        image_alt AS "imageAlt",
        name,
        description,
        price::float8 AS price,
        duration_minutes AS "durationMinutes",
        is_active AS "isActive",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM salon_treatments
    `

    if (options?.filters?.isActive !== undefined) {
      params.push(options.filters.isActive)
      query += `
        WHERE
          is_active = $1
      `
    }

    params.push(limit, offset)
    query += `
      ORDER BY id
      LIMIT $${params.length - 1}
      OFFSET $${params.length};
    `

    return this.dbService
      .getClient()
      .then((client) =>
        client.query(query, params).finally(() => client.release()),
      )
      .then((result) => result.rows)
  }

  public async create(
    data: TreatmentCreate,
    client: IGenericDatabaseClient,
  ): Promise<any> {
    const query: string = `
      INSERT INTO salon_treatments (
        name, description, price,
        duration_minutes, is_active, created_at, image_id, image_alt
      )
      VALUES ($1, $2, $3, $4, true, NOW(), $5, $6)
      RETURNING
        id,
        image_id::int AS "imageId",
        image_alt AS "imageAlt",
        name,
        description,
        price::float8 AS price,
        duration_minutes AS "durationMinutes",
        is_active AS "isActive",
        created_at AS "createdAt",
        updated_at AS "updatedAt";
    `
    return client
      .query(query, [
        data.name,
        data.description,
        data.price,
        data.durationMinutes,
        data.imageId ?? null,
        data.imageAlt ?? '',
      ])
      .then((result) => result.rows[0])
  }

  public async update(
    data: TreatmentUpdate,
    client: IGenericDatabaseClient,
  ): Promise<any> {
    const query: string = `
      UPDATE salon_treatments
      SET
        name = $1,
        description = $2,
        price = $3,
        duration_minutes = $4,
        is_active = $5,
        image_id = CASE WHEN $9 THEN $7::bigint ELSE image_id END,
        image_alt = CASE WHEN $9 AND $7::bigint IS NULL THEN '' ELSE COALESCE($8, image_alt) END,
        updated_at = NOW()
      WHERE
        id = $6
      RETURNING
        id,
        image_id::int AS "imageId",
        image_alt AS "imageAlt",
        name,
        description,
        price::float8 AS price,
        duration_minutes AS "durationMinutes",
        is_active AS "isActive",
        created_at AS "createdAt",
        updated_at AS "updatedAt";
    `

    return client
      .query(query, [
        data.name,
        data.description,
        data.price,
        data.durationMinutes,
        data.isActive,
        data.id,
        data.imageId ?? null,
        data.imageAlt ?? null,
        data.imageId !== undefined,
      ])
      .then((result) => result.rows[0])
  }
}
