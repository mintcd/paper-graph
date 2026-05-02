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
  const row = await env.DB.prepare(`SELECT * FROM blocks WHERE id = ?`).bind(id).first();
  if (!row) return json({ error: 'Not found' }, 404);
  try {
    // try parse content as JSON
    const parsed = JSON.parse(row.content);
    return json(parsed);
  } catch (e) {
    return json({ content: row.content });
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const env = getEnv();
  const body = (await request.json().catch(() => ({}))) as { content?: unknown };
  const content = body?.content ?? null;
  if (content === null) return json({ error: 'Missing content' }, 400);

  // Upsert: try update, otherwise insert
  await env.DB.prepare(`INSERT OR REPLACE INTO blocks (id, content, updated_at, created_at) VALUES (?, ?, strftime('%s','now'), strftime('%s','now'))`).bind(
    id,
    typeof content === 'object' ? JSON.stringify(content) : String(content)
  ).run();

  return json({ id, content }, 201);
}
