type PaperBase = {
  id: string;
  openalexid: string;
  doi: string | null;
  title: string;
  year: number | null;
  date?: number | null;
  authors: Author[];
  abstract: string | null;
  referenceCount: number;
  citationCount: number;
  referenced_ids: string[];
  pdf_url: string | null;
};

type RelatedPaper = PaperBase;

type Paper = PaperBase & {
  references?: RelatedPaper[];
  citations?: RelatedPaper[];
  relatedPapers?: {
    references: RelatedPaper[];
    citations: RelatedPaper[];
  };
};

type Author = {
  id: string,
  openalexid: string | null,
  name: string,
  orcid: string | null,
}



type PaperField = keyof Paper;

type GraphNode = Paper & {
  x?: number;
  y?: number;
  fx?: number | null;
  fy?: number | null;
}

type GraphLink = {
  source: string;
  target: string;
};

type GraphData = {
  nodes: GraphNode[];
  links: GraphLink[];
};

type AuthorshipRow = {
  id: string;
  author_id: string;
  paper_id: string;
};

type ReferenceRow = {
  id: string;
  from_id: string;
  to_id: string;
};
