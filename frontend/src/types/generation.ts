export interface GenerationTask {
  id: string;
  novel_id: string;
  chapter_id: string;
  status: 'pending' | 'running' | 'interrupted' | 'completed' | 'failed' | 'cancelled';
  mode: 'full' | 'draft_only' | 'revise_only';
  model?: string;
  temperature?: number;
  current_node?: string;
  workflow_nodes: WorkflowNode[];
  result_content?: string;
  token_used?: number;
  cost_usd?: number;
  error_message?: string;
  created_at: string;
  updated_at: string;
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
  mode: 'full' | 'draft_only' | 'revise_only';
  model?: string;
  temperature?: number;
  custom_prompt?: string;
}

export const TASK_STATUS_MAP: Record<GenerationTask['status'], string> = {
  pending: '等待中',
  running: '运行中',
  interrupted: '等待审核',
  completed: '已完成',
  failed: '失败',
  cancelled: '已取消',
};

export const GENERATION_MODE_MAP: Record<GenerationTask['mode'], string> = {
  full: '完整流程',
  draft_only: '仅生成草稿',
  revise_only: '仅修订',
};
