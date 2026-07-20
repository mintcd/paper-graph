-- 0001_create_paper_graph_tables.sql

CREATE TABLE IF NOT EXISTS operations (
  id TEXT PRIMARY KEY,
  entity TEXT NOT NULL,
  op_type TEXT NOT NULL,
  payload TEXT,
  client_id TEXT,
  client_op_id TEXT,
  created_at INTEGER,
  undone INTEGER DEFAULT 0,
  instance_id TEXT
);

CREATE TABLE IF NOT EXISTS authors (
  id TEXT PRIMARY KEY,
  name TEXT,
  openalexid TEXT UNIQUE,
  created_at INTEGER DEFAULT (strftime('%s','now')),
  updated_at INTEGER DEFAULT (strftime('%s','now'))
);
CREATE TABLE IF NOT EXISTS papers (
  id TEXT PRIMARY KEY,
  title TEXT,
  year INTEGER,
  citationCount INTEGER DEFAULT 0,
  referenceCount INTEGER DEFAULT 0,
  doi TEXT,
  -- JSON/text field to hold various external ids (doi, mag, ...)
  ids TEXT,
  -- place the abstract directly on the paper row
  abstract TEXT,
  arxivId TEXT,
  aclId TEXT,
  dblpId TEXT,
  openalexid TEXT UNIQUE,
  created_at INTEGER DEFAULT (strftime('%s','now')),
  updated_at INTEGER DEFAULT (strftime('%s','now'))
);

CREATE TABLE IF NOT EXISTS blocks (
  id TEXT PRIMARY KEY,
  paper_id TEXT,
  content TEXT,
  created_at INTEGER DEFAULT (strftime('%s','now')),
  updated_at INTEGER DEFAULT (strftime('%s','now'))
);
