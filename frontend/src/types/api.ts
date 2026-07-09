export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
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

export interface UsageSummary {
  total_prompt_tokens: number;
  total_completion_tokens: number;
  total_tokens: number;
  total_cost_usd: number;
  total_requests: number;
}

export interface DailyUsage {
  date: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  requests: number;
}

export interface UsageStats {
  novel_id?: string;
  period: string;
  summary: UsageSummary;
  daily_breakdown: DailyUsage[];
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

export type StyleSampleType = 'narrative' | 'dialogue' | 'description' | 'mixed';
export type AnalysisStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface StyleSample {
  id: string;
  novel_id: string;
  title?: string;
  content: string;
  sample_type: StyleSampleType;
  word_count: number;
  embedding_status: AnalysisStatus;
  file_name?: string;
  created_at: string;
  updated_at: string;
}

export type KnowledgeSourceType = 'character' | 'world_setting' | 'chapter_summary' | 'style_sample';

export interface KnowledgeSearchResult {
  id: string;
  chunk_text: string;
  source_type: KnowledgeSourceType;
  source_id?: string;
  score: number;
  metadata: Record<string, unknown>;
}

export interface KnowledgeSearchResponse {
  results: KnowledgeSearchResult[];
}

export interface StyleProfile {
  id: string;
  novel_id: string;
  analysis_status: AnalysisStatus;
  style_fingerprint?: Record<string, unknown>;
  few_shot_examples: unknown[];
  sample_count: number;
  analysis_metadata: Record<string, unknown>;
  error_message?: string;
  created_at: string;
  updated_at: string;
}

export interface StyleAnalysisResponse {
  task_id?: string;
  status: string;
  message: string;
}
