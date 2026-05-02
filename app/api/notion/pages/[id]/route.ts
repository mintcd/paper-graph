import { getEnv } from '@/utils/env';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const env = getEnv();
  // Try papers then authors
  let row = await env.DB.prepare(`SELECT * FROM papers WHERE id = ?`).bind(id).first();
  if (row) return json(row);
  row = await env.DB.prepare(`SELECT * FROM authors WHERE id = ?`).bind(id).first();
  if (row) return json(row);
  return json({ error: 'Not found' }, 404);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const env = getEnv();
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  if (!body || typeof body !== 'object') return json({ error: 'Invalid body' }, 400);

  const keys = Object.keys(body);
  if (keys.length === 0) return json({ error: 'No fields' }, 400);

  const setClauses = keys.map((k) => `${k} = ?`);
  const binds = keys.map((k) => (typeof body[k] === 'object' ? JSON.stringify(body[k]) : body[k]));
  const sql = `UPDATE papers SET ${setClauses.join(', ')} WHERE id = ?`;
  await env.DB.prepare(sql).bind(...binds, id).run();
  let row = await env.DB.prepare(`SELECT * FROM papers WHERE id = ?`).bind(id).first();
  if (row) return json(row);

  // try authors table if papers didn't match
  await env.DB.prepare(`UPDATE authors SET ${setClauses.join(', ')} WHERE id = ?`).bind(...binds, id).run();
  row = await env.DB.prepare(`SELECT * FROM authors WHERE id = ?`).bind(id).first();
  if (row) return json(row);

  return json({ error: 'Not found' }, 404);
}
