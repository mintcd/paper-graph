import {
  createD1RowSyncAuthority,
  createRowSyncRouteServer,
  defineNextSyncServer,
} from "@mintcd/sync-engine/next";
import type {
  D1DatabaseLike,
  SyncRouteAuthority,
} from "@mintcd/sync-engine/next";
import type {
  RowOperation,
  RowRejection,
} from "@mintcd/sync-engine/client";
import { getEnv } from "@/utils/env";
import { replicaSchema } from "./sync.generated";

const DEFAULT_STREAM_ID = "paper-graph";
const TABLE_PREFIX = "paper_graph_sync";

type RowAuthority = SyncRouteAuthority<
  RowOperation,
  RowOperation,
  RowRejection
>;

const authorities = new Map<string, RowAuthority>();

function getDatabase(): D1DatabaseLike {
  const database = getEnv().DB;
  if (
    database === null ||
    typeof database !== "object" ||
    typeof (database as { prepare?: unknown }).prepare !== "function"
  ) {
    throw new Error("Cloudflare D1 binding DB is unavailable");
  }
  return database as D1DatabaseLike;
}

function authorityFor(streamId: string): RowAuthority {
  let authority = authorities.get(streamId);
  if (authority === undefined) {
    authority = createD1RowSyncAuthority({
      database: getDatabase(),
      streamId,
      schema: replicaSchema,
      tablePrefix: TABLE_PREFIX,
      projectRowsToApplicationTables: true,
    });
    authorities.set(streamId, authority);
  }
  return authority;
}

export const syncServer = defineNextSyncServer(
  createRowSyncRouteServer({
    schema: replicaSchema,
    resolveStream: ({ requestedStreamId }) =>
      requestedStreamId.trim() || DEFAULT_STREAM_ID,
    getAuthority: ({ resolvedStreamId }) =>
      authorityFor(resolvedStreamId),
    onError(error) {
      console.error("Sync route error", error);
    },
  })
);

export default syncServer;
