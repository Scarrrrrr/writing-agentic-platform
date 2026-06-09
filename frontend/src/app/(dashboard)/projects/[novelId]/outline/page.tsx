'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, ChevronRight, ChevronDown, Save } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { toast } from 'sonner';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import type { OutlineNode } from '@/types/api';

function OutlineNodeItem({
  node,
  onUpdate,
  onDelete,
  onAddChild,
}: {
  node: OutlineNode;
  onUpdate: (node: OutlineNode) => void;
  onDelete: (id: string) => void;
  onAddChild: (parentId: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(node.title);
  const [summary, setSummary] = useState(node.summary || '');

  const handleSave = () => {
    onUpdate({ ...node, title, summary });
    setEditing(false);
  };

  return (
    <div className="space-y-1">
      <div
        className="flex items-center gap-2 p-2 rounded-md hover:bg-accent group"
        style={{ paddingLeft: `${node.level * 20 + 8}px` }}
      >
        {node.children.length > 0 ? (
          <button onClick={() => setExpanded(!expanded)} className="p-0.5">
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        ) : (
          <span className="w-5" />
        )}

        {editing ? (
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="h-7 flex-1"
            onKeyDown={(e) => e.key === 'Enter' && handleSave()}
          />
        ) : (
          <span
            className="flex-1 text-sm cursor-pointer"
            onClick={() => setEditing(true)}
          >
            {node.title || '(无标题)'}
          </span>
        )}

        <div className="hidden group-hover:flex items-center gap-1">
          {editing && (
            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={handleSave}>
              <Save className="h-3 w-3" />
            </Button>
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onAddChild(node.id)}>
            <Plus className="h-3 w-3" />
          </Button>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onDelete(node.id)}>
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {editing && (
        <div style={{ paddingLeft: `${node.level * 20 + 36}px` }} className="pb-2">
          <Textarea
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="添加摘要..."
            rows={2}
            className="text-sm"
          />
        </div>
      )}

      {expanded && node.children.map((child) => (
        <OutlineNodeItem
          key={child.id}
          node={child}
          onUpdate={onUpdate}
          onDelete={onDelete}
          onAddChild={onAddChild}
        />
      ))}
    </div>
  );
}

export default function OutlinePage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const queryClient = useQueryClient();

  const { data: outline, isLoading } = useQuery({
    queryKey: ['outline', novelId],
    queryFn: () => api.outlines.get(novelId),
    enabled: !!novelId,
  });

  const [nodes, setNodes] = useState<OutlineNode[]>([]);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [importContent, setImportContent] = useState('');

  const saveMutation = useMutation({
    mutationFn: (newNodes: OutlineNode[]) => api.outlines.update(novelId, newNodes),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outline', novelId] });
      toast.success('大纲已保存');
    },
    onError: (err: Error) => toast.error('保存失败：' + err.message),
  });

  const importMutation = useMutation({
    mutationFn: (content: string) => api.outlines.import(novelId, content),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['outline', novelId] });
      setImportDialogOpen(false);
      setImportContent('');
      toast.success('大纲导入成功');
    },
  });

  if (isLoading) return <PageLoading />;

  const currentNodes = nodes.length > 0 ? nodes : outline?.nodes || [];

  const handleAddRoot = () => {
    const newNode: OutlineNode = {
      id: crypto.randomUUID(),
      title: '新章节',
      summary: '',
      children: [],
      level: 0,
    };
    setNodes([...currentNodes, newNode]);
  };

  const handleAddChild = (parentId: string) => {
    const addChild = (nodes: OutlineNode[]): OutlineNode[] =>
      nodes.map((n) => {
        if (n.id === parentId) {
          return {
            ...n,
            children: [
              ...n.children,
              { id: crypto.randomUUID(), title: '新节点', summary: '', children: [], level: n.level + 1 },
            ],
          };
        }
        return { ...n, children: addChild(n.children) };
      });
    setNodes(addChild(currentNodes));
  };

  const handleDeleteNode = (nodeId: string) => {
    const removeNode = (nodes: OutlineNode[]): OutlineNode[] =>
      nodes.filter((n) => n.id !== nodeId).map((n) => ({ ...n, children: removeNode(n.children) }));
    setNodes(removeNode(currentNodes));
  };

  const handleUpdateNode = (updatedNode: OutlineNode) => {
    const updateNode = (nodes: OutlineNode[]): OutlineNode[] =>
      nodes.map((n) => {
        if (n.id === updatedNode.id) return updatedNode;
        return { ...n, children: updateNode(n.children) };
      });
    setNodes(updateNode(currentNodes));
  };

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: outline?.title || '项目', href: `/projects/${novelId}` },
        { label: '大纲编辑' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">大纲编辑</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setImportDialogOpen(true)}>
            导入大纲
          </Button>
          <Button onClick={handleAddRoot}>
            <Plus className="h-4 w-4 mr-2" />
            添加根节点
          </Button>
          <Button
            onClick={() => saveMutation.mutate(currentNodes)}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? '保存中...' : '保存大纲'}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="p-4">
          {currentNodes.length === 0 ? (
            <EmptyState
              title="暂无大纲"
              description="点击「添加根节点」开始构建大纲，或导入已有大纲文本"
              action={{ label: '添加根节点', onClick: handleAddRoot }}
            />
          ) : (
            <div className="space-y-1">
              {currentNodes.map((node) => (
                <OutlineNodeItem
                  key={node.id}
                  node={node}
                  onUpdate={handleUpdateNode}
                  onDelete={handleDeleteNode}
                  onAddChild={handleAddChild}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={importDialogOpen} onOpenChange={setImportDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>导入大纲</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>粘贴大纲文本（支持 Markdown 标题层级）</Label>
            <Textarea
              value={importContent}
              onChange={(e) => setImportContent(e.target.value)}
              rows={12}
              placeholder="# 第一章&#10;## 1.1 开场&#10;## 1.2 冲突&#10;# 第二章..."
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportDialogOpen(false)}>取消</Button>
            <Button
              onClick={() => importMutation.mutate(importContent)}
              disabled={importMutation.isPending || !importContent}
            >
              {importMutation.isPending ? '导入中...' : '导入'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
