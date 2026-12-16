"use client";

import React, { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import { CACHE_POLICY, STALE_TIMES } from "@/lib/queryKeys";
import { onSessionEvent } from "@/lib/session";

const NON_RETRYABLE_STATUSES = new Set([400, 401, 403, 404, 422]);

function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: STALE_TIMES.default,
        gcTime: CACHE_POLICY.defaultGcTime,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (error instanceof ApiError && NON_RETRYABLE_STATUSES.has(error.status)) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export default function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(createAppQueryClient);
  const { user } = useAuth();
  const currentUsername = user?.username ?? null;
  const previousUsernameRef = useRef<string | null>(currentUsername);

  // Security boundary: wipe all cached in-memory records on logout or account switch
  useEffect(() => {
    const previousUsername = previousUsernameRef.current;
    if (previousUsername !== null && previousUsername !== currentUsername) {
      void queryClient.cancelQueries();
      queryClient.clear();
    }
    previousUsernameRef.current = currentUsername;
  }, [currentUsername, queryClient]);

  // Cross-tab logout wipe via BroadcastChannel listener in lib/session.ts
  useEffect(() => {
    return onSessionEvent((event) => {
      if (event === "logout") {
        void queryClient.cancelQueries();
        queryClient.clear();
      }
    });
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
