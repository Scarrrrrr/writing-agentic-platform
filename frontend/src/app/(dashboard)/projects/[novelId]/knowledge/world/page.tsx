'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit, Trash2 } from 'lucide-react';
import { api } from '@/lib/api-client';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  AlertDialogAction,
} from '@/components/ui/alert-dialog';
import { PageLoading } from '@/components/common/loading';
import { EmptyState } from '@/components/common/empty-state';
import { toast } from 'sonner';
import { AppBreadcrumb } from '@/components/layout/breadcrumb';
import { useNovel } from '@/hooks/use-novel';
import { WORLD_SETTING_CATEGORIES, WORLD_SETTING_CATEGORY_LABEL } from '@/types/character';
import type { WorldSetting, CreateWorldSettingDTO, WorldSettingCategory } from '@/types/character';

const emptyForm: CreateWorldSettingDTO = { title: '', category: 'other', content: '' };

export default function WorldSettingsPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const queryClient = useQueryClient();
  const { data: novel } = useNovel(novelId);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['world-settings', novelId],
    queryFn: () => api.worldSettings.list(novelId),
    enabled: !!novelId,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CreateWorldSettingDTO>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (data: CreateWorldSettingDTO) => api.worldSettings.create(novelId, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['world-settings', novelId] }); toast.success('设定已创建'); closeDialog(); },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateWorldSettingDTO> }) => api.worldSettings.update(novelId, id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['world-settings', novelId] }); toast.success('设定已更新'); closeDialog(); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.worldSettings.delete(novelId, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['world-settings', novelId] }); toast.success('设定已删除'); setDeleteId(null); },
  });

  const closeDialog = () => { setDialogOpen(false); setEditingId(null); setForm(emptyForm); };

  const handleEdit = (setting: WorldSetting) => {
    setForm({ title: setting.title, category: setting.category, content: setting.content });
    setEditingId(setting.id);
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!form.title.trim()) { toast.error('请输入设定名称'); return; }
    if (editingId) {
      updateMutation.mutate({ id: editingId, data: form });
    } else {
      createMutation.mutate(form);
    }
  };

  if (isLoading) return <PageLoading />;

  return (
    <div className="p-6 space-y-6">
      <AppBreadcrumb items={[
        { label: '我的作品', href: '/projects' },
        { label: novel?.title || '', href: `/projects/${novelId}` },
        { label: '知识库', href: `/projects/${novelId}/knowledge` },
        { label: '世界观管理' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">世界观管理</h1>
        <Button onClick={() => { setForm(emptyForm); setEditingId(null); setDialogOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />添加设定
        </Button>
      </div>

      {settings?.length === 0 && (
        <EmptyState title="暂无世界观设定" description="构建你的小说世界观，帮助 AI 理解故事背景" action={{ label: '添加设定', onClick: () => setDialogOpen(true) }} />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {settings?.map((setting: WorldSetting) => (
          <Card key={setting.id}>
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold">{setting.title}</h3>
                  <Badge variant="outline">{WORLD_SETTING_CATEGORY_LABEL[setting.category] ?? setting.category}</Badge>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(setting)}>
                    <Edit className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteId(setting.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              <p className="text-sm text-muted-foreground line-clamp-4">{setting.content}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? '编辑设定' : '添加世界观设定'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>设定名称 *</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="如：星域联邦" />
            </div>
            <div className="space-y-2">
              <Label>分类</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: (v as WorldSettingCategory) ?? 'other' })}>
                <SelectTrigger><SelectValue placeholder="选择分类" /></SelectTrigger>
                <SelectContent>
                  {WORLD_SETTING_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>详细描述 *</Label>
              <Textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={6} placeholder="设定描述..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>取消</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
              {editingId ? '保存修改' : '创建设定'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除这个世界观设定吗？此操作不可恢复。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)}>删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
