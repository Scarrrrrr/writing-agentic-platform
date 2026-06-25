export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export const AUTO_SAVE_INTERVAL = 5000;
export const AUTO_SAVE_DEBOUNCE = 2000;

export const MODELS = [
  { id: 'gpt-4o', label: 'GPT-4o' },
  { id: 'gpt-4o-mini', label: 'GPT-4o Mini' },
  { id: 'claude-3-5-sonnet-20241022', label: 'Claude 3.5 Sonnet' },
  { id: 'claude-3-haiku-20240307', label: 'Claude 3 Haiku' },
  { id: 'deepseek/deepseek-chat', label: 'DeepSeek Chat' },
  { id: 'deepseek/deepseek-reasoner', label: 'DeepSeek Reasoner' },
] as const;

export const DEFAULT_MODEL = 'gpt-4o';
export const DEFAULT_TEMPERATURE = 0.7;
