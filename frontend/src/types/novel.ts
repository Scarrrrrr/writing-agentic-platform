export interface Novel {
  id: string;
  title: string;
  description?: string;
  genre?: string;
  status: 'drafting' | 'in_progress' | 'completed' | 'archived';
  global_instructions?: string;
  target_word_count?: number;
  target_audience?: string;
  style_profile?: Record<string, unknown>;
  total_word_count: number;
  chapter_count: number;
  created_at: string;
  updated_at: string;
}

export interface CreateNovelDTO {
  title: string;
  description?: string | null;
  genre?: string;
  target_word_count?: number | null;
  target_audience?: string | null;
  global_instructions?: string | null;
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

/** Genre enum values matching backend NovelGenre */
export const GENRES = [
  { value: 'fantasy', label: '玄幻' },
  { value: 'xianxia', label: '仙侠' },
  { value: 'urban', label: '都市' },
  { value: 'sci_fi', label: '科幻' },
  { value: 'historical', label: '历史' },
  { value: 'mystery', label: '悬疑' },
  { value: 'romance', label: '言情' },
  { value: 'horror', label: '恐怖' },
  { value: 'wuxia', label: '武侠' },
  { value: 'other', label: '其他' },
] as const;

export const GENRE_LABEL_MAP: Record<string, string> = Object.fromEntries(
  GENRES.map((g) => [g.value, g.label]),
);

export const NOVEL_STATUS_MAP: Record<Novel['status'], string> = {
  drafting: '草稿',
  in_progress: '连载中',
  completed: '已完结',
  archived: '已归档',
};
