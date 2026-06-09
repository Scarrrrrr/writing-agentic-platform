import type { SSEEvent } from '@/types/api';

interface SSEClientOptions {
  url: string;
  onEvent: (event: SSEEvent) => void;
  onError?: (error: Event) => void;
  autoReconnect?: boolean;
  maxReconnects?: number;
}

class SSEClient {
  private eventSource: EventSource | null = null;
  private reconnectCount = 0;
  private options: SSEClientOptions | null = null;

  connect(options: SSEClientOptions) {
    this.options = options;
    this.disconnect();

    const baseUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';
    const url = options.url.startsWith('http') ? options.url : `${baseUrl}${options.url}`;
    this.eventSource = new EventSource(url);

    const eventTypes: SSEEvent['type'][] = ['token', 'node_start', 'node_complete', 'interrupt', 'complete', 'error', 'heartbeat'];

    eventTypes.forEach(type => {
      this.eventSource!.addEventListener(type, (event: MessageEvent) => {
        try {
          const data = JSON.parse(event.data);
          options.onEvent({ type, data });
        } catch {
          options.onEvent({ type, data: event.data });
        }
      });
    });

    this.eventSource.onerror = (error) => {
      options.onError?.(error);
      if (options.autoReconnect && this.reconnectCount < (options.maxReconnects || 3)) {
        setTimeout(() => this.connect(options), 2000 * (this.reconnectCount + 1));
        this.reconnectCount++;
      }
    };
  }

  disconnect() {
    this.eventSource?.close();
    this.eventSource = null;
    this.reconnectCount = 0;
  }

  get connected() {
    return this.eventSource?.readyState === EventSource.OPEN;
  }
}

export const sseClient = new SSEClient();
export default SSEClient;
