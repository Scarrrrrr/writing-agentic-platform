export interface Chapter {
  id: string;
  novel_id: string;
  title: string;
  content: string;
  summary?: string;
  status: 'draft' | 'writing' | 'review' | 'completed';
  version: number;
  word_count: number;
  order: number;
  token_used?: number;
  cost_usd?: number;
  created_at: string;
  updated_at: string;
}

export interface ChapterVersion {
  version: number;
  content: string;
  change_summary?: string;
  created_at: string;
}

export interface CreateChapterDTO {
  title: string;
  content?: string;
  order?: number;
}

export interface UpdateChapterDTO {
  title?: string;
  content?: string;
  summary?: string;
  status?: Chapter['status'];
}

export const CHAPTER_STATUS_MAP: Record<Chapter['status'], string> = {
  draft: '草稿',
  writing: '写作中',
  review: '审核中',
  completed: '已完成',
};
