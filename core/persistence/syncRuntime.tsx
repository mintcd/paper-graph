"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  useSyncEngine,
  type SyncEnginePhase,
} from "@mintcd/sync-engine/client/react";
import type { SyncDatabase } from "@mintcd/sync-engine/client";
import {
  finalConfig,
  replicaSchema,
  type Row,
  type TableName,
} from "@/app/sync/sync.generated";

type ReplicaSchema = typeof replicaSchema;

type SyncRowsResult<Table extends TableName> = {
  readonly data: Row<Table>[] | undefined;
  readonly loading: boolean;
  readonly error: string | undefined;
};

export interface AppSyncRuntime {
  readonly db: SyncDatabase<ReplicaSchema>;
  readonly ready: boolean;
  readonly phase: SyncEnginePhase;
  readonly pendingCount: number;
  readonly revision: number;
  readonly error: unknown;
  readonly sync: () => Promise<void>;
}

const STREAM_ID = "paper-graph";
const CLIENT_ID_STORAGE_KEY = "papergraph_sync_client_id";

const SyncRuntimeContext = createContext<AppSyncRuntime | undefined>(undefined);
let currentRuntime: AppSyncRuntime | undefined;

export function SyncEngineProvider({ children }: { children: ReactNode }) {
  const [clientId, setClientId] = useState<string | null>(null);

  useEffect(() => {
    setClientId(getOrCreateClientId());
  }, []);

  const sync = useSyncEngine({
    config: finalConfig,
    streamId: STREAM_ID,
    clientId: clientId ?? undefined,
    enabled: clientId !== null,
    credentials: "same-origin",
    initialSync: true,
    syncOnMutation: true,
    serviceWorker: {
      syncOnBackgroundMessage: false,
      syncOnMutation: false,
    },
    onClientError(error) {
      console.error("Failed to open sync client", error);
    },
    onSyncError(error) {
      console.error("Sync failed", error);
    },
  });

  const runtime = useMemo<AppSyncRuntime>(() => {
    const pendingCount =
      sync.pendingProposalCount + sync.acceptedAwaitingConfirmationCount;

    return {
      db: sync.db,
      ready: sync.ready,
      phase: sync.phase,
      pendingCount,
      revision: sync.revision,
      error: sync.error,
      sync: sync.sync,
    };
  }, [
    sync.acceptedAwaitingConfirmationCount,
    sync.db,
    sync.error,
    sync.pendingProposalCount,
    sync.phase,
    sync.ready,
    sync.revision,
    sync.sync,
  ]);

  useEffect(() => {
    currentRuntime = runtime;
    return () => {
      if (currentRuntime === runtime) currentRuntime = undefined;
    };
  }, [runtime]);

  return (
    <SyncRuntimeContext.Provider value={runtime}>
      {children}
    </SyncRuntimeContext.Provider>
  );
}

export function useSyncRuntime(): AppSyncRuntime {
  const runtime = useContext(SyncRuntimeContext);
  if (runtime === undefined) {
    throw new Error("SyncEngineProvider is missing");
  }
  return runtime;
}

export function getCurrentSyncRuntime(): AppSyncRuntime {
  if (currentRuntime === undefined) {
    throw new Error("SyncEngineProvider is not ready");
  }
  return currentRuntime;
}

export function useSyncRows<Table extends TableName>(
  tableName: Table,
): SyncRowsResult<Table> {
  const runtime = useSyncRuntime();
  const revision = runtime.revision;

  return useMemo(() => {
    void revision;
    try {
      return {
        data: [...runtime.db.table(tableName).all()],
        loading: !runtime.ready,
        error: undefined,
      };
    } catch (error) {
      return {
        data: undefined,
        loading: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }, [revision, runtime.db, runtime.ready, tableName]);
}

function getOrCreateClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing) return existing;

    const next =
      window.crypto.randomUUID?.()
      ?? `${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, next);
    return next;
  } catch {
    return "papergraph-client";
  }
}
