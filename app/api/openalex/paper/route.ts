import {
  fetchOpenAlexJson,
  normalizeOpenAlexWorkId,
  reformatPaper,
} from '../../../../utils/openAlex';

const RELATED_LIMIT = 20;
const CACHE_TTL_MS = 10 * 60 * 1000;
const CORE_WORK_FIELDS = [
  'id',
  'doi',
  'display_name',
  'title',
  'publication_year',
  'authorships',
  'abstract_inverted_index',
  'referenced_works',
  'referenced_works_count',
  'cited_by_count',
  'best_oa_location',
].join(',');
const RELATED_WORK_FIELDS = [
  'id',
  'doi',
  'display_name',
  'title',
  'publication_year',
  'authorships',
  'referenced_works_count',
  'cited_by_count',
  'best_oa_location',
].join(',');

type CacheEntry = {
  expiresAt: number;
  value: unknown;
};

const responseCache = new Map<string, CacheEntry>();

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function err(message: string, status = 400) {
  return json({ error: message }, status);
}

async function fetchWorksByOpenAlexIds(ids: string[]): Promise<RelatedPaper[]> {
  const normalizedIds = ids
    .map(normalizeOpenAlexWorkId)
    .filter(Boolean)
    .slice(0, RELATED_LIMIT);

  if (normalizedIds.length === 0) return [];

  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', `ids.openalex:${normalizedIds.join('|')}`);
  url.searchParams.set('per_page', String(Math.min(normalizedIds.length, RELATED_LIMIT)));
  url.searchParams.set('select', RELATED_WORK_FIELDS);

  const data = await fetchOpenAlexJson(url);
  return ((data?.results ?? []) as unknown[]).map((work) => reformatPaper(work));
}

async function fetchCitingWorks(openalexId: string): Promise<RelatedPaper[]> {
  const url = new URL('https://api.openalex.org/works');
  url.searchParams.set('filter', `cites:${openalexId}`);
  url.searchParams.set('sort', '-cited_by_count');
  url.searchParams.set('per_page', String(RELATED_LIMIT));
  url.searchParams.set('select', RELATED_WORK_FIELDS);

  const data = await fetchOpenAlexJson(url);
  return ((data?.results ?? []) as unknown[]).map((work) => reformatPaper(work));
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const openalexId = normalizeOpenAlexWorkId(url.searchParams.get('id') ?? '');
  if (!openalexId) return err('Missing OpenAlex work id');
  const includeRelated = url.searchParams.get('includeRelated') === 'true';
  const cacheKey = `${openalexId}:${includeRelated ? 'related' : 'core'}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return json(cached.value);

  const apiUrl = new URL(`https://api.openalex.org/works/${openalexId}`);
  apiUrl.searchParams.set('select', CORE_WORK_FIELDS);

  let work = await fetchOpenAlexJson(apiUrl);
  if (!work) {
    // fallback: try search by openalex id filter
    const searchUrl = new URL('https://api.openalex.org/works');
    searchUrl.searchParams.set('filter', `ids.openalex:${openalexId}`);
    searchUrl.searchParams.set('per_page', '1');
    searchUrl.searchParams.set('select', CORE_WORK_FIELDS);
    const data2 = await fetchOpenAlexJson(searchUrl);
    if (!data2) return err('Paper not found', 404);
    work = (data2.results && data2.results[0]) || null;
    if (!work) return err('Paper not found', 404);
  }

  const paper = reformatPaper(work);
  if (!includeRelated) {
    responseCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      value: paper,
    });
    return json(paper);
  }

  const [references, citations] = await Promise.all([
    fetchWorksByOpenAlexIds(paper.referenced_ids),
    fetchCitingWorks(paper.openalexid),
  ]);
  const payload = { ...paper, references, citations };
  responseCache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: payload,
  });

  return json(payload);
}
