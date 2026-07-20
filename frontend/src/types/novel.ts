export type WorkType = 'long' | 'short';

export interface Novel {
  id: string;
  title: string;
  work_type: WorkType;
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
  deleted_at?: string | null;
}

export interface CreateNovelDTO {
  title: string;
  work_type?: WorkType;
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

/** Character role values matching backend CharacterRole */
export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'minor';

export const CHARACTER_ROLES = [
  { value: 'protagonist', label: '主角' },
  { value: 'antagonist', label: '反派' },
  { value: 'supporting', label: '配角' },
  { value: 'minor', label: '龙套' },
] as const;

/** World-setting category values matching backend WorldSettingCategory */
export type WorldSettingCategory =
  | 'geography' | 'history' | 'politics' | 'magic_system'
  | 'technology' | 'culture' | 'economy' | 'other';

export const WORLD_SETTING_CATEGORIES = [
  { value: 'geography', label: '地理' },
  { value: 'history', label: '历史' },
  { value: 'politics', label: '政治' },
  { value: 'magic_system', label: '力量体系' },
  { value: 'technology', label: '科技' },
  { value: 'culture', label: '文化' },
  { value: 'economy', label: '经济' },
  { value: 'other', label: '其他' },
] as const;

export interface ImportedCharacter {
  name: string;
  role: CharacterRole;
  description: string;
  appearance?: string | null;
  personality?: string | null;
  background?: string | null;
}

export interface ImportedWorldSetting {
  category: WorldSettingCategory;
  title: string;
  content: string;
}

/** AI analysis result for an imported manuscript. */
export interface NovelAnalysis {
  title: string;
  genre: string;
  description: string;
  synopsis: string;
  tone: string;
  themes: string[];
  characters: ImportedCharacter[];
  world_settings: ImportedWorldSetting[];
  global_instructions: string;
}

export interface CreateImportTaskDTO {
  content: string;
  model?: string | null;
}

/** Background manuscript-analysis task. */
export type ImportTaskStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface ImportTask {
  id: string;
  status: ImportTaskStatus;
  model?: string | null;
  source_char_count: number;
  title?: string | null;
  result?: NovelAnalysis | null;
  error_message?: string | null;
  novel_id?: string | null;
  created_at: string;
  updated_at: string;
  completed_at?: string | null;
}

export interface ImportNovelDTO {
  title: string;
  genre?: string;
  description?: string | null;
  global_instructions?: string | null;
  characters: ImportedCharacter[];
  world_settings: ImportedWorldSetting[];
  /** Provide either the inline manuscript or a completed task id. */
  source_content?: string | null;
  task_id?: string | null;
}

export const IMPORT_TASK_STATUS_MAP: Record<ImportTaskStatus, string> = {
  pending: '排队中',
  running: '分析中',
  completed: '已完成',
  failed: '失败',
};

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

/** Work type values matching backend WorkType */
export const WORK_TYPES = [
  { value: 'long', label: '长篇小说', desc: '多章节连载，含大纲、跨章记忆与一致性追踪' },
  { value: 'short', label: '短篇小说', desc: '一次性成文，单一立意与冲突，无章节结构' },
] as const;

export const WORK_TYPE_LABEL_MAP: Record<WorkType, string> = {
  long: '长篇',
  short: '短篇',
};

export const NOVEL_STATUS_MAP: Record<Novel['status'], string> = {
  drafting: '草稿',
  in_progress: '连载中',
  completed: '已完结',
  archived: '已归档',
};
