'use client';

import { useEffect, useRef } from 'react';
import * as d3 from 'd3';

const MIN_SIZE = 5;
const MAX_SIZE = 20;
const GRAPH_WIDTH = 800;
const GRAPH_HEIGHT = 700;

type SimulationNode = GraphNode & d3.SimulationNodeDatum;
type SimulationLink = d3.SimulationLinkDatum<SimulationNode> & {
  source: string | SimulationNode;
  target: string | SimulationNode;
};
type CachedPosition = Pick<d3.SimulationNodeDatum, 'x' | 'y' | 'vx' | 'vy'>;
type RadiusScale = d3.ScalePower<number, number>;
type DragEvent = d3.D3DragEvent<SVGCircleElement, SimulationNode, SimulationNode>;

function formatNodeLabel(node: GraphNode) {
  const authorName = node.authors?.[0]?.name?.trim();
  const year = node.year ? `, ${node.year}` : '';

  if (authorName) return `${authorName}${year}`;
  return node.title || 'Untitled paper';
}

function getNodeId(value: unknown) {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    return id == null ? null : String(id);
  }
  return null;
}

function getResolvedNode(value: string | SimulationNode) {
  return typeof value === 'object' ? value : null;
}

function createSimulationData(
  data: GraphData,
  cachedPositions: Map<string, CachedPosition>
) {
  const angleStep = (Math.PI * 2) / Math.max(data.nodes.length, 1);
  const nodes: SimulationNode[] = data.nodes.map((node, index) => {
    const cached = cachedPositions.get(node.id);
    const angle = index * angleStep;

    return {
      ...node,
      x: cached?.x ?? node.x ?? GRAPH_WIDTH / 2 + Math.cos(angle) * 80,
      y: cached?.y ?? node.y ?? GRAPH_HEIGHT / 2 + Math.sin(angle) * 80,
      vx: cached?.vx ?? 0,
      vy: cached?.vy ?? 0,
    };
  });
  const nodeIds = new Set(nodes.map(node => node.id));
  const seenLinks = new Set<string>();
  const links: SimulationLink[] = [];

  for (const id of cachedPositions.keys()) {
    if (!nodeIds.has(id)) cachedPositions.delete(id);
  }

  for (const link of data.links) {
    const source = getNodeId(link.source);
    const target = getNodeId(link.target);

    if (!source || !target || source === target) continue;
    if (!nodeIds.has(source) || !nodeIds.has(target)) continue;

    const linkKey = `${source}->${target}`;
    if (seenLinks.has(linkKey)) continue;
    seenLinks.add(linkKey);

    links.push({ source, target });
  }

  return { nodes, links };
}

function getLinkEndpointOffset(
  source: SimulationNode,
  target: SimulationNode,
  radius: number
) {
  const x1 = source.x ?? 0;
  const y1 = source.y ?? 0;
  const x2 = target.x ?? 0;
  const y2 = target.y ?? 0;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist === 0) return { x: 0, y: 0 };

  return {
    x: (dx * radius) / dist,
    y: (dy * radius) / dist,
  };
}

function getLinkCoordinate(
  link: SimulationLink,
  endpoint: 'source' | 'target',
  axis: 'x' | 'y',
  radiusScale: RadiusScale
) {
  const source = getResolvedNode(link.source);
  const target = getResolvedNode(link.target);
  if (!source || !target) return 0;

  const current = endpoint === 'source' ? source : target;
  const other = endpoint === 'source' ? target : source;
  const offset = getLinkEndpointOffset(
    current,
    other,
    radiusScale(current.citationCount ?? 0) ?? MIN_SIZE
  );

  return (current[axis] ?? 0) + offset[axis];
}

function cacheNodePositions(
  nodes: SimulationNode[],
  cachedPositions: Map<string, CachedPosition>
) {
  for (const node of nodes) {
    cachedPositions.set(node.id, {
      x: node.x,
      y: node.y,
      vx: node.vx,
      vy: node.vy,
    });
  }
}

function applyActiveState(
  svg: SVGSVGElement,
  hoveredId: string | null,
  clickedId: string | null
) {
  const circles = svg.querySelectorAll('circle[data-id]');
  const hasActiveNode = hoveredId !== null || clickedId !== null;

  circles.forEach((el) => {
    const id = el.getAttribute('data-id');
    if (!id) return;

    if (!hasActiveNode) {
      el.setAttribute('opacity', '0.5');
    } else if (clickedId === id) {
      el.setAttribute('opacity', '1.0');
    } else if (hoveredId === id) {
      el.setAttribute('opacity', '0.8');
    } else {
      el.setAttribute('opacity', '0.3');
    }
  });
}

interface GraphCanvasProps {
  data: GraphData;
  hoveredNode: GraphNode | null;
  clickedNode: GraphNode | null;
  setHoveredNode: (node: GraphNode | null) => void;
  setClickedNode: (node: GraphNode | null) => void;
}

export default function GraphCanvas({
  data,
  hoveredNode,
  clickedNode,
  setHoveredNode,
  setClickedNode,
}: GraphCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const positionCacheRef = useRef(new Map<string, CachedPosition>());
  const lastHoveredIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!data || !svgRef.current) return;

    const { nodes, links } = createSimulationData(data, positionCacheRef.current);
    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const citationCounts = nodes.map(d => d.citationCount ?? 0);
    const minCite = d3.min(citationCounts) ?? 0;
    const maxCite = d3.max(citationCounts) ?? 1;

    const radiusScale = d3.scaleSqrt()
      .domain([minCite, maxCite])
      .range([MIN_SIZE, MAX_SIZE]);
    const getRadius = (node: GraphNode) => radiusScale(node.citationCount ?? 0) ?? MIN_SIZE;

    const zoomGroup = svg.append('g');
    const wheelDelta = ((event: WheelEvent) => -event.deltaY * 0.001) as unknown as d3.ValueFn<
      SVGSVGElement,
      unknown,
      number
    >;
    const handleZoom = ((event: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
      zoomGroup.attr('transform', event.transform.toString());
    }) as unknown as d3.ValueFn<SVGSVGElement, unknown, void>;

    svg.call(
      d3.zoom<SVGSVGElement, unknown>()
        .scaleExtent([0.2, 5])
        .wheelDelta(wheelDelta)
        .on('zoom', handleZoom)
    );

    const simulation = d3.forceSimulation<SimulationNode>(nodes)
      .alphaDecay(0.08)
      .force('link', d3.forceLink<SimulationNode, SimulationLink>(links)
        .id(d => d?.id ?? '')
        .distance(400)
        .strength(0.2)
      )
      .force('charge', d3.forceManyBody<SimulationNode>().strength(-80))
      .force('center', d3.forceCenter(GRAPH_WIDTH / 2, GRAPH_HEIGHT / 2))
      .force('collide', d3.forceCollide<SimulationNode>()
        .radius(d => getRadius(d) + 12)
        .strength(1)
      );

    const link = zoomGroup.append('g')
      .attr('stroke', '#cbd5e1')
      .attr('stroke-opacity', 0.9)
      .selectAll<SVGLineElement, SimulationLink>('line')
      .data(links)
      .join('line')
      .attr('stroke-width', 1);

    const node = zoomGroup.append('g')
      .attr('stroke', '#fff')
      .attr('stroke-width', 1.5)
      .selectAll<SVGCircleElement, SimulationNode>('circle')
      .data<SimulationNode>(nodes, d => d.id)
      .join('circle')
      .on('mouseover', ((_: MouseEvent, d: SimulationNode) => {
        if (lastHoveredIdRef.current === d.id) return;
        lastHoveredIdRef.current = d.id;
        setHoveredNode(d);
      }) as unknown as d3.ValueFn<SVGCircleElement, SimulationNode, void>)
      .on('mouseout', (() => {
        if (lastHoveredIdRef.current === null) return;
        lastHoveredIdRef.current = null;
        setHoveredNode(null);
      }) as unknown as d3.ValueFn<SVGCircleElement, SimulationNode, void>)
      .on('click', ((_: MouseEvent, d: SimulationNode) => setClickedNode(d)) as unknown as d3.ValueFn<
        SVGCircleElement,
        SimulationNode,
        void
      >)
      .attr('r', d => getRadius(d))
      .attr('fill', '#2563eb')
      .attr('opacity', 0.5)
      .attr('data-id', d => d.id)
      .call(d3.drag<SVGCircleElement, SimulationNode, SimulationNode>()
        .on('start', ((event: DragEvent, d: SimulationNode) => {
          if (!event.active) simulation.alphaTarget(0.2).restart();
          d.fx = d.x;
          d.fy = d.y;
        }) as unknown as d3.ValueFn<SVGCircleElement, SimulationNode, void>)
        .on('drag', ((event: DragEvent, d: SimulationNode) => {
          d.fx = event.x;
          d.fy = event.y;
        }) as unknown as d3.ValueFn<SVGCircleElement, SimulationNode, void>)
        .on('end', ((event: DragEvent, d: SimulationNode) => {
          if (!event.active) simulation.alphaTarget(0);
          d.fx = null;
          d.fy = null;
        }) as unknown as d3.ValueFn<SVGCircleElement, SimulationNode, void>)
      );

    const label = zoomGroup.append('g')
      .selectAll<SVGTextElement, SimulationNode>('text')
      .data<SimulationNode>(nodes, d => d.id)
      .join('text')
      .text(formatNodeLabel)
      .attr('font-size', 10)
      .attr('fill', '#475569')
      .attr('pointer-events', 'none');

    let frameId: number | null = null;
    let frameQueued = false;
    const renderFrame = () => {
      frameQueued = false;

      link
        .attr('x1', d => getLinkCoordinate(d, 'source', 'x', radiusScale))
        .attr('y1', d => getLinkCoordinate(d, 'source', 'y', radiusScale))
        .attr('x2', d => getLinkCoordinate(d, 'target', 'x', radiusScale))
        .attr('y2', d => getLinkCoordinate(d, 'target', 'y', radiusScale));

      node.attr('cx', d => d.x ?? 0).attr('cy', d => d.y ?? 0);
      label.attr('x', d => (d.x ?? 0) + 12).attr('y', d => (d.y ?? 0) + 4);
      cacheNodePositions(nodes, positionCacheRef.current);
    };

    renderFrame();

    simulation.on('tick', () => {
      if (frameQueued) return;
      frameQueued = true;
      frameId = window.requestAnimationFrame(renderFrame);
    });

    return () => {
      simulation.stop();
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      svg.on('.zoom', null);
      lastHoveredIdRef.current = null;
    };
  }, [data, setClickedNode, setHoveredNode]);

  useEffect(() => {
    if (!svgRef.current) return;
    applyActiveState(
      svgRef.current,
      hoveredNode?.id ?? null,
      clickedNode?.id ?? null
    );
  }, [hoveredNode, clickedNode]);

  return (
    <svg
      className="h-full w-full bg-white"
      ref={svgRef}
      width="100%"
      height="100%"
      viewBox={`0 0 ${GRAPH_WIDTH} ${GRAPH_HEIGHT}`}
      preserveAspectRatio="xMidYMid meet"
    />
  );
}
