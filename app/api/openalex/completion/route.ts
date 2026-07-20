import { fetchOpenAlexJson, reformatPaper } from '../../../../utils/openAlex';

const CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_FIELDS = [
  'id',
  'doi',
  'display_name',
  'title',
  'publication_year',
  'authorships',
  'cited_by_count',
  'referenced_works_count',
].join(',');

type CacheEntry = {
  expiresAt: number;
  value: Paper[];
};

const searchCache = new Map<string, CacheEntry>();

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const q = (url.searchParams.get('q') || '').trim();
  if (!q) return json([]);

  const cacheKey = q.toLocaleLowerCase();
  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return json(cached.value);

  const apiUrl = new URL('https://api.openalex.org/works');
  apiUrl.searchParams.set('search', q);
  apiUrl.searchParams.set('per_page', '15');
  apiUrl.searchParams.set('select', SEARCH_FIELDS);
  const data = await fetchOpenAlexJson<{ results?: unknown[] }>(apiUrl);
  if (!data) return json([], 502);

  const results = (data.results || []).map((w: any) => reformatPaper(w));
  searchCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: results,
  });

  return json(results);
}
