'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit, Trash2, X } from 'lucide-react';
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
import type { Character, CreateCharacterDTO, CharacterRole } from '@/types/character';
import { CHARACTER_ROLES } from '@/types/character';

const emptyForm: CreateCharacterDTO = { name: '', role: 'supporting', description: '', personality: '', background: '', tags: [] };

export default function CharactersPage() {
  const params = useParams();
  const novelId = params.novelId as string;
  const queryClient = useQueryClient();
  const { data: novel } = useNovel(novelId);

  const { data: characters, isLoading } = useQuery({
    queryKey: ['characters', novelId],
    queryFn: () => api.characters.list(novelId),
    enabled: !!novelId,
  });

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<CreateCharacterDTO>(emptyForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: (data: CreateCharacterDTO) => api.characters.create(novelId, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['characters', novelId] }); toast.success('角色已创建'); closeDialog(); },
  });
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Partial<CreateCharacterDTO> }) => api.characters.update(novelId, id, data),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['characters', novelId] }); toast.success('角色已更新'); closeDialog(); },
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.characters.delete(novelId, id),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['characters', novelId] }); toast.success('角色已删除'); setDeleteId(null); },
  });

  const closeDialog = () => { setDialogOpen(false); setEditingId(null); setForm(emptyForm); };

  const handleEdit = (char: Character) => {
    setForm({ name: char.name, role: char.role, description: char.description || '', personality: char.personality || '', background: char.background || '', tags: char.tags || [] });
    setEditingId(char.id);
    setDialogOpen(true);
  };

  const handleSave = () => {
    if (!form.name.trim()) { toast.error('请输入角色名称'); return; }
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
        { label: '角色管理' },
      ]} />

      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">角色管理</h1>
        <Button onClick={() => { setForm(emptyForm); setEditingId(null); setDialogOpen(true); }}>
          <Plus className="h-4 w-4 mr-2" />添加角色
        </Button>
      </div>

      {characters?.length === 0 && (
        <EmptyState title="暂无角色" description="添加小说中的角色设定，帮助 AI 保持角色一致性" action={{ label: '添加角色', onClick: () => setDialogOpen(true) }} />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {characters?.map((char: Character) => (
          <Card key={char.id} className="relative">
            <CardContent className="p-4 space-y-2">
              <div className="flex items-start justify-between">
                <h3 className="font-semibold">{char.name}</h3>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => handleEdit(char)}>
                    <Edit className="h-3 w-3" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDeleteId(char.id)}>
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              </div>
              {char.description && <p className="text-sm text-muted-foreground line-clamp-3">{char.description}</p>}
              {char.personality && <p className="text-xs text-muted-foreground">性格：{char.personality}</p>}
              {char.tags && char.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {char.tags.map((tag) => <Badge key={tag} variant="secondary" className="text-xs">{tag}</Badge>)}
                </div>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={dialogOpen} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? '编辑角色' : '添加角色'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>角色名称 *</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="如：张三" />
            </div>
            <div className="space-y-2">
              <Label>角色定位</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: (v as CharacterRole) })}>
                <SelectTrigger><SelectValue placeholder="选择角色定位" /></SelectTrigger>
                <SelectContent>
                  {CHARACTER_ROLES.map((r) => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>角色描述 *</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} placeholder="外貌、身份、核心特征..." />
            </div>
            <div className="space-y-2">
              <Label>性格特点</Label>
              <Textarea value={form.personality} onChange={(e) => setForm({ ...form, personality: e.target.value })} rows={2} placeholder="性格描述..." />
            </div>
            <div className="space-y-2">
              <Label>背景故事</Label>
              <Textarea value={form.background} onChange={(e) => setForm({ ...form, background: e.target.value })} rows={3} placeholder="角色的过往经历..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>取消</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending || updateMutation.isPending}>
              {editingId ? '保存修改' : '创建角色'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确定要删除这个角色吗？此操作不可恢复。</AlertDialogDescription>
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
