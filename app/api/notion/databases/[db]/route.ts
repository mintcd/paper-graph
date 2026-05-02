import { getEnv } from '@/utils/env';

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET(request: Request, { params }: { params: Promise<{ db: string }> }) {
  const { db } = await params;
  const env = getEnv();
  const { results } = await env.DB.prepare(`PRAGMA table_info(${db})`).all();
  return json(results || []);
}

export async function POST(request: Request, { params }: { params: Promise<{ db: string }> }) {
  const { db } = await params;
  const env = getEnv();
  const url = new URL(request.url);
  const action = url.searchParams.get('action') || 'get';
  const body = (await request.json().catch(() => ({}))) as any;

  if (action === 'get') {
    // Support a simple filter shape used by the frontend: { filter: { property: 'scid', rich_text: { equals: scid } } }
    const filter = body?.filter;
    if (filter && filter.property === 'scid' && filter.rich_text?.equals) {
      const scid = filter.rich_text.equals;
      const { results } = await env.DB.prepare(`SELECT * FROM ${db} WHERE scid = ?`).bind(scid).all();
      return json(results || []);
    }

    // Generic select with optional where clause on provided fields
    // If the body supplies a raw filter object, try to convert simple equalities
    if (body && typeof body === 'object' && Object.keys(body).length) {
      const keys = Object.keys(body);
      const where: string[] = [];
      const binds: unknown[] = [];
      for (const k of keys) {
        where.push(`${k} = ?`);
        binds.push(body[k]);
      }
      const sql = `SELECT * FROM ${db}` + (where.length ? ` WHERE ${where.join(' AND ')}` : '');
      const { results } = await env.DB.prepare(sql).bind(...binds).all();
      return json(results || []);
    }

    const { results } = await env.DB.prepare(`SELECT * FROM ${db}`).all();
    return json(results || []);
  }

  if (action === 'add') {
    const data = body || {};
    const id = data.id ?? crypto.randomUUID();
    data.id = id;
    const cols = Object.keys(data);
    const placeholders = cols.map(() => '?').join(', ');
    const sql = `INSERT INTO ${db} (${cols.join(',')}) VALUES (${placeholders})`;
    const binds = cols.map((c) => (typeof data[c] === 'object' ? JSON.stringify(data[c]) : data[c]));
    await env.DB.prepare(sql).bind(...binds).run();
    const row = await env.DB.prepare(`SELECT * FROM ${db} WHERE id = ?`).bind(id).first();
    return json(row || {}, 201);
  }

  return json({ error: 'Unsupported action' }, 400);
}
