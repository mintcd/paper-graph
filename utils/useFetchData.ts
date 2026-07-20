import { useMemo } from "react";
import type { Row } from "@/app/sync/sync.generated";
import { useSyncRows } from "../core/persistence";

export function useFetchData() {
  const papers = useSyncRows("papers");
  const authors = useSyncRows("authors");
  const authorships = useSyncRows("authorships");
  const references = useSyncRows("references");

  const data = useMemo<GraphData>(() => {
    const authorById = new Map(
      (authors.data ?? []).map((author) => [
        author.id,
        normalizeAuthorRow(author),
      ]),
    );
    const authorIdsByPaper = new Map<string, string[]>();
    const referenceIdsByPaper = new Map<string, string[]>();

    for (const authorship of authorships.data ?? []) {
      const ids = authorIdsByPaper.get(authorship.paper_id) ?? [];
      ids.push(authorship.author_id);
      authorIdsByPaper.set(authorship.paper_id, ids);
    }

    for (const reference of references.data ?? []) {
      const ids = referenceIdsByPaper.get(reference.from_id) ?? [];
      ids.push(reference.to_id);
      referenceIdsByPaper.set(reference.from_id, ids);
    }

    const nodes = (papers.data ?? []).map((paper) => {
      const paperAuthors = (authorIdsByPaper.get(paper.id) ?? [])
        .map((id) => authorById.get(id))
        .filter((author): author is Author => author !== undefined);

      return normalizePaperRow(
        paper,
        paperAuthors,
        referenceIdsByPaper.get(paper.id) ?? [],
      );
    });

    const nodeIds = new Set(nodes.map((node) => node.id));
    const links = (references.data ?? [])
      .filter((reference) => nodeIds.has(reference.from_id) && nodeIds.has(reference.to_id))
      .map((reference) => ({
        source: reference.from_id,
        target: reference.to_id,
      }));

    return { nodes, links };
  }, [authors.data, authorships.data, papers.data, references.data]);

  return {
    data,
    loading: papers.loading || authors.loading || authorships.loading || references.loading,
    error: papers.error || authors.error || authorships.error || references.error,
  };
}

function normalizePaperRow(
  row: Row<"papers">,
  authors: Author[],
  referencedIds: string[],
): GraphNode {
  const openalexid = stringValue(row.openalexid) || stringValue((row as any).scid) || row.id;

  return {
    id: row.id,
    openalexid,
    doi: stringOrNull(row.doi),
    title: stringValue(row.title),
    year: numberOrNull(row.year),
    date: numberOrNull(row.year),
    authors,
    abstract: stringOrNull(row.abstract),
    referenceCount: numberValue(row.referenceCount),
    citationCount: numberValue(row.citationCount),
    referenced_ids: referencedIds,
    pdf_url: null,
  };
}

function normalizeAuthorRow(row: Row<"authors">): Author {
  return {
    id: row.id,
    openalexid: stringOrNull((row as any).scid) ?? row.id,
    name: stringValue(row.name) || "Unknown author",
    orcid: null,
  };
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function stringOrNull(value: unknown): string | null {
  const text = stringValue(value).trim();
  return text || null;
}

function numberValue(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}
