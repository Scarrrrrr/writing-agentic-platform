export interface Novel {
  id: string;
  title: string;
  description?: string;
  genre?: string;
  status: 'draft' | 'in_progress' | 'completed' | 'archived';
  global_instructions?: string;
  word_count: number;
  chapter_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateNovelDTO {
  title: string;
  description?: string;
  genre?: string;
  global_instructions?: string;
}

export interface UpdateNovelDTO {
  title?: string;
  description?: string;
  genre?: string;
  status?: Novel['status'];
  global_instructions?: string;
}

export interface NovelFilters {
  genre?: string;
  status?: string;
  search?: string;
}

export const GENRES = [
  '玄幻', '仙侠', '都市', '科幻', '历史', '军事',
  '游戏', '体育', '悬疑', '言情', '轻小说', '其他'
] as const;

export const NOVEL_STATUS_MAP: Record<Novel['status'], string> = {
  draft: '草稿',
  in_progress: '连载中',
  completed: '已完结',
  archived: '已归档',
};
