/* eslint-disable */
// Minimal Cloudflare Worker types for paper-graph
declare namespace Cloudflare {
  interface Env {
    STATEMENTS?: R2Bucket;
    DB?: D1Database;
    ASSETS?: Fetcher;
    NEXT_PUBLIC_API_ENDPOINT?: string;
  }
}
interface Env extends Cloudflare.Env { }
declare namespace NodeJS {
  interface ProcessEnv {
    NEXT_PUBLIC_API_ENDPOINT?: string;
  }
}
