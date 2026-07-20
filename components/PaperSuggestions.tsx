import { RefObject, useMemo, useState } from 'react'
import PaperCard from './PaperCard';
import { CloseIcon } from './icons';

export default function PaperSuggestions({ suggestions, ref, onClose }: {
  suggestions: {
    references: RelatedPaper[],
    citations: RelatedPaper[],
  },
  ref: RefObject<HTMLDivElement | null>
  onClose: () => void
}) {
  const [visibleReferenceCount, setVisibleReferenceCount] = useState(10);
  const [visibleCitationCount, setVisibleCitationCount] = useState(10);
  const references = useMemo(
    () => [...(suggestions.references ?? [])].sort((a, b) => b.citationCount - a.citationCount),
    [suggestions.references]
  );
  const citations = useMemo(
    () => [...(suggestions.citations ?? [])].sort((a, b) => b.citationCount - a.citationCount),
    [suggestions.citations]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
      <div
        className="paper-suggestion max-h-[82vh] w-full max-w-4xl overflow-hidden border border-slate-200 bg-white shadow-xl"
        ref={ref}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-950">Related papers</h2>
            <div className="text-xs text-slate-500">
              {references.length} references · {citations.length} citations
            </div>
          </div>
          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
            onClick={onClose}
            aria-label="Close"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <div className="max-h-[calc(82vh-57px)] overflow-y-auto p-4">
          <section className="mb-6">
          <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">References</h3>
          {references.length === 0 ? (
            <p className="border border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">No references found.</p>
          ) : (
            <>
              <div className="divide-y divide-slate-200 border border-slate-200">
                {references
                .slice(0, visibleReferenceCount)
                .map((paper) => (
                  <PaperCard key={(paper as any).openalexid ?? (paper as any).scid} paper={paper} />
                ))}
              </div>
              {visibleReferenceCount < references.length && (
                <button
                  className="mt-3 border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                  onClick={() => setVisibleReferenceCount(c => c + 10)}
                >
                  Show more
                </button>
              )}
            </>
          )}
          </section>

          <section>
          <h3 className="mb-2 text-xs font-semibold uppercase text-slate-500">Citations</h3>
          {citations.length === 0 ? (
            <p className="border border-slate-200 bg-slate-50 px-4 py-5 text-sm text-slate-500">No citations found.</p>
          ) : (
            <>
              <div className="divide-y divide-slate-200 border border-slate-200">
                {citations
                .slice(0, visibleCitationCount)
                .map((paper) => (
                  <PaperCard key={(paper as any).openalexid ?? (paper as any).scid} paper={paper} />
                ))}
              </div>
              {visibleCitationCount < citations.length && (
                <button
                  className="mt-3 border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
                  onClick={() => setVisibleCitationCount(c => c + 10)}
                >
                  Show more
                </button>
              )}
            </>
          )}
          </section>
        </div>
      </div>
    </div>
  )
}

