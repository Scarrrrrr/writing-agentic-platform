export interface Chapter {
  id: string;
  novel_id: string;
  title: string;
  content?: string;
  outline_content?: string;
  chapter_number: number;
  status: 'draft' | 'generating' | 'reviewing' | 'approved' | 'published';
  current_version: number;
  word_count: number;
  volume_id?: string;
  created_at: string;
  updated_at: string;
}

export interface ChapterVersion {
  id: string;
  novel_id: string;
  chapter_id: string;
  version: number;
  content: string;
  word_count: number;
  generation_source?:
    | 'agent_initial'
    | 'agent_regenerate'
    | 'agent_revise'
    | 'agent_rewrite'
    | 'agent_continue'
    | 'human_edit'
    | 'restored'
    | string;
  critique_score?: number;
  critique_notes?: string;
  created_at: string;
}

export interface CreateChapterDTO {
  chapter_number: number;
  title: string;
  outline_content?: string;
  volume_id?: string;
}

export interface UpdateChapterDTO {
  title?: string;
  outline_content?: string;
  content?: string;
  chapter_number?: number;
}

export const CHAPTER_STATUS_MAP: Record<Chapter['status'], string> = {
  draft: '草稿',
  generating: '生成中',
  reviewing: '审核中',
  approved: '已通过',
  published: '已发布',
};
