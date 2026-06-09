export interface Character {
  id: string;
  novel_id: string;
  name: string;
  description?: string;
  personality?: string;
  background?: string;
  relationships?: Record<string, string>;
  tags?: string[];
  created_at: string;
  updated_at: string;
}

export interface CreateCharacterDTO {
  name: string;
  description?: string;
  personality?: string;
  background?: string;
  relationships?: Record<string, string>;
  tags?: string[];
}

export interface WorldSetting {
  id: string;
  novel_id: string;
  name: string;
  category: string;
  description: string;
  details?: Record<string, string>;
  created_at: string;
  updated_at: string;
}

export interface CreateWorldSettingDTO {
  name: string;
  category: string;
  description: string;
  details?: Record<string, string>;
}

export const WORLD_SETTING_CATEGORIES = [
  '世界观', '地理', '势力', '魔法体系', '科技体系', '社会制度', '其他'
] as const;
