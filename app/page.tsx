'use client';

import { useCallback, useState } from 'react';
import Search from '../components/Search';
import { useFetchData } from '../utils/useFetchData';
import PaperList from '../components/PaperList';
import Loading from '../components/Loading';
import GraphCanvas from '../components/GraphCanvas';

export default function PaperGraph() {
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [clickedNode, setClickedNode] = useState<GraphNode | null>(null);
  const { data, loading, error } = useFetchData();


  const handlePaperHover = useCallback((node: GraphNode | null) => {
    setHoveredNode(prev => (prev?.id === node?.id ? prev : node));
  }, [])

  const handlePaperClick = useCallback((node: GraphNode | null) => {
    setClickedNode(prev => (prev?.id === node?.id ? null : node));
  }, [])

  const handlePaperSelect = useCallback((paperNode: GraphNode) => {
    setClickedNode(paperNode);
  }, [])

  return (
    loading
      ? <div className="flex min-h-screen items-center justify-center bg-slate-50"><Loading size={28} /></div>
      :
      <div className="paper-graph flex min-h-screen flex-col bg-slate-50 text-slate-800">
        <header className="flex h-16 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div>
            <div className="text-sm font-semibold text-slate-950">Paper Graph</div>
            <div className="text-xs text-slate-500">
              {data.nodes.length} papers · {data.links.length} links
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-500">
            {clickedNode ? (
              <span className="max-w-[42vw] truncate text-slate-700">{clickedNode.title}</span>
            ) : (
              <span>No paper selected</span>
            )}
          </div>
        </header>

        <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col border-b border-slate-200 bg-white lg:border-b-0 lg:border-r">
            <div className="border-b border-slate-200 p-4">
              <Search
                knownPapers={data?.nodes ?? []}
                onSelect={handlePaperSelect}
              />
              {error && (
                <div className="mt-3 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
            </div>
            <PaperList
              papers={data?.nodes ?? []}
              hoveredNode={hoveredNode}
              onHover={handlePaperHover}
              onClick={handlePaperClick}
              clickedPaper={clickedNode}
            />
          </aside>

          <section className="min-h-[520px] bg-slate-100 p-3 lg:min-h-0">
            <div className="relative h-full min-h-[520px] overflow-hidden border border-slate-200 bg-white lg:min-h-0">
              <div className="pointer-events-none absolute left-4 top-4 z-10 flex items-center gap-2 text-xs text-slate-500">
                <span className="border border-slate-200 bg-white px-2 py-1 shadow-sm">Graph</span>
                <span className="border border-slate-200 bg-white px-2 py-1 shadow-sm">
                  {hoveredNode ? hoveredNode.title : `${data.nodes.length} nodes`}
                </span>
              </div>
              <GraphCanvas
                data={data}
                hoveredNode={hoveredNode}
                clickedNode={clickedNode}
                setHoveredNode={handlePaperHover}
                setClickedNode={handlePaperClick}
              />
            </div>
          </section>
        </div>
      </div>
  );
}
