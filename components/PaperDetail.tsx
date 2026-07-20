import { LightbulbIcon, OpenIcon } from "./icons";
import { useEffect, useRef, useState } from "react";
import { fetchOpenAlexPaper, getOpenUrl, getPaperById, fetchAuthorsForPaper } from "../utils/utils";
import { useClickOutside } from "../hooks";
import PaperSuggestions from "./PaperSuggestions";
import Loading from "./Loading";


export default function PaperDetail({ paper }: { paper: Paper }) {
  const [abstractLoading, setAbstractLoading] = useState(false)

  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [suggestionLoading, setSuggestionLoading] = useState(false);
  const [fetchedAuthors, setFetchedAuthors] = useState<Author[] | null>(null);
  const suggestionRef = useRef<HTMLDivElement>(null);
  useClickOutside(suggestionRef, () => setSuggestionsOpen(false))
  const authors = (paper as any).authors ?? fetchedAuthors ?? [];

  useEffect(() => {
    async function fetchPaper() {
      if ((paper as any).abstract === undefined) {
        setAbstractLoading(true)
        await getPaperById(paper.id).then(page => {
          (paper as any).abstract = page?.abstract ?? null;
        }).catch(() => {
          (paper as any).abstract = null;
        });
        setAbstractLoading(false)
      }
    }
    fetchPaper()
  }, [paper])

  useEffect(() => {
    if ((paper as any).authors === undefined && paper.id) {
      fetchAuthorsForPaper(paper.id)
        .then((a) => setFetchedAuthors(a))
        .catch(() => setFetchedAuthors([]));
    }
  }, [paper]);

  async function handleSuggest() {
    setSuggestionLoading(true);
    try {
      if ((paper as any).relatedPapers === undefined) {
        const paperData = await fetchOpenAlexPaper(
          (paper as any).openalexid ?? (paper as any).scid,
          { includeRelated: true }
        );
        const newEntry = {
          references: (paperData as any).references ?? [],
          citations: (paperData as any).citations ?? [],
        };
        (paper as any).relatedPapers = newEntry;
      }

      setSuggestionsOpen(true);
    } catch (error) {
      console.error('Failed to fetch related papers', error);
    } finally {
      setSuggestionLoading(false);
    }
  }

  return (
    <div className="paper-detail min-h-0 flex-1 overflow-auto bg-white">
      <div className="border-b border-slate-200 px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <h1 className="text-base font-semibold leading-snug text-slate-950">
            {paper.title || 'Untitled paper'}
          </h1>
          <div className="flex shrink-0 items-center gap-1">
          {suggestionLoading
            ? <span className="flex h-8 w-8 items-center justify-center"><Loading size={18} /></span>
            : (
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                onClick={(e) => {
                  e.stopPropagation();
                  handleSuggest()
                }}
                aria-label="Show related papers"
              >
                <LightbulbIcon size={15} />
              </button>
            )}
            <button
              type="button"
              className="flex h-8 w-8 items-center justify-center border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              onClick={(e) => {
                e.stopPropagation();
                const url = getOpenUrl(paper as any);
                if (url) window.open(url, '_blank');
              }}
              aria-label="Open paper"
            >
              <OpenIcon size={18} />
            </button>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-slate-500">
          <div className="border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="font-medium text-slate-950">{paper.year ?? 'Unknown'}</div>
            <div>Year</div>
          </div>
          <div className="border border-slate-200 bg-slate-50 px-3 py-2">
            <div className="font-medium text-slate-950">
              {typeof paper.citationCount === 'number' ? paper.citationCount.toLocaleString() : '0'}
            </div>
            <div>Citations</div>
          </div>
        </div>

        {authors.length > 0 && (
          <div className="mt-3 text-xs leading-relaxed text-slate-600">
            {authors.map((author: Author) => author.name).join(', ')}
          </div>
        )}
      </div>

      <div className="px-4 py-4">
        <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Abstract</div>
        <div className="text-sm leading-6 text-slate-700">
          {
            abstractLoading
              ? <Loading size={18} />
              : ((paper as any).abstract === null
                ? <span className="text-slate-500">No abstract found.</span>
                : (paper as any).abstract)
          }
        </div>
      </div>
      {suggestionsOpen && (
        <PaperSuggestions
          suggestions={(paper as any).relatedPapers}
          ref={suggestionRef}
          onClose={() => setSuggestionsOpen(false)}
        />
      )}
    </div>
  )
}
