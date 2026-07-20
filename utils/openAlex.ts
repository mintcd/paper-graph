const OPENALEX_WORK_URL_PREFIX = 'https://openalex.org/';
const DOI_URL_PREFIX = 'https://doi.org/';
const OPENALEX_TIMEOUT_MS = 30_000;
const OPENALEX_RETRY_DELAYS_MS = [1_000, 2_000, 4_000];

function shortOpenAlexId(value: unknown): string {
	if (!value) return '';
	return String(value).trim().replace(OPENALEX_WORK_URL_PREFIX, '').split('/').pop() ?? '';
}

function normalizeDoi(value: unknown): string | null {
	if (!value) return null;
	const doi = String(value).trim().replace(/^doi:/i, '');
	if (!doi) return null;
	return doi.toLowerCase().startsWith(DOI_URL_PREFIX)
		? doi.slice(DOI_URL_PREFIX.length)
		: doi;
}

function reconstructAbstract(invIdx: any): string | null {
	if (!invIdx || typeof invIdx !== 'object') return null;
	const positions: [number, string][] = [];
	for (const token of Object.keys(invIdx)) {
		const posList = invIdx[token];
		if (Array.isArray(posList)) {
			for (const pos of posList) positions.push([pos, token]);
		}
	}
	if (positions.length === 0) return null;
	positions.sort((a, b) => a[0] - b[0]);
	const words: string[] = [];
	for (const [pos, token] of positions) {
		while (words.length < pos) words.push('');
		words[pos] = token;
	}
	return words.join(' ').replace(/\s+/g, ' ').trim();
}

export function reformatPaper(raw: any): Paper {
	if (!raw) throw new Error('No paper provided to reformatPaper');

	const openalexid = shortOpenAlexId(raw.openalexid ?? raw.ids?.openalex ?? raw.id);
	const rawId = raw.id ? String(raw.id) : '';
	const id = rawId && !rawId.startsWith('http') ? rawId : openalexid;
	const doi = normalizeDoi(raw.doi ?? raw.ids?.doi);

	const title = raw.display_name || raw.title || '';
	const year = raw.publication_year ?? raw.year ?? null;
	const date = year;

	let authors: Author[] = [];
	if (Array.isArray(raw.authors) && raw.authors.length > 0) {
		authors = raw.authors.map((a: any) => ({
			id: a.id || shortOpenAlexId(a.openalexid ?? a.id) || (a.name || ''),
			openalexid: shortOpenAlexId(a.openalexid ?? a.id),
			name: a.name || a.display_name || '',
			orcid: a.orcid ?? null,
		}));
	} else if (Array.isArray(raw.authorships) && raw.authorships.length > 0) {
		authors = raw.authorships.map((a: any) => ({
			id: shortOpenAlexId(a.author?.id) || a.author?.display_name || crypto.randomUUID(),
			openalexid: shortOpenAlexId(a.author?.id),
			name: (a.author && a.author.display_name) || '',
			orcid: (a.author && a.author.orcid) || null,
		}));
	}

	const abstract = reconstructAbstract(raw.abstract_inverted_index) || raw.abstract || null;

	const referencedIds = raw.referenced_works || raw.referenced_ids || [];
	const referenceCount = raw.referenced_works_count ?? raw.referenceCount ?? referencedIds.length ?? 0;
	const citationCount = raw.cited_by_count ?? raw.citationCount ?? 0;
	const referenced_ids = referencedIds.map(shortOpenAlexId).filter(Boolean);
	const pdf_url = (raw.best_oa_location && raw.best_oa_location.pdf_url) || raw.pdf_url || null;

	return {
		id,
		openalexid,
		doi,
		title,
		year,
		date,
		authors,
		abstract,
		referenceCount,
		citationCount,
		referenced_ids,
		pdf_url,
	} as Paper;
}

export function withOpenAlexApiKey(url: URL): URL {
	const key = process.env.OPENALEX_APIKEY;
	if (key) url.searchParams.set('api_key', key);
	const mailto = process.env.OPENALEX_MAILTO;
	if (mailto) url.searchParams.set('mailto', mailto);
	return url;
}

export function normalizeOpenAlexWorkId(value: string): string {
	return shortOpenAlexId(value);
}

export async function fetchOpenAlexJson<T = any>(url: URL): Promise<T | null> {
	withOpenAlexApiKey(url);

	for (let attempt = 0; attempt <= OPENALEX_RETRY_DELAYS_MS.length; attempt += 1) {
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), OPENALEX_TIMEOUT_MS);

		try {
			const response = await fetch(url.toString(), {
				headers: { Accept: 'application/json' },
				signal: controller.signal,
			});

			if (response.ok) return response.json() as Promise<T>;

			if (!shouldRetryOpenAlex(response.status) || attempt === OPENALEX_RETRY_DELAYS_MS.length) {
				console.error(`OpenAlex request failed: ${response.status} ${url.pathname}`);
				return null;
			}
		} catch (error) {
			if (attempt === OPENALEX_RETRY_DELAYS_MS.length) {
				console.error('OpenAlex request failed', error);
				return null;
			}
		} finally {
			clearTimeout(timeoutId);
		}

		await sleep(OPENALEX_RETRY_DELAYS_MS[attempt]);
	}

	return null;
}

function shouldRetryOpenAlex(status: number): boolean {
	return status === 429 || status >= 500;
}

function sleep(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}
