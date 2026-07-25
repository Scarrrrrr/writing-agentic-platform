export interface StoryBeat {
  beat?: string;
  summary?: string;
  [key: string]: unknown;
}

export interface StoryCritique {
  overall_score?: number;
  theme_score?: number;
  structure_score?: number;
  prose_score?: number;
  impact_score?: number;
  issues?: string[];
  suggestions?: string[];
}

export interface ShortStoryDesign {
  id: string;
  novel_id: string;
  logline?: string | null;
  theme?: string | null;
  tone?: string | null;
  central_conflict?: string | null;
  protagonist?: string | null;
  setting?: string | null;
  structure?: StoryBeat[] | null;
  ending?: string | null;
  target_word_count?: number | null;
  content?: string | null;
  word_count: number;
  status: 'designing' | 'generating' | 'reviewing' | 'approved';
  critique?: StoryCritique | null;
  created_at: string;
  updated_at: string;
}

export interface AiDesignRequest {
  premise: string;
  genre?: string;
  tone?: string | null;
  target_word_count?: number | null;
  custom_instructions?: string | null;
  model?: string | null;
}

export interface SaveDesignDTO {
  logline?: string | null;
  theme?: string | null;
  tone?: string | null;
  central_conflict?: string | null;
  protagonist?: string | null;
  setting?: string | null;
  structure?: StoryBeat[] | null;
  ending?: string | null;
  target_word_count?: number | null;
}

export interface UpdateShortStoryContentDTO {
  content: string;
}

export interface ShortStoryGenerateParams {
  temperature?: number;
  max_tokens?: number;
  custom_instructions?: string | null;
  auto_revise?: boolean;
  model?: string | null;
}
