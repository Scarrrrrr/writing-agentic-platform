export type GenerationMode = 'full' | 'draft_only' | 'revise';

export type TaskStatus =
  | 'pending'
  | 'running'
  | 'interrupted'
  | 'completed'
  | 'failed'
  | 'cancelled';

/** Mirrors backend `TaskResponse` (generate / status / resume / cancel). */
export interface GenerationTask {
  id: string;
  thread_id?: string;
  novel_id: string;
  novel_title?: string | null;
  chapter_id?: string;
  mode?: GenerationMode | 'short_story';
  status: TaskStatus;
  current_node?: string;
  nodes_completed: string[];
  nodes_remaining: string[];
  interrupt_info?: Record<string, unknown> | null;
  result_data?: {
    content?: string;
    word_count?: number;
    token_usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
  } | null;
  error_message?: string;
  model_used?: string;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface WorkflowNode {
  id: string;
  name: string;
  label: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  duration_ms?: number;
  started_at?: string;
  completed_at?: string;
}

export interface InterruptData {
  type: 'expanded_outline' | 'review_required';
  content: string;
  context: {
    chapter_outline?: string;
    prev_chapter_summary?: string;
    [key: string]: string | undefined;
  };
}

export interface ResumeData {
  action: 'approve' | 'reject' | 'modify';
  feedback?: string;
  modified_content?: string;
}

export interface GenerateParams {
  mode: GenerationMode;
  model?: string;
  temperature?: number;
  custom_instructions?: string;
}

export const TASK_STATUS_MAP: Record<TaskStatus, string> = {
  pending: '等待中',
  running: '运行中',
  interrupted: '等待审核',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
};

export const GENERATION_MODE_MAP: Record<GenerationMode, string> = {
  full: '完整流程',
  draft_only: '仅生成草稿',
  revise: '仅修订',
};

/**
 * Canonical agent workflow pipeline. The backend drives node status via SSE
 * events keyed by node name, so each node's `id` must match the emitted name.
 * Nodes that don't run in a given mode simply stay `pending`.
 */
export const WORKFLOW_NODES: WorkflowNode[] = [
  { id: 'load_context', name: 'load_context', label: '加载上下文', status: 'pending' },
  { id: 'expand_outline', name: 'expand_outline', label: '扩展大纲', status: 'pending' },
  { id: 'write_draft', name: 'write_draft', label: '撰写草稿', status: 'pending' },
  { id: 'critique_style', name: 'critique_style', label: '文风评审', status: 'pending' },
  { id: 'revise', name: 'revise', label: '修订打磨', status: 'pending' },
  { id: 'entity_check', name: 'entity_check', label: '实体一致性校验', status: 'pending' },
  { id: 'update_memory', name: 'update_memory', label: '更新记忆', status: 'pending' },
  { id: 'save_version', name: 'save_version', label: '保存版本', status: 'pending' },
];

/**
 * Short-story pipeline nodes. Its SSE stream carries node events only — no
 * tokens — so these labels are the whole live progress readout.
 */
export const SHORT_STORY_NODE_MAP: Record<string, string> = {
  write_story: '正在撰写正文',
  critique_story: '正在评审',
  revise_story: '正在修订',
  save_version: '正在保存',
};
