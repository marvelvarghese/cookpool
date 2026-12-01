import type { SqlExecutor } from "../d1/executor.js";
import { isUniqueViolation } from "../d1/errors.js";

// A kitchen is a SplitEco group (cookpool-on-spliteco SX-4, migration 650).
// One row per kitchen links it to the SplitEco group whose members and roles
// it reads; Cookpool keeps no list of people for a kitchen.

export interface KitchenSplitecoGroup {
  /** The kitchen's UUID (`org_…` in the API). */
  orgId: string;
  slug: string;
  name: string;
  splitecoOrgId: string;
  splitecoGroupId: string;
  /** `usr_…` who imported or created it. */
  linkedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinkKitchenInput {
  orgId: string;
  slug: string;
  name: string;
  splitecoOrgId: string;
  splitecoGroupId: string;
  linkedBy: string;
  now: Date;
}

export type LinkKitchenResult =
  | { ok: true; kitchen: KitchenSplitecoGroup }
  | { ok: false; reason: "group_taken" | "slug_taken" };

export interface KitchenSplitecoGroupsRepository {
  byOrgId(orgId: string): Promise<KitchenSplitecoGroup | null>;
  /** The kitchens backed by any of these SplitEco groups. */
  byGroupIds(groupIds: readonly string[]): Promise<KitchenSplitecoGroup[]>;
  link(input: LinkKitchenInput): Promise<LinkKitchenResult>;
  rename(orgId: string, name: string, now: Date): Promise<void>;
}

type Row = Record<string, unknown>;

const COLUMNS = "org_id, slug, name, spliteco_org_id, spliteco_group_id, linked_by, created_at, updated_at";
/** D1 caps a statement at 100 bound parameters. */
const CHUNK = 90;

function mapRow(row: Row): KitchenSplitecoGroup {
  return {
    orgId: String(row.org_id),
    slug: String(row.slug),
    name: String(row.name),
    splitecoOrgId: String(row.spliteco_org_id),
    splitecoGroupId: String(row.spliteco_group_id),
    linkedBy: String(row.linked_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function placeholders(n: number): string {
  return Array.from({ length: n }, (_, i) => `$${i + 1}`).join(", ");
}

export function createKitchenSplitecoGroupsRepository(executor: SqlExecutor): KitchenSplitecoGroupsRepository {
  async function chunked<T>(values: readonly string[], run: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
    const unique = [...new Set(values)];
    const out: T[] = [];
    for (let i = 0; i < unique.length; i += CHUNK) out.push(...(await run(unique.slice(i, i + CHUNK))));
    return out;
  }

  return {
    async byOrgId(orgId) {
      const r = await executor.execute<Row>(`SELECT ${COLUMNS} FROM kitchen_spliteco_groups WHERE org_id = $1`, [orgId]);
      return r.rows[0] ? mapRow(r.rows[0]) : null;
    },

    async byGroupIds(groupIds) {
      return chunked(groupIds, async (chunk) => {
        const r = await executor.execute<Row>(
          `SELECT ${COLUMNS} FROM kitchen_spliteco_groups WHERE spliteco_group_id IN (${placeholders(chunk.length)})`,
          chunk,
        );
        return r.rows.map(mapRow);
      });
    },

    async link(input) {
      const at = input.now.toISOString();
      try {
        await executor.execute(
          `INSERT INTO kitchen_spliteco_groups (${COLUMNS}) VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
          [input.orgId, input.slug, input.name, input.splitecoOrgId, input.splitecoGroupId, input.linkedBy, at],
        );
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
        const taken = await executor.execute<Row>(
          `SELECT org_id FROM kitchen_spliteco_groups WHERE spliteco_group_id = $1`,
          [input.splitecoGroupId],
        );
        return { ok: false, reason: taken.rows[0] ? "group_taken" : "slug_taken" };
      }
      return {
        ok: true,
        kitchen: {
          orgId: input.orgId,
          slug: input.slug,
          name: input.name,
          splitecoOrgId: input.splitecoOrgId,
          splitecoGroupId: input.splitecoGroupId,
          linkedBy: input.linkedBy,
          createdAt: at,
          updatedAt: at,
        },
      };
    },

    async rename(orgId, name, now) {
      await executor.execute(`UPDATE kitchen_spliteco_groups SET name = $1, updated_at = $2 WHERE org_id = $3`, [
        name,
        now.toISOString(),
        orgId,
      ]);
    },
  };
}
