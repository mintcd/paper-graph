'use client';

import { useRef, useState } from 'react';
import {
  searchOpenAlexPapers,
  fetchOpenAlexPaper,
  addPaper,
} from '../utils/utils';
import { CloseIcon, SearchIcon } from './icons';
import Loading from '../components/Loading';
import useClickOutside from '../hooks/useClickOutside';

type Suggestion = {
  openalexid: string;
  title: string;
  authorsYear: string;
};

export default function Search({
  knownPapers,
  onSelect,
}: {
  knownPapers: Paper[];
  onSelect: (paper: any) => void;
}) {
  const [modalOpen, setModalOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searched, setSearched] = useState(false)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');

  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setModalOpen(false));

  const knownIds = new Set(
    knownPapers.flatMap((p) => [p.id, p.openalexid].filter(Boolean))
  );

  async function handleSearch() {
    if (!query.trim()) {
      setSuggestions([]);
      return;
    }
    setSearched(true);
    setLoading(true);
    try {
      const data = await searchOpenAlexPapers(query);
      setSuggestions(data);
    } finally {
      setLoading(false);
    }
  }

  async function handleSelect(id: string) {
    if (knownIds.has(id)) return;

    try {
      setQuery('');
      setSuggestions([]);
      setModalOpen(false);
      setStatus('Fetching paper...');
      const paper = await fetchOpenAlexPaper(id, { includeRelated: false });

      setStatus('Adding paper to database...');
      const returnedPaper = await addPaper(paper) as Paper;
      if (!returnedPaper) {
        setStatus('Failed to add paper to database.');
        return;
      }

      onSelect(returnedPaper);
      setStatus('');
      setModalOpen(false);
    } catch (error) {
      console.error('Failed to add paper', error);
      setStatus(error instanceof Error ? error.message : 'Failed to add paper to database.');
    }
  }

  return (
    <>
      <div className="search flex w-full flex-col gap-3">
        <button
          onClick={() => setModalOpen(true)}
          className="flex h-10 w-full items-center justify-center gap-2 border border-slate-300 bg-slate-950 px-3 text-sm font-medium text-white shadow-sm transition hover:bg-slate-800"
        >
          <SearchIcon className="h-5 w-5" />
          <span>Add paper</span>
        </button>
        {status && (
          <div className="border border-blue-100 bg-blue-50 px-3 py-2 text-xs text-blue-700">
            {status}
          </div>
        )}
      </div>


      {modalOpen && (
        <div className="fixed inset-0 z-200 flex items-center justify-center bg-slate-950/45 p-4">
          <div ref={ref} className="relative w-full max-w-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <h2 className="text-base font-semibold text-slate-950">Search papers</h2>
                <div className="text-xs text-slate-500">{knownPapers.length} papers in graph</div>
              </div>
              <button
                className="flex h-8 w-8 items-center justify-center text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                <CloseIcon size={20} />
              </button>
            </div>

            <div className="p-4">
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSearch();
                }}
              >
                <div className="flex min-w-0 flex-1 items-center border border-slate-300 bg-white px-3 focus-within:border-slate-500">
                  <SearchIcon className="mr-2 h-5 w-5 shrink-0 text-slate-400" />
                  <input
                    type="search"
                    value={query}
                    placeholder="Paper title, DOI, or topic"
                    onChange={(e) => setQuery(e.target.value)}
                    className="h-11 min-w-0 flex-1 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
                    autoFocus
                  />
                </div>
                <button
                  type="submit"
                  className="h-11 border border-slate-950 bg-slate-950 px-4 text-sm font-medium text-white transition hover:bg-slate-800"
                >
                  Search
                </button>
              </form>

              <div className="mt-4 max-h-[380px] overflow-auto border border-slate-200">
                {loading
                  ? <div className="flex h-24 items-center justify-center"><Loading /></div>
                  : suggestions.length === 0 && query.trim() !== '' ? (
                    searched && <p className="px-4 py-6 text-sm text-slate-500">No results</p>
                  ) : suggestions.length === 0 ? (
                    <p className="px-4 py-6 text-sm text-slate-500">Start a search to add papers.</p>
                  ) : (
                    <ul>
                      {suggestions.map((s) => {
                        const isKnown = knownIds.has(s.openalexid);
                        return (
                          <li
                            key={s.openalexid}
                            className={`border-b border-slate-200 px-4 py-3 last:border-b-0 ${isKnown
                              ? 'cursor-default bg-slate-50 text-slate-400'
                              : 'cursor-pointer bg-white transition hover:bg-blue-50'
                              }`}
                            onClick={() => !isKnown && handleSelect(s.openalexid)}
                          >
                            <div className="text-sm font-medium text-slate-900">
                              {s.title}
                            </div>
                            <div className="mt-1 text-xs text-slate-500">
                              {isKnown ? 'Already in graph' : s.authorsYear}
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
