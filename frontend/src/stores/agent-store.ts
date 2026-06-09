import { create } from 'zustand';
import type { GenerationTask, WorkflowNode, InterruptData } from '@/types/generation';

interface AgentStore {
  currentTask: GenerationTask | null;
  taskHistory: GenerationTask[];
  workflowNodes: WorkflowNode[];
  interruptData: InterruptData | null;
  isGenerating: boolean;
  setCurrentTask: (task: GenerationTask | null) => void;
  addTaskToHistory: (task: GenerationTask) => void;
  updateNodeStatus: (nodeId: string, status: WorkflowNode['status'], durationMs?: number) => void;
  setWorkflowNodes: (nodes: WorkflowNode[]) => void;
  setInterrupt: (data: InterruptData | null) => void;
  clearInterrupt: () => void;
  setIsGenerating: (generating: boolean) => void;
  reset: () => void;
}

export const useAgentStore = create<AgentStore>((set) => ({
  currentTask: null,
  taskHistory: [],
  workflowNodes: [],
  interruptData: null,
  isGenerating: false,
  setCurrentTask: (task) => set({ currentTask: task }),
  addTaskToHistory: (task) =>
    set((state) => ({ taskHistory: [task, ...state.taskHistory].slice(0, 50) })),
  updateNodeStatus: (nodeId, status, durationMs) =>
    set((state) => ({
      workflowNodes: state.workflowNodes.map((n) =>
        n.id === nodeId ? { ...n, status, duration_ms: durationMs ?? n.duration_ms } : n
      ),
    })),
  setWorkflowNodes: (nodes) => set({ workflowNodes: nodes }),
  setInterrupt: (data) => set({ interruptData: data }),
  clearInterrupt: () => set({ interruptData: null }),
  setIsGenerating: (generating) => set({ isGenerating: generating }),
  reset: () =>
    set({
      currentTask: null,
      taskHistory: [],
      workflowNodes: [],
      interruptData: null,
      isGenerating: false,
    }),
}));
