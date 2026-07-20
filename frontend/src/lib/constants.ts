export const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api/v1';

export const AUTO_SAVE_INTERVAL = 5000;
export const AUTO_SAVE_DEBOUNCE = 2000;

export const MODELS = [
  { id: 'deepseek/deepseek-v4-flash', label: 'DeepSeek V4 Flash' },
  { id: 'deepseek/deepseek-v4-pro', label: 'DeepSeek V4 Pro' },
  { id: 'anthropic/claude-opus-4-8', label: 'Claude Opus 4.8' },
  { id: 'anthropic/claude-sonnet-5', label: 'Claude Sonnet 5' },
  { id: 'anthropic/claude-haiku-4-5', label: 'Claude Haiku 4.5' },
] as const;

export const DEFAULT_MODEL = 'deepseek/deepseek-v4-flash';
export const DEFAULT_TEMPERATURE = 0.7;
