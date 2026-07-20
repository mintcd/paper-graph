type D1Value = unknown;

interface D1Result<T = Record<string, unknown>> {
  results?: readonly T[];
  success?: boolean;
  error?: string;
  meta?: {
    readonly changes?: number;
  };
}

interface D1PreparedStatement {
  bind(...values: D1Value[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(column?: string): Promise<T | null>;
  run<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: readonly unknown[]): Promise<readonly D1Result<T>[]>;
}

interface R2Bucket {
  get(key: string): Promise<unknown>;
  put(key: string, value: BodyInit): Promise<unknown>;
  delete(key: string): Promise<void>;
}

interface Fetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
