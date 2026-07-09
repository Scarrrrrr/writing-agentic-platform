'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import SSEClient from '@/lib/sse-client';
import type { SSEEvent } from '@/types/api';

interface UseSSEOptions {
  url: string;
  onEvent: (event: SSEEvent) => void;
  onError?: (error: Event) => void;
  autoReconnect?: boolean;
  maxReconnects?: number;
  enabled?: boolean;
}

export function useSSE(options: UseSSEOptions) {
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const clientRef = useRef<SSEClient | null>(null);

  const disconnect = useCallback(() => {
    clientRef.current?.disconnect();
    setConnected(false);
  }, []);

  useEffect(() => {
    if (!options.enabled && options.enabled !== undefined) {
      clientRef.current?.disconnect();
      queueMicrotask(() => setConnected(false));
      return;
    }

    const client = new SSEClient();
    clientRef.current = client;

    client.connect({
      url: options.url,
      onEvent: options.onEvent,
      onError: (err) => {
        setConnected(false);
        setError(new Error('SSE 连接错误'));
        options.onError?.(err);
      },
      autoReconnect: options.autoReconnect,
      maxReconnects: options.maxReconnects,
    });

    queueMicrotask(() => setConnected(true));

    return () => {
      client.disconnect();
      queueMicrotask(() => setConnected(false));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.url, options.enabled]);

  return { connected, error, disconnect };
}
