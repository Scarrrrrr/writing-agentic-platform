export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface ApiError {
  detail: string;
  status_code: number;
}

export interface SSEEvent {
  type: 'token' | 'node_start' | 'node_complete' | 'interrupt' | 'complete' | 'error' | 'heartbeat';
  data: unknown;
}

export interface TokenUsage {
  id: string;
  novel_id: string;
  task_id?: string;
  model: string;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  cost_usd: number;
  created_at: string;
}

export interface UsageStats {
  total_tokens: number;
  total_cost_usd: number;
  today_tokens: number;
  today_cost_usd: number;
  by_model: Record<string, { tokens: number; cost_usd: number }>;
}

export interface Outline {
  id: string;
  novel_id: string;
  title: string;
  content: string;
  nodes: OutlineNode[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OutlineNode {
  id: string;
  title: string;
  summary?: string;
  children: OutlineNode[];
  level: number;
}

export interface StyleSample {
  id: string;
  novel_id: string;
  content: string;
  source?: string;
  created_at: string;
}

export interface StyleProfile {
  id: string;
  novel_id: string;
  fingerprint: Record<string, unknown>;
  status: 'pending' | 'analyzing' | 'completed' | 'failed';
  created_at: string;
  updated_at: string;
}
