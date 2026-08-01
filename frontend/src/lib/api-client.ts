import axios from 'axios';
import { API_BASE_URL } from './constants';
import type { Novel, CreateNovelDTO, UpdateNovelDTO, NovelFilters, ImportNovelDTO, ImportTask, CreateImportTaskDTO } from '@/types/novel';
import type { Chapter, CreateChapterDTO, UpdateChapterDTO, ChapterVersion } from '@/types/chapter';
import type { Character, CreateCharacterDTO, WorldSetting, CreateWorldSettingDTO } from '@/types/character';
import type { GenerationTask, GenerateParams, ResumeData } from '@/types/generation';
import type { ShortStoryDesign, ShortStoryVersion, AiDesignRequest, SaveDesignDTO, ShortStoryGenerateParams, UpdateShortStoryContentDTO } from '@/types/short-story';
import type { PaginatedResponse, UsageStats, Outline, OutlineNode, StyleSample, StyleProfile, StyleAnalysisResponse, KnowledgeSearchResponse } from '@/types/api';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const message = error.response?.data?.detail || error.message || '请求失败';
    return Promise.reject(new Error(message));
  }
);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function get<T = any>(url: string, params?: Record<string, unknown>) {
  return apiClient.get<T>(url, { params }).then(r => r.data);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function post<T = any>(url: string, data?: any, timeout?: number) {
  return apiClient.post<T>(url, data, timeout ? { timeout } : undefined).then(r => r.data);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function patch<T = any>(url: string, data?: any) {
  return apiClient.patch<T>(url, data).then(r => r.data);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function put<T = any>(url: string, data?: any) {
  return apiClient.put<T>(url, data).then(r => r.data);
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function getItems<T = any>(url: string, params?: Record<string, unknown>): Promise<T[]> {
  return apiClient.get(url, { params }).then(r => r.data.items ?? r.data);
}
function del<T = void>(url: string) {
  return apiClient.delete<T>(url).then(r => r.data);
}

export const api = {
  novels: {
    list: (params?: NovelFilters) => get<PaginatedResponse<Novel>>('/novels', params as Record<string, unknown>),
    get: (id: string) => get<Novel>(`/novels/${id}`),
    create: (data: CreateNovelDTO) => post<Novel>('/novels', data),
    update: (id: string, data: UpdateNovelDTO) => patch<Novel>(`/novels/${id}`, data),
    delete: (id: string) => del(`/novels/${id}`),
    trash: (params?: Pick<NovelFilters, 'search'>) =>
      get<PaginatedResponse<Novel>>('/novels/trash', params as Record<string, unknown>),
    restore: (id: string) => post<Novel>(`/novels/${id}/restore`),
    permanentlyDelete: (id: string) => del(`/novels/${id}/permanent`),
    import: (data: ImportNovelDTO) => post<Novel>('/novels/import', data, 120000),
    importTasks: {
      create: (data: CreateImportTaskDTO) => post<ImportTask>('/novels/import/tasks', data),
      list: () => get<ImportTask[]>('/novels/import/tasks'),
      get: (id: string) => get<ImportTask>(`/novels/import/tasks/${id}`),
      delete: (id: string) => del(`/novels/import/tasks/${id}`),
    },
  },
  chapters: {
    list: (novelId: string) => get<PaginatedResponse<Chapter>>(`/novels/${novelId}/chapters`),
    get: (novelId: string, chapterId: string) => get<Chapter>(`/novels/${novelId}/chapters/${chapterId}`),
    create: (novelId: string, data: CreateChapterDTO) => post<Chapter>(`/novels/${novelId}/chapters`, data),
    update: (novelId: string, chapterId: string, data: UpdateChapterDTO) =>
      patch<Chapter>(`/novels/${novelId}/chapters/${chapterId}`, data),
    delete: (novelId: string, chapterId: string) => del(`/novels/${novelId}/chapters/${chapterId}`),
    reorder: (novelId: string, chapterIds: string[]) =>
      put(`/novels/${novelId}/chapters/reorder`, { chapter_ids: chapterIds }),
    versions: (novelId: string, chapterId: string) =>
      getItems<ChapterVersion>(`/novels/${novelId}/chapters/${chapterId}/versions`),
    restoreVersion: (novelId: string, chapterId: string, version: number) =>
      post<Chapter>(`/novels/${novelId}/chapters/${chapterId}/versions/${version}/restore`),
    diff: (novelId: string, chapterId: string, from: number, to: number) =>
      get(`/novels/${novelId}/chapters/${chapterId}/diff`, { from_version: from, to_version: to }),
  },
  outlines: {
    get: (novelId: string) => get<Outline>(`/novels/${novelId}/outline`),
    update: (novelId: string, nodes: OutlineNode[]) =>
      put<Outline>(`/novels/${novelId}/outline`, { nodes }),
    import: (novelId: string, content: string) =>
      post<Outline>(`/novels/${novelId}/outline/import`, { content }),
  },
  characters: {
    list: (novelId: string) => getItems<Character>(`/novels/${novelId}/characters`),
    get: (novelId: string, characterId: string) => get<Character>(`/novels/${novelId}/characters/${characterId}`),
    create: (novelId: string, data: CreateCharacterDTO) =>
      post<Character>(`/novels/${novelId}/characters`, data),
    update: (novelId: string, characterId: string, data: Partial<CreateCharacterDTO>) =>
      patch<Character>(`/novels/${novelId}/characters/${characterId}`, data),
    delete: (novelId: string, characterId: string) => del(`/novels/${novelId}/characters/${characterId}`),
  },
  worldSettings: {
    list: (novelId: string) => getItems<WorldSetting>(`/novels/${novelId}/world-settings`),
    get: (novelId: string, settingId: string) => get<WorldSetting>(`/novels/${novelId}/world-settings/${settingId}`),
    create: (novelId: string, data: CreateWorldSettingDTO) =>
      post<WorldSetting>(`/novels/${novelId}/world-settings`, data),
    update: (novelId: string, settingId: string, data: Partial<CreateWorldSettingDTO>) =>
      patch<WorldSetting>(`/novels/${novelId}/world-settings/${settingId}`, data),
    delete: (novelId: string, settingId: string) => del(`/novels/${novelId}/world-settings/${settingId}`),
  },
  generation: {
    list: (params?: { task_type?: string; novel_id?: string }) =>
      get<GenerationTask[]>('/generation/tasks', params),
    generate: (novelId: string, chapterId: string, params: GenerateParams) =>
      post<GenerationTask>(`/novels/${novelId}/chapters/${chapterId}/generate`, params),
    resume: (taskId: string, data: ResumeData) =>
      post<GenerationTask>(`/generation/tasks/${taskId}/resume`, data),
    cancel: (taskId: string) => post<GenerationTask>(`/generation/tasks/${taskId}/cancel`),
    status: (taskId: string) => get<GenerationTask>(`/generation/tasks/${taskId}`),
  },
  shortStory: {
    get: (novelId: string) => get<ShortStoryDesign>(`/novels/${novelId}/short-story`),
    saveDesign: (novelId: string, data: SaveDesignDTO) =>
      put<ShortStoryDesign>(`/novels/${novelId}/short-story`, data),
    updateContent: (novelId: string, data: UpdateShortStoryContentDTO) =>
      patch<ShortStoryDesign>(`/novels/${novelId}/short-story/content`, data),
    versions: (novelId: string) =>
      get<ShortStoryVersion[]>(`/novels/${novelId}/short-story/versions`),
    restoreVersion: (novelId: string, version: number) =>
      post<ShortStoryDesign>(`/novels/${novelId}/short-story/versions/${version}/restore`),
    aiDesign: (novelId: string, data: AiDesignRequest) =>
      post<ShortStoryDesign>(`/novels/${novelId}/short-story/design`, data),
    generate: (novelId: string, params: ShortStoryGenerateParams) =>
      post<GenerationTask>(`/novels/${novelId}/short-story/generate`, params),
  },
  styles: {
    samples: () => getItems<StyleSample>(`/style-samples`),
    uploadSample: (data: { content: string; title?: string }) =>
      post<StyleSample>(`/style-samples`, data),
    deleteSample: (sampleId: string) => del(`/style-samples/${sampleId}`),
    analyze: () => post<StyleAnalysisResponse>(`/style-analysis`),
    profile: () => get<StyleProfile>(`/style-profile`),
  },
  usage: {
    stats: (novelId?: string) =>
      novelId
        ? get<UsageStats>(`/novels/${novelId}/usage`)
        : get<UsageStats>('/usage/summary'),
  },
  knowledge: {
    search: (novelId: string, query: string, topK = 5) =>
      post<KnowledgeSearchResponse>(`/novels/${novelId}/knowledge/search`, { query, top_k: topK }),
  },
};

export default api;
