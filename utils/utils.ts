import type { Row, TableName } from "@/app/sync/sync.generated";
import {
  getCurrentSyncRuntime,
  type AppSyncRuntime,
} from "../core/persistence";

type FetchPaperOptions = {
  includeRelated?: boolean;
};

type SyncTable = Extract<TableName, "authors" | "papers" | "authorships" | "references">;

async function responseError(response: Response, context: string): Promise<Error> {
  let detail = "";
  try {
    const payload = await response.clone().json();
    detail = payload?.error || payload?.message || JSON.stringify(payload);
  } catch {
    try {
      detail = await response.text();
    } catch {
      detail = "";
    }
  }

  return new Error(`${context}: ${response.status}${detail ? ` ${detail}` : ""}`);
}

async function readJsonOrThrow<T>(response: Response, context: string): Promise<T> {
  if (!response.ok) throw await responseError(response, context);
  return response.json() as Promise<T>;
}

function getWritableRuntime(): AppSyncRuntime {
  const runtime = getCurrentSyncRuntime();
  if (!runtime.ready) {
    throw new Error("Local sync database is still opening. Try again in a moment.");
  }
  return runtime;
}

function flushSync(label: string, runtime: AppSyncRuntime): void {
  void runtime.sync().catch((error: unknown) => {
    console.error(`Failed to sync ${label}`, error);
  });
}

function normalizeExternalId(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const id = String(value)
    .trim()
    .replace(/^https:\/\/openalex\.org\//i, "")
    .split("/")
    .pop()
    ?.trim();
  return id || null;
}

function nullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text || null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numberOrZero(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

function newId(prefix = "row"): string {
  const id =
    globalThis.crypto?.randomUUID?.()
    ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
  return `${prefix}_${id}`;
}

export async function searchOpenAlexPapers(query: string) {
  const res = await fetch(
    `/api/openalex/completion?q=${encodeURIComponent(query)}`
  );

  if (!res.ok) {
    console.error(await responseError(res, "OpenAlex search error"));
    return [];
  }

  const data = await res.json();
  if (!Array.isArray(data)) return [];
  return data
    .map((p: any) => {
      const openalexid = normalizeExternalId(p.openalexid ?? p.id);
      if (!openalexid) return null;

      const authors = (p.authors || []).map((a: any) => a.name).filter(Boolean);
      const authorsYear = `${authors.slice(0, 3).join(", ")}${p.year ? ` (${p.year})` : ""}`;
      return {
        openalexid,
        title: p.title || "",
        authorsYear,
      };
    })
    .filter((suggestion): suggestion is {
      openalexid: string;
      title: string;
      authorsYear: string;
    } => suggestion !== null);
}

export async function fetchOpenAlexPaper(
  id: string,
  options: FetchPaperOptions = {}
): Promise<Paper> {
  const params = new URLSearchParams({ id });
  if (options.includeRelated) params.set("includeRelated", "true");

  const res = await fetch(`/api/openalex/paper?${params.toString()}`);
  const data = await readJsonOrThrow<Paper | Paper[]>(res, "Failed to fetch paper from OpenAlex");
  const paper = Array.isArray(data) ? data[0] : data;
  if (!paper) throw new Error("OpenAlex returned no paper data");
  return paper;
}

function paperRowToPaper(
  row: Row<"papers">,
  authors: Author[] = [],
  referencedIds: string[] = [],
): Paper {
  const openalexid = stringValue(row.openalexid) || stringValue((row as any).scid) || row.id;

  return {
    id: row.id,
    openalexid,
    doi: nullableString(row.doi),
    title: stringValue(row.title),
    year: numberOrNull(row.year),
    date: numberOrNull(row.year),
    authors,
    abstract: nullableString(row.abstract),
    referenceCount: numberOrZero(row.referenceCount),
    citationCount: numberOrZero(row.citationCount),
    referenced_ids: referencedIds,
    pdf_url: null,
  };
}

function authorRowToAuthor(row: Row<"authors">): Author {
  return {
    id: row.id,
    openalexid: nullableString((row as any).scid) ?? row.id,
    name: stringValue(row.name) || "Unknown author",
    orcid: null,
  };
}

function rowMatchesOpenAlexId(row: Record<string, unknown>, openalexid: string): boolean {
  return row.id === openalexid
    || row.openalexid === openalexid
    || row.scid === openalexid;
}

function referenceIdsForPaper(paper: Paper): string[] {
  const referencedIds = ((paper as any).referenced_ids ?? [])
    .map(normalizeExternalId)
    .filter(Boolean) as string[];
  const fullReferenceIds = ((paper as any).references ?? [])
    .map((reference: any) => normalizeExternalId(reference?.openalexid ?? reference?.id ?? reference))
    .filter(Boolean) as string[];

  return Array.from(new Set([...referencedIds, ...fullReferenceIds]));
}

function buildAuthorRow(author: Author): Row<"authors"> {
  const openalexid = normalizeExternalId((author as any).openalexid ?? (author as any).scid ?? author.id);
  const id = openalexid ?? normalizeExternalId(author.id) ?? newId("author");
  const now = nowSeconds();

  return {
    id,
    name: author.name || "Unknown author",
    scid: openalexid,
    created_at: now,
    updated_at: now,
  } as unknown as Row<"authors">;
}

function buildPaperRow(paper: Paper, openalexid: string): Row<"papers"> {
  const now = nowSeconds();

  return {
    id: openalexid,
    title: String((paper as any).title || "Untitled paper"),
    year: numberOrNull((paper as any).year),
    citationCount: numberOrZero((paper as any).citationCount),
    referenceCount: numberOrZero((paper as any).referenceCount),
    doi: nullableString((paper as any).doi),
    scid: openalexid,
    openalexid,
    abstract: nullableString((paper as any).abstract),
    created_at: now,
    updated_at: now,
  } as unknown as Row<"papers">;
}

function buildAuthorshipRow(authorId: string, paperId: string): Row<"authorships"> {
  const now = nowSeconds();
  return {
    id: `${authorId}_${paperId}`,
    author_id: authorId,
    paper_id: paperId,
    created_at: now,
    updated_at: now,
  } as Row<"authorships">;
}

function buildReferenceRow(fromId: string, toId: string): Row<"references"> {
  const now = nowSeconds();
  return {
    id: `${fromId}_${toId}`,
    from_id: fromId,
    to_id: toId,
    created_at: now,
    updated_at: now,
  } as Row<"references">;
}

function tableRows<Table extends SyncTable>(
  runtime: AppSyncRuntime,
  table: Table,
): Row<Table>[] {
  return [...runtime.db.table(table).all()];
}

export async function getPaperById(id: string) {
  const runtime = getWritableRuntime();
  const row = runtime.db.table("papers").get({ id });
  return row
    ? paperRowToPaper(row, await fetchAuthorsForPaper(row.id), referenceIdsForStoredPaper(row.id, runtime))
    : null;
}

export async function fetchAuthorsForPaper(paperId: string): Promise<Author[]> {
  const runtime = getWritableRuntime();
  const authors = new Map(
    tableRows(runtime, "authors").map((author) => [author.id, authorRowToAuthor(author)]),
  );

  return tableRows(runtime, "authorships")
    .filter((authorship) => authorship.paper_id === paperId)
    .map((authorship) => authors.get(authorship.author_id))
    .filter((author): author is Author => author !== undefined);
}

export async function addPaper(paper: Paper) {
  const runtime = getWritableRuntime();
  const openalexid = normalizeExternalId((paper as any).openalexid ?? (paper as any).scid ?? paper.id);
  if (!openalexid) throw new Error("Cannot add paper without an OpenAlex id");

  const referenceIds = referenceIdsForPaper(paper);
  const existing = tableRows(runtime, "papers")
    .find((row) => rowMatchesOpenAlexId(row as any, openalexid));
  if (existing) {
    return paperRowToPaper(
      existing,
      await fetchAuthorsForPaper(existing.id),
      referenceIdsForStoredPaper(existing.id, runtime),
    );
  }

  const authors = paper.authors ?? [];
  const authorRows: Row<"authors">[] = [];
  const authorTable = runtime.db.table("authors");

  for (const author of authors) {
    const authorRow = buildAuthorRow(author);
    const stored = tableRows(runtime, "authors")
      .find((row) => row.id === authorRow.id || rowMatchesOpenAlexId(row as any, authorRow.id));
    const row = stored ?? authorRow;
    if (!stored) await authorTable.put(row);
    authorRows.push(row);
  }

  const paperRow = buildPaperRow(paper, openalexid);
  await runtime.db.table("papers").put(paperRow);

  for (const authorRow of authorRows) {
    await runtime.db.table("authorships").put(buildAuthorshipRow(authorRow.id, paperRow.id));
  }

  for (const toId of referenceIds) {
    if (toId !== paperRow.id) {
      await runtime.db.table("references").put(buildReferenceRow(paperRow.id, toId));
    }
  }

  flushSync("added paper", runtime);
  return paperRowToPaper(paperRow, authorRows.map(authorRowToAuthor), referenceIds);
}

function referenceIdsForStoredPaper(paperId: string, runtime: AppSyncRuntime): string[] {
  return tableRows(runtime, "references")
    .filter((reference) => reference.from_id === paperId)
    .map((reference) => reference.to_id);
}

export function getOpenUrl(paper: Paper): string | null {
  if (paper.doi) {
    return `https://doi.org/${paper.doi}`;
  }

  const openalexid = normalizeExternalId((paper as any).openalexid ?? (paper as any).scid ?? paper.id);
  return openalexid ? `https://openalex.org/${openalexid}` : null;
}

export function getPdf(paper: Paper): string | null {
  if (paper.doi) {
    return `https://dl.acm.org/doi/pdf/${paper.doi}`;
  }
  return null;
}
