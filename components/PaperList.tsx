'use client';
import Dropdown from '../components/Dropdown';
import { ArrowDownIcon, ArrowDownUpIcon, ArrowLeftIcon, ArrowUpIcon } from './icons';
import { useMemo, useState } from 'react';
import PaperDetail from './PaperDetail';
import { motion, AnimatePresence } from 'framer-motion';

interface Props {
  papers: GraphNode[];
  hoveredNode: GraphNode | null;
  onHover: (id: GraphNode | null) => void;
  onClick: (paper: GraphNode | null) => void;
  clickedPaper: GraphNode | null;
}

const FIELDS: { [key in 'title' | 'year' | 'citationCount']: string } = {
  title: 'Title',
  year: 'Year',
  citationCount: 'Citations',
}

export default function PaperList({ papers,
  hoveredNode,
  onHover,
  onClick,
  clickedPaper
}: Props) {
  const [sort, setSort] = useState<{
    open: boolean,
    field: keyof typeof FIELDS,
    direction: 'asc' | 'desc'
  }
  >({ open: false, field: 'title', direction: 'asc' })

  const sortedPapers = useMemo(() => {
    const field = sort.field;
    const dir = sort.direction === 'asc' ? 1 : -1;

    return [...papers].sort((a, b) => {
      const aValue = a[field] ?? '';
      const bValue = b[field] ?? '';

      if (typeof aValue === 'string' && typeof bValue === 'string') {
        return aValue.localeCompare(bValue) * dir;
      }
      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return (aValue - bValue) * dir;
      }

      return 0;
    });
  }, [papers, sort.direction, sort.field]);

  return (
    <div className="paper-list min-h-0 flex-1 overflow-hidden">
      <AnimatePresence mode="wait">
        {!clickedPaper ? (
          <motion.div
            key="paper-list"
            className="flex h-full min-h-0 flex-col"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.1 }}
          >
            <div className="paper-list-options flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <div>
                <div className="text-xs font-semibold uppercase text-slate-500">Library</div>
                <div className="text-sm font-medium text-slate-950">{papers.length} documents</div>
              </div>
              <div className="sort-filter flex items-center gap-2">
                <Dropdown>
                  <Dropdown.Toggler>
                    <button className="flex h-8 w-8 items-center justify-center border border-slate-200 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950">
                      <ArrowDownUpIcon size={17} />
                    </button>
                  </Dropdown.Toggler>
                  <Dropdown.Content>
                    <div className="flex min-w-[220px] items-center gap-2 border border-slate-200 bg-white p-2 shadow-lg">
                      <div className="flex flex-1 items-center gap-1">
                        {Object.entries(FIELDS).map(([key, value]) => (
                          <button
                            type="button"
                            className={`px-2 py-1 text-xs ${sort.field === key ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100'}`}
                            key={key}
                            onClick={() => setSort(prev => ({
                              ...prev,
                              field: key as 'title' | 'year' | 'citationCount'
                            }))}
                          >
                            {value}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="flex h-7 w-7 items-center justify-center border border-slate-200 text-slate-600 hover:bg-slate-100"
                        onClick={() => setSort(prev => ({ ...prev, direction: prev.direction === 'asc' ? 'desc' : 'asc' }))}
                      >
                        {sort.direction === 'asc'
                          ? <ArrowUpIcon size={20} />
                          : <ArrowDownIcon size={20} />
                        }
                      </button>
                    </div>
                  </Dropdown.Content>
                </Dropdown>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              {sortedPapers.map((paper) => (
                <button
                  type="button"
                  key={paper.id}
                  className={`w-full border-b border-slate-200 px-4 py-3 text-left transition ${hoveredNode?.id === paper.id
                    ? 'bg-blue-50'
                    : 'bg-white hover:bg-slate-50'
                    }`}
                  onMouseEnter={() => onHover(paper)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => onClick(paper)}
                >
                  <div className="text-sm font-medium leading-snug text-slate-950">
                    {paper.title || 'Untitled paper'}
                  </div>
                  <div className="mt-2 flex items-center gap-2 text-xs text-slate-500">
                    {paper.year && <span>{paper.year}</span>}
                    {typeof paper.citationCount === 'number' && (
                      <span>{paper.citationCount.toLocaleString()} citations</span>
                    )}
                  </div>
                </button>
              ))}
              {sortedPapers.length === 0 && (
                <div className="px-4 py-8 text-sm text-slate-500">
                  No papers in this graph.
                </div>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="paper-detail"
            className="flex h-full min-h-0 flex-col"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.1 }}
          >
            <div className="flex h-12 shrink-0 items-center border-b border-slate-200 px-3">
              <button
                type="button"
                className="flex h-8 w-8 items-center justify-center text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
                onClick={() => onClick(null)}
                aria-label="Back to paper list"
              >
                <ArrowLeftIcon size={24} />
              </button>
              <span className="ml-2 text-xs font-semibold uppercase text-slate-500">Paper detail</span>
            </div>
            <PaperDetail paper={clickedPaper} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
