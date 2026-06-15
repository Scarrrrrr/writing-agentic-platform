export type CharacterRole = 'protagonist' | 'antagonist' | 'supporting' | 'minor';

export interface Character {
  id: string;
  novel_id: string;
  name: string;
  role: CharacterRole;
  description: string;
  appearance?: string;
  personality?: string;
  background?: string;
  relationships?: Record<string, string>;
  tags?: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateCharacterDTO {
  name: string;
  role?: CharacterRole;
  description: string;
  appearance?: string;
  personality?: string;
  background?: string;
  relationships?: Record<string, string>;
  tags?: string[];
}

export const CHARACTER_ROLES: { value: CharacterRole; label: string }[] = [
  { value: 'protagonist', label: '主角' },
  { value: 'antagonist', label: '反派' },
  { value: 'supporting', label: '配角' },
  { value: 'minor', label: '龙套' },
];

export type WorldSettingCategory = 'geography' | 'history' | 'politics' | 'magic_system' | 'technology' | 'culture' | 'economy' | 'other';

export interface WorldSetting {
  id: string;
  novel_id: string;
  title: string;
  category: WorldSettingCategory;
  content: string;
  tags: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateWorldSettingDTO {
  title: string;
  category?: WorldSettingCategory;
  content: string;
  tags?: string[];
}

export const WORLD_SETTING_CATEGORIES: { value: WorldSettingCategory; label: string }[] = [
  { value: 'geography', label: '地理' },
  { value: 'history', label: '历史' },
  { value: 'politics', label: '势力' },
  { value: 'magic_system', label: '魔法体系' },
  { value: 'technology', label: '科技体系' },
  { value: 'culture', label: '社会制度' },
  { value: 'economy', label: '经济' },
  { value: 'other', label: '其他' },
];

export const WORLD_SETTING_CATEGORY_LABEL: Record<WorldSettingCategory, string> = Object.fromEntries(
  WORLD_SETTING_CATEGORIES.map(c => [c.value, c.label])
) as Record<WorldSettingCategory, string>;
