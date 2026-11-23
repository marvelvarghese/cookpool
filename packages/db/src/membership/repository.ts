import { executeBatch, type SqlExecutor } from "../d1/executor.js";
import type {
  AcceptInvitationInput,
  BootstrapOrganizationInput,
  CreateInvitationInput,
  CreateOrganizationInput,
  CreateOrganizationMemberInput,
  CreateRoleAssignmentInput,
  CursorPosition,
  JoinOrganizationInput,
  LeaveOrganizationInput,
  MembershipRepository,
  MembershipResult,
  Organization,
  OrganizationInvitation,
  OrganizationMember,
  PagedResult,
  PageQueryParams,
  RoleAssignment,
} from "./types.js";
import { isUniqueViolation } from "../d1/errors.js";

function mapOrganization(row: Record<string, unknown>): Organization {
  return {
    id: row.id as string,
    name: row.name as string,
    slug: row.slug as string,
    slugLower: row.slug_lower as string,
    status: row.status as string,
    parentOrgId: (row.parent_org_id as string | null) ?? null,
    joinCode: (row.join_code as string | null) ?? null,
    madeIn: (row.made_in as string | null) ?? "cookpool",
    kind: (row.kind as string | null) ?? "kitchen",
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function mapMember(row: Record<string, unknown>): OrganizationMember {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    subjectId: row.subject_id as string,
    subjectType: row.subject_type as string,
    status: row.status as string,
    createdAt: new Date(row.created_at as string),
    updatedAt: new Date(row.updated_at as string),
  };
}

function mapInvitation(row: Record<string, unknown>): OrganizationInvitation {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    email: row.email as string,
    emailLower: row.email_lower as string,
    role: row.role as string,
    status: row.status as string,
    invitedBy: row.invited_by as string,
    expiresAt: new Date(row.expires_at as string),
    acceptedAt: row.accepted_at ? new Date(row.accepted_at as string) : null,
    revokedAt: row.revoked_at ? new Date(row.revoked_at as string) : null,
    createdAt: new Date(row.created_at as string),
  };
}

function mapRoleAssignment(row: Record<string, unknown>): RoleAssignment {
  return {
    id: row.id as string,
    orgId: row.org_id as string,
    subjectId: row.subject_id as string,
    subjectType: row.subject_type as string,
    role: row.role as string,
    scopeKind: row.scope_kind as string,
    scopeRef: (row.scope_ref as string) ?? null,
    createdAt: new Date(row.created_at as string),
    revokedAt: row.revoked_at ? new Date(row.revoked_at as string) : null,
  };
}

function safeError(message: string, cause?: unknown): MembershipResult<never> {
  // Surface the underlying DB error so failures are diagnosable in `wrangler
  // tail` instead of silently collapsing into an opaque internal error. Only
  // the error's name/message/code are logged — never query parameters — so no
  // ids, tokens, or secret material leak into logs.
  if (cause !== undefined) {
    const e = cause as { name?: unknown; message?: unknown; code?: unknown };
    console.error(`[membership-repo] ${message}`, {
      name: typeof e?.name === "string" ? e.name : undefined,
      message: typeof e?.message === "string" ? e.message : undefined,
      code: typeof e?.code === "string" ? e.code : undefined,
    });
  }
  return { ok: false, error: { kind: "internal", message } };
}


export function createMembershipRepository(executor: SqlExecutor): MembershipRepository {
  return {
    async createOrganization(input: CreateOrganizationInput): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `INSERT INTO membership_organizations (id, name, slug, slug_lower, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5)
           ON CONFLICT (id) DO NOTHING
           RETURNING *`,
          [input.id, input.name, input.slug, input.slugLower, input.createdAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "conflict", entity: "organization" } };
        }
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "organization" } };
        }
        return safeError("Failed to create organization", err);
      }
    },

    async getOrganizationById(id: string): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organizations WHERE id = $1`,
          [id],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to get organization", err);
      }
    },

    async getOrganizationBySlug(slugLower: string): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organizations WHERE slug_lower = $1`,
          [slugLower],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to get organization by slug", err);
      }
    },

    async listChildOrganizations(parentOrgId: string): Promise<MembershipResult<Organization[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organizations WHERE parent_org_id = $1 ORDER BY created_at ASC`,
          [parentOrgId],
        );
        return { ok: true, value: result.rows.map(mapOrganization) };
      } catch (err) {
        return safeError("Failed to list child organizations", err);
      }
    },

    async setOrganizationStatus(orgId: string, status: string, updatedAt: Date): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_organizations SET status = $2, updated_at = $3 WHERE id = $1 RETURNING *`,
          [orgId, status, updatedAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to set organization status", err);
      }
    },

    async getOrganizationByJoinCode(joinCode: string): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organizations WHERE join_code = $1`,
          [joinCode],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to get organization by join code", err);
      }
    },

    async setOrganizationJoinCode(
      orgId: string,
      joinCode: string,
      updatedAt: Date,
      options?: { onlyIfUnset?: boolean },
    ): Promise<MembershipResult<Organization>> {
      try {
        const onlyIfUnset = options?.onlyIfUnset === true;
        const result = await executor.execute<Record<string, unknown>>(
          onlyIfUnset
            ? `UPDATE membership_organizations SET join_code = $2, updated_at = $3
               WHERE id = $1 AND join_code IS NULL
               RETURNING *`
            : `UPDATE membership_organizations SET join_code = $2, updated_at = $3
               WHERE id = $1
               RETURNING *`,
          [orgId, joinCode, updatedAt.toISOString()],
        );
        if (result.rowCount > 0) {
          return { ok: true, value: mapOrganization(result.rows[0]!) };
        }
        if (!onlyIfUnset) {
          return { ok: false, error: { kind: "not_found" } };
        }
        // Nothing updated under onlyIfUnset: either the org already has a code
        // (another manager minted it first — keep theirs) or it does not exist.
        const current = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organizations WHERE id = $1`,
          [orgId],
        );
        if (current.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapOrganization(current.rows[0]!) };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "join_code" } };
        }
        return safeError("Failed to set organization join code", err);
      }
    },

    async listOrganizationsForSubject(subjectId: string): Promise<MembershipResult<Organization[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT o.* FROM membership_organizations o
           INNER JOIN membership_organization_members m ON m.org_id = o.id
           WHERE m.subject_id = $1 AND m.status = 'active'`,
          [subjectId],
        );
        return { ok: true, value: result.rows.map(mapOrganization) };
      } catch (err) {
        return safeError("Failed to list organizations for subject", err);
      }
    },

    async listOrganizationsForSubjectPaged(subjectId: string, params: PageQueryParams): Promise<MembershipResult<PagedResult<Organization>>> {
      try {
        const fetchLimit = params.limit + 1;
        let sql: string;
        let values: unknown[];
        if (params.cursor) {
          sql = `SELECT o.* FROM membership_organizations o
           INNER JOIN membership_organization_members m ON m.org_id = o.id
           WHERE m.subject_id = $1 AND m.status = 'active'
             AND (o.created_at, o.id) < ($3, $4)
           ORDER BY o.created_at DESC, o.id DESC
           LIMIT $2`;
          values = [subjectId, fetchLimit, params.cursor.createdAt, params.cursor.id];
        } else {
          sql = `SELECT o.* FROM membership_organizations o
           INNER JOIN membership_organization_members m ON m.org_id = o.id
           WHERE m.subject_id = $1 AND m.status = 'active'
           ORDER BY o.created_at DESC, o.id DESC
           LIMIT $2`;
          values = [subjectId, fetchLimit];
        }
        const result = await executor.execute<Record<string, unknown>>(sql, values);
        const rows = result.rows.map(mapOrganization);
        let nextCursor: CursorPosition | null = null;
        if (rows.length > params.limit) {
          rows.pop();
          const last = rows[rows.length - 1]!;
          nextCursor = { createdAt: last.createdAt.toISOString(), id: last.id };
        }
        return { ok: true, value: { items: rows, nextCursor } };
      } catch (err) {
        return safeError("Failed to list organizations for subject", err);
      }
    },

    async bootstrapOrganization(input: BootstrapOrganizationInput): Promise<MembershipResult<{ org: Organization; member: OrganizationMember; roleAssignment: RoleAssignment }>> {
      // ONE ATOMIC BATCH, NOT ONE CTE. This was a single Postgres statement
      // (`WITH new_org AS (INSERT … RETURNING *) …` and `row_to_json`), and
      // SQLite has neither, so on D1 it failed with `near "INSERT": syntax
      // error` and every first sign-in ended at "Failed to create
      // organization". D1's batch runs the three inserts in one transaction.
      // Plain inserts, no ON CONFLICT: a taken slug or a reused id raises a
      // unique violation, the batch rolls back all three, and the caller gets
      // a conflict with nothing half-written.
      const { org, member, roleAssignment } = input;
      try {
        const [orgResult, memberResult, roleResult] = await executeBatch(executor, [
          {
            text: `INSERT INTO membership_organizations (id, name, slug, slug_lower, parent_org_id, created_at, updated_at, made_in, kind)
                   VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
                   RETURNING *`,
            params: [
              org.id, org.name, org.slug, org.slugLower, org.parentOrgId ?? null, org.createdAt.toISOString(),
              org.madeIn ?? "cookpool", org.kind ?? "kitchen",
            ],
          },
          {
            text: `INSERT INTO membership_organization_members (id, org_id, subject_id, subject_type, created_at, updated_at)
                   VALUES ($1, $2, $3, $4, $5, $5)
                   RETURNING *`,
            params: [member.id, member.orgId, member.subjectId, member.subjectType, member.createdAt.toISOString()],
          },
          {
            text: `INSERT INTO membership_role_assignments (id, org_id, subject_id, subject_type, role, scope_kind, scope_ref, created_at)
                   VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                   RETURNING *`,
            params: [
              roleAssignment.id, roleAssignment.orgId, roleAssignment.subjectId, roleAssignment.subjectType,
              roleAssignment.role, roleAssignment.scopeKind, roleAssignment.scopeRef ?? null, roleAssignment.createdAt.toISOString(),
            ],
          },
        ]);
        const orgRow = orgResult?.rows[0];
        const memberRow = memberResult?.rows[0];
        const roleRow = roleResult?.rows[0];
        if (!orgRow || !memberRow || !roleRow) {
          return { ok: false, error: { kind: "conflict", entity: "organization" } };
        }
        return {
          ok: true,
          value: {
            org: mapOrganization(orgRow),
            member: mapMember(memberRow),
            roleAssignment: mapRoleAssignment(roleRow),
          },
        };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "organization" } };
        }
        return safeError("Failed to bootstrap organization", err);
      }
    },

    async createMember(input: CreateOrganizationMemberInput): Promise<MembershipResult<OrganizationMember>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `INSERT INTO membership_organization_members (id, org_id, subject_id, subject_type, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5)
           ON CONFLICT (id) DO NOTHING
           RETURNING *`,
          [input.id, input.orgId, input.subjectId, input.subjectType, input.createdAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "conflict", entity: "organization_member" } };
        }
        return { ok: true, value: mapMember(result.rows[0]!) };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "organization_member" } };
        }
        return safeError("Failed to create member", err);
      }
    },

    async getMemberById(orgId: string, memberId: string): Promise<MembershipResult<OrganizationMember>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organization_members WHERE org_id = $1 AND id = $2`,
          [orgId, memberId],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        const member = mapMember(result.rows[0]!);
        if (member.status === "removed") {
          return { ok: false, error: { kind: "removed" } };
        }
        return { ok: true, value: member };
      } catch (err) {
        return safeError("Failed to get member", err);
      }
    },

    async listMembers(orgId: string): Promise<MembershipResult<OrganizationMember[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organization_members WHERE org_id = $1 AND status = 'active'`,
          [orgId],
        );
        return { ok: true, value: result.rows.map(mapMember) };
      } catch (err) {
        return safeError("Failed to list members", err);
      }
    },

    async listMembersPaged(orgId: string, params: PageQueryParams): Promise<MembershipResult<PagedResult<OrganizationMember>>> {
      try {
        const fetchLimit = params.limit + 1;
        let sql: string;
        let values: unknown[];
        if (params.cursor) {
          sql = `SELECT * FROM membership_organization_members
           WHERE org_id = $1 AND status = 'active'
             AND (created_at, id) < ($3, $4)
           ORDER BY created_at DESC, id DESC
           LIMIT $2`;
          values = [orgId, fetchLimit, params.cursor.createdAt, params.cursor.id];
        } else {
          sql = `SELECT * FROM membership_organization_members
           WHERE org_id = $1 AND status = 'active'
           ORDER BY created_at DESC, id DESC
           LIMIT $2`;
          values = [orgId, fetchLimit];
        }
        const result = await executor.execute<Record<string, unknown>>(sql, values);
        const rows = result.rows.map(mapMember);
        let nextCursor: CursorPosition | null = null;
        if (rows.length > params.limit) {
          rows.pop();
          const last = rows[rows.length - 1]!;
          nextCursor = { createdAt: last.createdAt.toISOString(), id: last.id };
        }
        return { ok: true, value: { items: rows, nextCursor } };
      } catch (err) {
        return safeError("Failed to list members", err);
      }
    },

    async renameOrganization(orgId: string, name: string, updatedAt: Date): Promise<MembershipResult<Organization>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_organizations SET name = $2, updated_at = $3 WHERE id = $1 AND status = 'active' RETURNING *`,
          [orgId, name, updatedAt.toISOString()],
        );
        if (result.rowCount === 0) return { ok: false, error: { kind: "not_found" } };
        return { ok: true, value: mapOrganization(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to rename organization", err);
      }
    },

    async removeAllMembers(orgId: string, updatedAt: Date): Promise<MembershipResult<number>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_organization_members SET status = 'removed', updated_at = $2 WHERE org_id = $1 AND status = 'active'`,
          [orgId, updatedAt.toISOString()],
        );
        return { ok: true, value: result.rowCount };
      } catch (err) {
        return safeError("Failed to remove all members", err);
      }
    },

    async removeMember(orgId: string, memberId: string, updatedAt: Date): Promise<MembershipResult<OrganizationMember>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_organization_members
           SET status = 'removed', updated_at = $3
           WHERE org_id = $1 AND id = $2 AND status = 'active'
           RETURNING *`,
          [orgId, memberId, updatedAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapMember(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to remove member", err);
      }
    },

    async getActiveMemberBySubject(orgId: string, subjectId: string): Promise<MembershipResult<OrganizationMember>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_organization_members
           WHERE org_id = $1 AND subject_id = $2 AND status = 'active'`,
          [orgId, subjectId],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapMember(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to get member by subject", err);
      }
    },

    async countActiveMembers(orgId: string): Promise<MembershipResult<number>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT COUNT(*) AS cnt FROM membership_organization_members
           WHERE org_id = $1 AND status = 'active'`,
          [orgId],
        );
        return { ok: true, value: Number(result.rows[0]?.cnt ?? 0) };
      } catch (err) {
        return safeError("Failed to count active members", err);
      }
    },

    async joinOrganization(input: JoinOrganizationInput): Promise<MembershipResult<{ member: OrganizationMember; roleAssignment: RoleAssignment }>> {
      // ONE ATOMIC BATCH, like acceptInvitation: the member row and its role
      // land together or not at all.
      //
      // The member insert is an upsert on the (org_id, subject_id) unique
      // index, because a person who left keeps their row as 'removed': the
      // conflict branch re-activates that row, and only that row — an ACTIVE
      // member matches the conflict but not its WHERE, so nothing changes and
      // nothing is returned. The role insert then selects the member row the
      // first statement just wrote (active, updated at exactly joinedAt), so
      // when the first statement wrote nothing it inserts nothing either, and
      // the caller gets a conflict with no orphan role. A duplicate active role
      // (a concurrent join of the same person) trips the role_assignments
      // unique index and rolls the whole batch back.
      const joinedAt = input.joinedAt.toISOString();
      try {
        const [memberResult, roleResult] = await executeBatch(executor, [
          {
            text: `INSERT INTO membership_organization_members (id, org_id, subject_id, subject_type, status, created_at, updated_at)
                   VALUES ($1, $2, $3, $4, 'active', $5, $5)
                   ON CONFLICT (org_id, subject_id) DO UPDATE
                     SET status = 'active', updated_at = excluded.updated_at
                     WHERE membership_organization_members.status = 'removed'
                   RETURNING *`,
            params: [input.memberId, input.orgId, input.subjectId, input.subjectType, joinedAt],
          },
          {
            text: `INSERT INTO membership_role_assignments (id, org_id, subject_id, subject_type, role, scope_kind, scope_ref, created_at)
                   SELECT $1, org_id, subject_id, subject_type, $2, 'organization', NULL, $3
                   FROM membership_organization_members
                   WHERE org_id = $4 AND subject_id = $5 AND status = 'active' AND updated_at = $3
                   RETURNING *`,
            params: [input.roleAssignmentId, input.role, joinedAt, input.orgId, input.subjectId],
          },
        ]);
        const memberRow = memberResult?.rows[0];
        const roleRow = roleResult?.rows[0];
        if (!memberRow || !roleRow) {
          return { ok: false, error: { kind: "conflict", entity: "organization_member" } };
        }
        return { ok: true, value: { member: mapMember(memberRow), roleAssignment: mapRoleAssignment(roleRow) } };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "organization_member" } };
        }
        return safeError("Failed to join organization", err);
      }
    },

    async leaveOrganization(input: LeaveOrganizationInput): Promise<MembershipResult<{ member: OrganizationMember; revokedRoles: RoleAssignment[] }>> {
      // ONE ATOMIC BATCH with the end state an admin removal leaves (member
      // 'removed', every active role of theirs in the org revoked), so a leave
      // can never strand a removed member who still holds a role.
      //
      // The member UPDATE carries the last-owner guard in its WHERE: an owner
      // who is the org's only active owner cannot leave while anyone else is
      // still an active member. The handler checks this first for a clean
      // error; repeating it here makes it hold for two owners leaving at once.
      // The role UPDATE only fires once the member row is 'removed' at exactly
      // this instant, i.e. when the first statement matched.
      const at = input.at.toISOString();
      try {
        const [memberResult, roleResult] = await executeBatch(executor, [
          {
            text: `UPDATE membership_organization_members
                   SET status = 'removed', updated_at = $3
                   WHERE org_id = $1 AND subject_id = $2 AND status = 'active'
                     AND NOT (
                       EXISTS (
                         SELECT 1 FROM membership_role_assignments
                         WHERE org_id = $1 AND subject_id = $2 AND role = 'owner'
                           AND scope_kind = 'organization' AND revoked_at IS NULL
                       )
                       AND (
                         SELECT COUNT(*) FROM membership_role_assignments ra
                         INNER JOIN membership_organization_members m
                           ON m.org_id = ra.org_id AND m.subject_id = ra.subject_id
                         WHERE ra.org_id = $1 AND ra.role = 'owner' AND ra.scope_kind = 'organization'
                           AND ra.revoked_at IS NULL AND m.status = 'active'
                       ) <= 1
                       AND (
                         SELECT COUNT(*) FROM membership_organization_members
                         WHERE org_id = $1 AND status = 'active'
                       ) > 1
                     )
                   RETURNING *`,
            params: [input.orgId, input.subjectId, at],
          },
          {
            text: `UPDATE membership_role_assignments
                   SET revoked_at = $3
                   WHERE org_id = $1 AND subject_id = $2 AND revoked_at IS NULL
                     AND EXISTS (
                       SELECT 1 FROM membership_organization_members
                       WHERE org_id = $1 AND subject_id = $2 AND status = 'removed' AND updated_at = $3
                     )
                   RETURNING *`,
            params: [input.orgId, input.subjectId, at],
          },
        ]);
        const memberRow = memberResult?.rows[0];
        if (memberRow) {
          return {
            ok: true,
            value: { member: mapMember(memberRow), revokedRoles: (roleResult?.rows ?? []).map(mapRoleAssignment) },
          };
        }
        // Nothing changed: either not an active member, or the guard held.
        const still = await executor.execute<Record<string, unknown>>(
          `SELECT id FROM membership_organization_members
           WHERE org_id = $1 AND subject_id = $2 AND status = 'active'`,
          [input.orgId, input.subjectId],
        );
        if (still.rowCount > 0) {
          return { ok: false, error: { kind: "conflict", entity: "last_owner" } };
        }
        return { ok: false, error: { kind: "not_found" } };
      } catch (err) {
        return safeError("Failed to leave organization", err);
      }
    },

    async createInvitation(input: CreateInvitationInput): Promise<MembershipResult<OrganizationInvitation>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `INSERT INTO membership_organization_invitations (id, org_id, email, email_lower, role, token_hash, invited_by, expires_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (id) DO NOTHING
           RETURNING id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at`,
          [input.id, input.orgId, input.email, input.emailLower, input.role, input.tokenHash, input.invitedBy, input.expiresAt.toISOString(), input.createdAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "conflict", entity: "invitation" } };
        }
        return { ok: true, value: mapInvitation(result.rows[0]!) };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "invitation" } };
        }
        return safeError("Failed to create invitation", err);
      }
    },

    async getInvitationById(orgId: string, invitationId: string): Promise<MembershipResult<OrganizationInvitation>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations WHERE org_id = $1 AND id = $2`,
          [orgId, invitationId],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        const inv = mapInvitation(result.rows[0]!);
        if (inv.revokedAt !== null) {
          return { ok: false, error: { kind: "revoked" } };
        }
        if (inv.acceptedAt !== null) {
          return { ok: false, error: { kind: "already_accepted" } };
        }
        if (inv.expiresAt < new Date()) {
          return { ok: false, error: { kind: "expired" } };
        }
        return { ok: true, value: inv };
      } catch (err) {
        return safeError("Failed to get invitation", err);
      }
    },

    async getInvitationByTokenHash(tokenHash: string): Promise<MembershipResult<OrganizationInvitation>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations WHERE token_hash = $1`,
          [tokenHash],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        const inv = mapInvitation(result.rows[0]!);
        if (inv.revokedAt !== null) {
          return { ok: false, error: { kind: "revoked" } };
        }
        if (inv.acceptedAt !== null) {
          return { ok: false, error: { kind: "already_accepted" } };
        }
        if (inv.expiresAt < new Date()) {
          return { ok: false, error: { kind: "expired" } };
        }
        return { ok: true, value: inv };
      } catch (err) {
        return safeError("Failed to get invitation by token", err);
      }
    },

    async listInvitations(orgId: string): Promise<MembershipResult<OrganizationInvitation[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations WHERE org_id = $1`,
          [orgId],
        );
        return { ok: true, value: result.rows.map(mapInvitation) };
      } catch (err) {
        return safeError("Failed to list invitations", err);
      }
    },

    async listInvitationsPaged(orgId: string, params: PageQueryParams): Promise<MembershipResult<PagedResult<OrganizationInvitation>>> {
      try {
        const fetchLimit = params.limit + 1;
        let sql: string;
        let values: unknown[];
        if (params.cursor) {
          sql = `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations
           WHERE org_id = $1
             AND (created_at, id) < ($3, $4)
           ORDER BY created_at DESC, id DESC
           LIMIT $2`;
          values = [orgId, fetchLimit, params.cursor.createdAt, params.cursor.id];
        } else {
          sql = `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations
           WHERE org_id = $1
           ORDER BY created_at DESC, id DESC
           LIMIT $2`;
          values = [orgId, fetchLimit];
        }
        const result = await executor.execute<Record<string, unknown>>(sql, values);
        const rows = result.rows.map(mapInvitation);
        let nextCursor: CursorPosition | null = null;
        if (rows.length > params.limit) {
          rows.pop();
          const last = rows[rows.length - 1]!;
          nextCursor = { createdAt: last.createdAt.toISOString(), id: last.id };
        }
        return { ok: true, value: { items: rows, nextCursor } };
      } catch (err) {
        return safeError("Failed to list invitations", err);
      }
    },

    async revokeInvitation(orgId: string, invitationId: string, revokedAt: Date): Promise<MembershipResult<OrganizationInvitation>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_organization_invitations
           SET status = 'revoked', revoked_at = $3
           WHERE org_id = $1 AND id = $2 AND status = 'pending' AND revoked_at IS NULL AND accepted_at IS NULL
           RETURNING id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at`,
          [orgId, invitationId, revokedAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapInvitation(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to revoke invitation", err);
      }
    },

    async acceptInvitation(input: AcceptInvitationInput): Promise<MembershipResult<{ invitation: OrganizationInvitation; member: OrganizationMember; roleAssignment: RoleAssignment }>> {
      try {
        const checkResult = await executor.execute<Record<string, unknown>>(
          `SELECT id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at
           FROM membership_organization_invitations WHERE token_hash = $1`,
          [input.tokenHash],
        );
        if (checkResult.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        const inv = mapInvitation(checkResult.rows[0]!);
        if (inv.orgId !== input.orgId) {
          return { ok: false, error: { kind: "not_found" } };
        }
        if (inv.emailLower !== input.emailLower) {
          return { ok: false, error: { kind: "not_found" } };
        }
        if (inv.revokedAt !== null) {
          return { ok: false, error: { kind: "revoked" } };
        }
        if (inv.acceptedAt !== null) {
          return { ok: false, error: { kind: "already_accepted" } };
        }
        if (inv.expiresAt < input.acceptedAt) {
          return { ok: false, error: { kind: "expired" } };
        }

        // ONE ATOMIC BATCH, for the reason bootstrapOrganization gives: this
        // was a Postgres data-modifying CTE that SQLite cannot parse. The
        // member and role inserts select from the invitation row the UPDATE
        // just accepted (status 'accepted' at exactly this acceptedAt), so
        // when the UPDATE matches nothing they insert nothing — the same
        // dependency the CTE chain expressed.
        const acceptedAt = input.acceptedAt.toISOString();
        const [invResult, memberResult, roleResult] = await executeBatch(executor, [
          {
            text: `UPDATE membership_organization_invitations
                   SET status = 'accepted', accepted_at = $2
                   WHERE token_hash = $1 AND org_id = $3 AND email_lower = $4 AND status = 'pending' AND revoked_at IS NULL AND accepted_at IS NULL AND expires_at > $2
                   RETURNING id, org_id, email, email_lower, role, status, invited_by, expires_at, accepted_at, revoked_at, created_at`,
            params: [input.tokenHash, acceptedAt, input.orgId, input.emailLower],
          },
          {
            text: `INSERT INTO membership_organization_members (id, org_id, subject_id, subject_type, created_at, updated_at)
                   SELECT $1, org_id, $2, $3, $4, $4
                   FROM membership_organization_invitations
                   WHERE token_hash = $5 AND org_id = $6 AND status = 'accepted' AND accepted_at = $4
                   RETURNING *`,
            params: [input.memberId, input.subjectId, input.subjectType, acceptedAt, input.tokenHash, input.orgId],
          },
          {
            text: `INSERT INTO membership_role_assignments (id, org_id, subject_id, subject_type, role, scope_kind, scope_ref, created_at)
                   SELECT $1, org_id, $2, $3, role, 'organization', NULL, $4
                   FROM membership_organization_invitations
                   WHERE token_hash = $5 AND org_id = $6 AND status = 'accepted' AND accepted_at = $4
                   RETURNING *`,
            params: [input.roleAssignmentId, input.subjectId, input.subjectType, acceptedAt, input.tokenHash, input.orgId],
          },
        ]);
        const invRow = invResult?.rows[0];
        const memberRow = memberResult?.rows[0];
        const roleRow = roleResult?.rows[0];
        if (!invRow || !memberRow || !roleRow) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return {
          ok: true,
          value: {
            invitation: mapInvitation(invRow),
            member: mapMember(memberRow),
            roleAssignment: mapRoleAssignment(roleRow),
          },
        };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "organization_member" } };
        }
        return safeError("Failed to accept invitation", err);
      }
    },

    async createRoleAssignment(input: CreateRoleAssignmentInput): Promise<MembershipResult<RoleAssignment>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `INSERT INTO membership_role_assignments (id, org_id, subject_id, subject_type, role, scope_kind, scope_ref, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (id) DO NOTHING
           RETURNING *`,
          [input.id, input.orgId, input.subjectId, input.subjectType, input.role, input.scopeKind, input.scopeRef ?? null, input.createdAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "conflict", entity: "role_assignment" } };
        }
        return { ok: true, value: mapRoleAssignment(result.rows[0]!) };
      } catch (err: unknown) {
        if (isUniqueViolation(err)) {
          return { ok: false, error: { kind: "conflict", entity: "role_assignment" } };
        }
        return safeError("Failed to create role assignment", err);
      }
    },

    async listRoleAssignments(orgId: string, subjectId: string): Promise<MembershipResult<RoleAssignment[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_role_assignments WHERE org_id = $1 AND subject_id = $2 AND revoked_at IS NULL`,
          [orgId, subjectId],
        );
        return { ok: true, value: result.rows.map(mapRoleAssignment) };
      } catch (err) {
        return safeError("Failed to list role assignments", err);
      }
    },

    async listRoleAssignmentsForSubjects(
      orgId: string,
      subjectIds: string[],
    ): Promise<MembershipResult<Map<string, RoleAssignment[]>>> {
      const map = new Map<string, RoleAssignment[]>();
      if (subjectIds.length === 0) return { ok: true, value: map };
      try {
        // PERF3 (task 0132): one batched query instead of N per-member queries.
        // NOTE: use a parameterized IN (...) list of scalar text params rather
        // than `= ANY($2)` with a JS array. The pg driver runs with
        // `fetch_types: false` (executor.ts), which leaves array parameters
        // without a resolvable element-type OID and makes `ANY($array)` throw
        // at bind time — that surfaced as a hard 500 on the members list. A
        // scalar IN list avoids array serialization entirely.
        const placeholders = subjectIds.map((_, i) => `$${i + 2}`).join(", ");
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_role_assignments
           WHERE org_id = $1 AND subject_id IN (${placeholders}) AND revoked_at IS NULL`,
          [orgId, ...subjectIds],
        );
        for (const id of subjectIds) map.set(id, []);
        for (const row of result.rows) {
          const ra = mapRoleAssignment(row);
          const bucket = map.get(ra.subjectId);
          if (bucket) bucket.push(ra);
          else map.set(ra.subjectId, [ra]);
        }
        return { ok: true, value: map };
      } catch (err) {
        return safeError("Failed to list role assignments for subjects", err);
      }
    },

    async listRoleAssignmentsForSubjectAcrossOrgs(subjectId: string): Promise<MembershipResult<RoleAssignment[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT * FROM membership_role_assignments WHERE subject_id = $1 AND revoked_at IS NULL`,
          [subjectId],
        );
        return { ok: true, value: result.rows.map(mapRoleAssignment) };
      } catch (err) {
        return safeError("Failed to list role assignments for subject", err);
      }
    },

    async listActiveMembersForOrganizations(orgIds: readonly string[]) {
      if (orgIds.length === 0) return { ok: true as const, value: [] };
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT m.org_id, m.subject_id, m.subject_type, r.role
           FROM membership_organization_members m
           LEFT JOIN membership_role_assignments r
             ON r.org_id = m.org_id AND r.subject_id = m.subject_id
            AND r.revoked_at IS NULL AND r.scope_kind = 'organization'
           WHERE m.org_id IN (SELECT value FROM json_each($1)) AND m.status = 'active'
           ORDER BY m.org_id, m.created_at, m.subject_id`,
          [JSON.stringify(orgIds)],
        );
        const out: { orgId: string; subjectId: string; subjectType: string; roles: string[] }[] = [];
        for (const row of result.rows) {
          const orgId = row.org_id as string;
          const subjectId = row.subject_id as string;
          let entry = out.find((e) => e.orgId === orgId && e.subjectId === subjectId);
          if (!entry) {
            entry = { orgId, subjectId, subjectType: row.subject_type as string, roles: [] };
            out.push(entry);
          }
          if (typeof row.role === "string") entry.roles.push(row.role);
        }
        return { ok: true as const, value: out };
      } catch (err) {
        return safeError("Failed to list members for organizations", err);
      }
    },

    async revokeRoleAssignment(orgId: string, assignmentId: string, revokedAt: Date): Promise<MembershipResult<RoleAssignment>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_role_assignments
           SET revoked_at = $3
           WHERE org_id = $1 AND id = $2 AND revoked_at IS NULL
           RETURNING *`,
          [orgId, assignmentId, revokedAt.toISOString()],
        );
        if (result.rowCount === 0) {
          return { ok: false, error: { kind: "not_found" } };
        }
        return { ok: true, value: mapRoleAssignment(result.rows[0]!) };
      } catch (err) {
        return safeError("Failed to revoke role assignment", err);
      }
    },

    async revokeAllRoleAssignments(orgId: string, subjectId: string, revokedAt: Date): Promise<MembershipResult<RoleAssignment[]>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `UPDATE membership_role_assignments
           SET revoked_at = $3
           WHERE org_id = $1 AND subject_id = $2 AND revoked_at IS NULL
           RETURNING *`,
          [orgId, subjectId, revokedAt.toISOString()],
        );
        return { ok: true, value: result.rows.map(mapRoleAssignment) };
      } catch (err) {
        return safeError("Failed to revoke all role assignments", err);
      }
    },

    async countActiveOwners(orgId: string): Promise<MembershipResult<number>> {
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT COUNT(*) AS cnt
           FROM membership_role_assignments ra
           INNER JOIN membership_organization_members m
             ON m.org_id = ra.org_id AND m.subject_id = ra.subject_id
           WHERE ra.org_id = $1
             AND ra.role = 'owner'
             AND ra.scope_kind = 'organization'
             AND ra.revoked_at IS NULL
             AND m.status = 'active'`,
          [orgId],
        );
        const cnt = Number(result.rows[0]?.cnt ?? 0);
        return { ok: true, value: cnt };
      } catch (err) {
        return safeError("Failed to count active owners", err);
      }
    },

    async countBillableMembers(orgId: string, now: Date): Promise<MembershipResult<number>> {
      // A "billable" seat is anything that grows the active membership of an
      // organization. We count:
      //   1) active organization members; plus
      //   2) pending invitations (not accepted, not revoked, not expired).
      // The two populations are disjoint by construction: an invitation that
      // has been accepted is no longer 'pending' and instead surfaces as an
      // active organization_members row, which the first sub-count picks up.
      // Both sub-counts are evaluated in a single round-trip to keep this
      // helper cheap enough to call on the create-invitation hot path.
      try {
        const result = await executor.execute<Record<string, unknown>>(
          `SELECT
             (SELECT COUNT(*) FROM membership_organization_members
                WHERE org_id = $1 AND status = 'active')
             +
             (SELECT COUNT(*) FROM membership_organization_invitations
                WHERE org_id = $1
                  AND status = 'pending'
                  AND revoked_at IS NULL
                  AND accepted_at IS NULL
                  AND expires_at > $2)
             AS cnt`,
          [orgId, now.toISOString()],
        );
        const cnt = Number(result.rows[0]?.cnt ?? 0);
        return { ok: true, value: cnt };
      } catch (err) {
        return safeError("Failed to count billable members", err);
      }
    },
  };
}
