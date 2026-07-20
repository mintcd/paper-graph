"use client";
import { useEffect, useState } from "react";
import { OpenIcon } from "./icons";
import { getOpenUrl, fetchAuthorsForPaper } from "../utils/utils";

export default function PaperCard({ paper }: { paper: RelatedPaper }) {
  const [fetchedAuthors, setFetchedAuthors] = useState<Author[] | null>(
    (paper as any).authors ?? null
  );

  useEffect(() => {
    if ((paper as any).authors === undefined && (paper as any).id) {
      fetchAuthorsForPaper((paper as any).id)
        .then((a) => setFetchedAuthors(a))
        .catch(() => setFetchedAuthors([]));
    }
  }, [paper]);

  const authorsToShow = (paper as any).authors ?? fetchedAuthors ?? [];
  const authors = authorsToShow.map((author: any) => author.name).filter(Boolean).join(', ');

  return (
    <div className="bg-white px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium leading-snug text-slate-950">
            {paper.title || 'Untitled paper'}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
            {authors && <span>{authors}</span>}
            {(paper as any).year && <span>{(paper as any).year}</span>}
            {typeof paper.citationCount === 'number' && (
              <span>{paper.citationCount.toLocaleString()} citations</span>
            )}
          </div>
        </div>
        <button
          type="button"
          className="flex h-8 w-8 shrink-0 items-center justify-center border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
          onClick={(e) => {
            e.stopPropagation();
            const url = getOpenUrl(paper as any);
            if (url) window.open(url, '_blank');
          }}
          aria-label="Open paper"
        >
          <OpenIcon size={17} />
        </button>
      </div>
    </div>
  )
}
