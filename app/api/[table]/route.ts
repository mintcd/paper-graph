import { getEnv } from "@/utils/env";

// Tables available for CRUD via this route
const Tables = ["papers", "authors", "blocks"] as string[];

const isValidIdent = (s: string) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(s);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function err(message: string, status = 400) {
  return json({ error: message }, status);
}

// ─── SELECT ─────────────────────────────────────────────────────────────
export async function GET(
  request: Request,
  { params }: { params: Promise<{ table: string }> }
) {
  const { table } = await params;
  if (!Tables.includes(table)) return err("Invalid table name");

  const env = getEnv();
  const url = new URL(request.url);
  const selectParam = url.searchParams.get("select") || "";
  const selectFields = selectParam.split(",").map((s) => s.trim()).filter(Boolean);

  if (selectFields.some((f) => !isValidIdent(f)))
    return err("Invalid field in select");

  const columns = selectFields.length ? selectFields.join(", ") : "*";

  const where: string[] = [];
  const bindings: unknown[] = [];
  for (const [key, value] of url.searchParams) {
    if (key === "select") continue;
    if (!isValidIdent(key)) return err("Invalid filter field");
    if (value === "null") {
      where.push(`${key} IS NULL`);
    } else {
      where.push(`${key} = ?`);
      bindings.push(value);
    }
  }

  const sql =
    `SELECT ${columns} FROM ${table}` +
    (where.length ? ` WHERE ${where.join(" AND ")}` : "");
  const { results } = await env.DB.prepare(sql).bind(...bindings).all();

  return json(results || []);
}

// ─── INSERT ────────────────────────────────────────────────────────────
export async function POST(
  request: Request,
  { params }: { params: Promise<{ table: string }> }
) {
  const { table } = await params;
  if (!Tables.includes(table)) return err("Missing or invalid table");

  const env = getEnv();
  const body = (await request.json().catch(() => null)) as {
    data: Record<string, unknown>;
    client_id: string;
    client_op_id: string;
  };

  const data = body?.data;
  const client_id = body?.client_id;
  const client_op_id = body?.client_op_id;
  if (!data || typeof data !== "object")
    return err("Invalid JSON body, expected { data: { ... } }");
  if (!client_id || !client_op_id)
    return err("Missing client_id or client_op_id");

  const v = validate(table, data);
  if (!v.ok) return err(v.error ?? "Validation error");
  const { results: tableInfo } = await env.DB.prepare(`PRAGMA table_info(${table})`).all();
  const existingCols = new Set<string>((tableInfo || []).map((r: any) => r.name));

  const allColumns = Object.keys(data);
  const columns = allColumns.filter((c) => existingCols.has(c));
  const missingColumns = allColumns.filter((c) => !existingCols.has(c));
  if (missingColumns.length) {
    console.warn(`Inserting into ${table}: skipping unknown columns: ${missingColumns.join(", ")}`);
  }
  if (columns.some((c) => !isValidIdent(c))) return err("Invalid field name");

  const placeholders = columns.map(() => "?").join(", ");
  const sql = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;
  const bindings = columns.map((c) => {
    const v = data[c];
    return v !== null && typeof v === "object" ? JSON.stringify(v) : v;
  });

  if (columns.length === 0) return err("No valid columns to insert for table", 400);

  const stmts: D1PreparedStatement[] = [env.DB.prepare(sql).bind(...bindings)];
  const payloadInsert = JSON.stringify({ action: "insert", data });
  const { results: opsInfo } = await env.DB.prepare(`PRAGMA table_info(operations)`).all();
  const opsIdCol = (opsInfo || []).find((r: any) => r.name === "id");
  const opIdValue =
    opsIdCol && String(opsIdCol.type || "").toUpperCase() === "INTEGER" && Number(opsIdCol.pk) === 1
      ? null
      : crypto.randomUUID();

  stmts.push(
    env.DB.prepare(
      `INSERT INTO operations (id, entity, op_type, payload, client_id, client_op_id, created_at, undone, instance_id) VALUES (?, ?, 'insert', ?, ?, ?, ?, 0, ?)`
    ).bind(
      opIdValue,
      table,
      payloadInsert,
      client_id ?? null,
      client_op_id ?? null,
      Date.now(),
      data.id !== undefined ? String(data.id) : null
    )
  );
  try {
    await env.DB.batch(stmts);
  } catch (e) {
    console.error('DB batch error:', e);
    return err(String(e), 500);
  }

  let result: unknown = null;
  if (data.id !== undefined) {
    result = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
      .bind(data.id)
      .first();
  } else {
    result =
      (await env.DB.prepare(
        `SELECT * FROM ${table} WHERE rowid = last_insert_rowid()`
      ).first()) || null;
  }

  return json(result || {}, 201);
}

// ─── UPDATE ─────────────────────────────────────────────────────────────
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ table: string }> }
) {
  const { table } = await params;
  if (!Tables.includes(table)) return err("Missing or invalid table");

  const env = getEnv();
  const body = (await request.json().catch(() => null)) as {
    data?: Record<string, unknown>;
    client_id?: string;
    client_op_id?: string;
  } | null;

  const data = body?.data;
  const client_id = body?.client_id;
  const client_op_id = body?.client_op_id;
  if (!data || typeof data !== "object")
    return err("Invalid JSON body, expected { data: { ... } }");
  if (!client_id || !client_op_id)
    return err("Missing client_id or client_op_id");

  const id = data.id;
  if (id === undefined || (typeof id !== "string" && typeof id !== "number"))
    return err("Missing or invalid id in data");

  const v = validatePartial(table, data);
  if (!v.ok) return err(v.error ?? "Validation error");

  const updates = Object.keys(data).filter((k) => k !== "id");
  if (updates.some((c) => !isValidIdent(c))) return err("Invalid field name");

  const setClauses = updates.map((c) => `${c} = ?`);
  const bindings: unknown[] = updates.map((c) => {
    const v = data[c];
    if (v === null) return null;
    if (typeof v === "object") {
      return JSON.stringify(v);
    }
    return v;
  });
  setClauses.push("updated_at = strftime('%s', 'now')");

  const sql = `UPDATE ${table} SET ${setClauses.join(", ")} WHERE id = ?`;
  bindings.push(id);

  const stmtsUpd: D1PreparedStatement[] = [
    env.DB.prepare(sql).bind(...bindings),
  ];
  const payloadUpdate = JSON.stringify({
    action: "update",
    id,
    changes: updates.reduce(
      (acc: Record<string, unknown>, k) => {
        acc[k] = data[k];
        return acc;
      },
      {}
    ),
  });

  const lastOp = await env.DB.prepare(
    `SELECT id, payload FROM operations WHERE entity = ? AND instance_id = ? AND client_id = ? AND op_type = 'update' ORDER BY created_at DESC, id DESC LIMIT 1`
  )
    .bind(table, String(id), client_id)
    .first<{ id: string; payload: string }>();

  let compactSuccess = false;
  if (lastOp && lastOp.payload) {
    try {
      const oldPayload = JSON.parse(lastOp.payload);
      const newPayload = JSON.parse(payloadUpdate);
      const mergedChanges = { ...oldPayload.changes, ...newPayload.changes };
      const mergedPayload = JSON.stringify({
        ...oldPayload,
        changes: mergedChanges,
      });

      stmtsUpd.push(
        env.DB.prepare(
          `UPDATE operations SET payload = ?, created_at = ? WHERE id = ?`
        ).bind(mergedPayload, Date.now(), lastOp.id)
      );
      compactSuccess = true;
    } catch (e) {
      console.warn("Failed to compact operation", e);
    }
  }

  if (!compactSuccess) {
    const { results: opsInfoUpd } = await env.DB.prepare(`PRAGMA table_info(operations)`).all();
    const opsIdColUpd = (opsInfoUpd || []).find((r: any) => r.name === "id");
    const opIdValueUpd =
      opsIdColUpd && String(opsIdColUpd.type || "").toUpperCase() === "INTEGER" && Number(opsIdColUpd.pk) === 1
        ? null
        : crypto.randomUUID();

    stmtsUpd.push(
      env.DB.prepare(
        `INSERT INTO operations (id, entity, op_type, payload, client_id, client_op_id, created_at, undone, instance_id) VALUES (?, ?, 'update', ?, ?, ?, ?, 0, ?)`
      ).bind(
        opIdValueUpd,
        table,
        payloadUpdate,
        client_id ?? null,
        client_op_id ?? null,
        Date.now(),
        String(id)
      )
    );
  }

  await env.DB.batch(stmtsUpd);

  const result = await env.DB.prepare(`SELECT * FROM ${table} WHERE id = ?`)
    .bind(id)
    .first();

  return json(result || {});
}

// ─── DELETE ─────────────────────────────────────────────────────────────
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ table: string }> }
) {
  const { table } = await params;
  if (!Tables.includes(table)) return err("Missing or invalid table");

  const env = getEnv();
  const body = (await request.json().catch(() => null)) as {
    id?: unknown;
    client_id?: string;
    client_op_id?: string;
  } | null;

  let id = body?.id;
  const client_id = body?.client_id;
  const client_op_id = body?.client_op_id;
  if (!client_id || !client_op_id)
    return err("Missing client_id or client_op_id");

  if (id === undefined) {
    const url = new URL(request.url);
    const idParam = url.searchParams.get("id");
    if (idParam !== null) id = Number(idParam);
  }

  if (id === undefined || id === null)
    return err("Missing or invalid id");

  const stmtsDel: D1PreparedStatement[] = [
    env.DB.prepare(`DELETE FROM ${table} WHERE id = ?`).bind(id),
  ];
  const payloadDelete = JSON.stringify({ action: "delete", id });
  const { results: opsInfoDel } = await env.DB.prepare(`PRAGMA table_info(operations)`).all();
  const opsIdColDel = (opsInfoDel || []).find((r: any) => r.name === "id");
  const opIdValueDel =
    opsIdColDel && String(opsIdColDel.type || "").toUpperCase() === "INTEGER" && Number(opsIdColDel.pk) === 1
      ? null
      : crypto.randomUUID();

  stmtsDel.push(
    env.DB.prepare(
      `INSERT INTO operations (id, entity, op_type, payload, client_id, client_op_id, created_at, undone, instance_id) VALUES (?, ?, 'delete', ?, ?, ?, ?, 0, ?)`
    ).bind(
      opIdValueDel,
      table,
      payloadDelete,
      client_id ?? null,
      client_op_id ?? null,
      Date.now(),
      String(id)
    )
  );
  await env.DB.batch(stmtsDel);

  return json({ success: true });
}

// ─── Validation helpers ─────────────────────────────────────────────────

const checkType = (
  val: unknown,
  expected: string | string[] | null
): boolean => {
  if (expected === null) return val === null;
  if (Array.isArray(expected)) return expected.includes(val as string);
  switch (expected) {
    case "number":
      return typeof val === "number";
    case "string":
      return typeof val === "string";
    case "string|null":
      return typeof val === "string" || val === null;
    case "number|null":
      return typeof val === "number" || val === null;
    case "number|string":
      return typeof val === "number" || typeof val === "string";
    case "object":
      return typeof val === "object" && val !== null;
    default:
      return false;
  }
};

function validate(
  tableName: string,
  obj: Record<string, unknown>
): { ok: boolean; error?: string } {
  const keys = Object.keys(obj);
  if (keys.length === 0) return { ok: false, error: "No fields provided" };

  if (tableName === "authors") {
    const allowed: Record<string, string> = {
      id: "string",
      name: "string",
      scid: "string|null",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!allowed[k]) return { ok: false, error: `Unexpected field for authors: ${k}` };
      if (!checkType(obj[k], allowed[k]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  if (tableName === "papers") {
    const allowed: Record<string, string | null> = {
      id: "string",
      title: "string",
      year: "number|null",
      citationCount: "number",
      referenceCount: "number",
      doi: "string|null",
      arxivId: "string|null",
      aclId: "string|null",
      dblpId: "string|null",
      scid: "string",
      authors: "object",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(allowed, k))
        return { ok: false, error: `Unexpected field for papers: ${k}` };
      if (!checkType(obj[k], allowed[k as keyof typeof allowed]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  if (tableName === "blocks") {
    const allowed: Record<string, string | null> = {
      id: "string",
      paper_id: "string",
      content: "object",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(allowed, k))
        return { ok: false, error: `Unexpected field for blocks: ${k}` };
      if (!checkType(obj[k], allowed[k as keyof typeof allowed]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  return { ok: false, error: "Unknown table" };
}

function validatePartial(
  tableName: string,
  obj: Record<string, unknown>
): { ok: boolean; error?: string } {
  const keys = Object.keys(obj).filter((k) => k !== "id");
  if (keys.length === 0) return { ok: false, error: "No fields to update" };

  if (tableName === "authors") {
    const allowed: Record<string, string> = {
      id: "string",
      name: "string",
      scid: "string|null",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!allowed[k]) return { ok: false, error: `Unexpected field for authors: ${k}` };
      if (!checkType(obj[k], allowed[k]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  if (tableName === "papers") {
    const allowed: Record<string, string | null> = {
      id: "string",
      title: "string",
      year: "number|null",
      citationCount: "number",
      referenceCount: "number",
      doi: "string|null",
      arxivId: "string|null",
      aclId: "string|null",
      dblpId: "string|null",
      scid: "string",
      authors: "object",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(allowed, k))
        return { ok: false, error: `Unexpected field for papers: ${k}` };
      if (!checkType(obj[k], allowed[k as keyof typeof allowed]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  if (tableName === "blocks") {
    const allowed: Record<string, string | null> = {
      id: "string",
      paper_id: "string",
      content: "object",
      created_at: "number|string",
      updated_at: "number|string",
    };
    for (const k of keys) {
      if (!Object.prototype.hasOwnProperty.call(allowed, k))
        return { ok: false, error: `Unexpected field for blocks: ${k}` };
      if (!checkType(obj[k], allowed[k as keyof typeof allowed]))
        return { ok: false, error: `Invalid type for ${k}` };
    }
    return { ok: true };
  }

  return { ok: false, error: "Unknown table" };
}
