import { useState, useEffect, useMemo } from 'react';
import { Heart, Rss, MessageCircle, Eye, Plus, Image as ImageIcon, X, Pencil, Trash2, Users, User as UserIcon, Check } from 'lucide-react';
import { useApp } from '../store';
import EmptyState from './EmptyState';
import Memories from './Memories';
import { supabase } from '../supabaseClient';
import type { Post } from '../types';

type Tab = 'all' | 'mine';

export default function Feed() {
  const { posts, currentUser, uploadPhoto } = useApp();
  const [localPosts, setLocalPosts] = useState<Post[]>(posts);
  const [tab, setTab] = useState<Tab>('all');

  const [isCreating, setIsCreating] = useState(false);
  const [caption, setCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Редактирование
  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [commentsPostId, setCommentsPostId] = useState<number | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  useEffect(() => {
    setLocalPosts(posts);
  }, [posts]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleCreatePost = async () => {
    if (!currentUser) return;
    if (!caption.trim() && !photoFile) {
      alert('Напишите текст или прикрепите фото');
      return;
    }

    setSubmitting(true);
    try {
      let imageUrl = '';
      if (photoFile) {
        imageUrl = await uploadPhoto(photoFile, 'posts');
      }

      const { data, error } = await supabase
        .from('posts')
        .insert({
          user_id: currentUser.id,
          author_name: currentUser.full_name,
          avatar_url: currentUser.avatar_url,
          caption: caption,
          image_url: imageUrl || null,
          is_public: isPublic,
        })
        .select()
        .single();

      if (error) throw error;

      setLocalPosts([data as Post, ...localPosts]);
      setIsCreating(false);
      setCaption('');
      setPhotoFile(null);
      setPhotoPreview('');
    } catch (err: any) {
      alert('Ошибка публикации: ' + err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (postId: number) => {
    setLocalPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likes: p.likes + 1 } : p))
    );
    const post = localPosts.find((p) => p.id === postId);
    if (post) {
      await supabase.from('posts').update({ likes: post.likes + 1 }).eq('id', postId);
    }
  };

  // === УДАЛЕНИЕ ===
  const handleDelete = async (post: Post) => {
    if (!confirm('Удалить эту историю навсегда?')) return;
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    if (error) {
      alert('Ошибка удаления: ' + error.message);
      return;
    }
    setLocalPosts((prev) => prev.filter((p) => p.id !== post.id));
  };

  // === РЕДАКТИРОВАНИЕ ===
  const openEdit = (post: Post) => {
    setEditingPost(post);
    setEditCaption(post.caption);
    setEditIsPublic(post.is_public);
  };

  const handleSaveEdit = async () => {
    if (!editingPost) return;
    setSavingEdit(true);
    try {
      const { data, error } = await supabase
        .from('posts')
        .update({ caption: editCaption, is_public: editIsPublic })
        .eq('id', editingPost.id)
        .select()
        .single();
      if (error) throw error;
      setLocalPosts((prev) => prev.map((p) => (p.id === editingPost.id ? (data as Post) : p)));
      setEditingPost(null);
    } catch (err: any) {
      alert('Ошибка сохранения: ' + err.message);
    } finally {
      setSavingEdit(false);
    }
  };

  const openComments = async (postId: number) => {
    setCommentsPostId(postId);
    setLoadingComments(true);
    const { data } = await supabase
      .from('comments')
      .select('*')
      .eq('post_id', postId)
      .order('created_at', { ascending: true });
    setComments(data || []);
    setLoadingComments(false);

    await supabase.rpc('increment_views', { post_id: postId });
  };

  const handleAddComment = async () => {
    if (!currentUser || !commentsPostId || !newComment.trim()) return;

    const { data, error } = await supabase
      .from('comments')
      .insert({
        post_id: commentsPostId,
        user_id: currentUser.id,
        author_name: currentUser.full_name,
        avatar_url: currentUser.avatar_url,
        text: newComment.trim(),
      })
      .select()
      .single();

    if (!error && data) {
      setComments([...comments, data]);
      setNewComment('');
    }
  };

  // === ФИЛЬТРАЦИЯ ПО ТАБУ ===
  const visiblePosts = useMemo(() => {
    if (tab === 'mine') {
      return localPosts.filter((p) => p.user_id === currentUser?.id);
    }
    // Общая лента: публичные + свои (свои видны всегда)
    return localPosts.filter((p) => p.is_public || p.user_id === currentUser?.id);
  }, [localPosts, tab, currentUser?.id]);

  const myCount = localPosts.filter((p) => p.user_id === currentUser?.id).length;

  return (
    <div className="max-w-2xl mx-auto py-8 md:py-12 px-4 md:px-6 relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-serif text-3xl md:text-4xl text-bark dark:text-white">Истории семей</h2>
          <p className="text-bark/60 dark:text-white/60 text-sm mt-1">Делитесь моментами и общайтесь</p>
        </div>
        <button
          onClick={() => setIsCreating(true)}
          className="btn-primary flex items-center justify-center gap-2 w-full md:w-auto shadow-lg"
        >
          <Plus size={20} /> Создать историю
        </button>
      </div>

      {/* Табы: Общая / Мои */}
      <div className="flex gap-2 mb-6 bg-sage/10 dark:bg-white/5 rounded-2xl p-1">
        <button
          onClick={() => setTab('all')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 ${
            tab === 'all' ? 'bg-white dark:bg-[#232020] text-bark dark:text-white shadow-sm' : 'text-bark/60 dark:text-white/60 hover:text-bark'
          }`}
        >
          <Users size={16} /> Общая лента
        </button>
        <button
          onClick={() => setTab('mine')}
          className={`flex-1 py-2.5 rounded-xl text-sm font-medium transition flex items-center justify-center gap-2 ${
            tab === 'mine' ? 'bg-white dark:bg-[#232020] text-bark dark:text-white shadow-sm' : 'text-bark/60 dark:text-white/60 hover:text-bark'
          }`}
        >
          <UserIcon size={16} /> Мои публикации
          {myCount > 0 && (
            <span className="text-[11px] bg-terra/15 text-terra px-1.5 py-0.5 rounded-full font-bold">{myCount}</span>
          )}
        </button>
      </div>

      {/* Блок воспоминаний — только в общей ленте */}
      {tab === 'all' && <Memories />}

      {visiblePosts.length === 0 ? (
        <EmptyState
          icon={Rss}
          title={tab === 'mine' ? 'Вы ещё ничего не публиковали' : 'Пока тихо'}
          description={
            tab === 'mine'
              ? 'Нажмите «Создать историю», чтобы поделиться первым моментом.'
              : 'Нажмите «Создать историю», чтобы поделиться первым моментом.'
          }
        />
      ) : (
        <div className="space-y-6 md:space-y-8">
          {visiblePosts.map((p) => {
            const isMine = p.user_id === currentUser?.id;
            return (
              <article key={p.id} className="bg-white dark:bg-[#232020] rounded-2xl shadow-warm overflow-hidden border border-bark/5 dark:border-white/5 animate-fade-in">
                <div className="flex items-center gap-3 p-4">
                  <img src={p.avatar_url || ''} alt="" className="w-10 h-10 rounded-full object-cover ring-2 ring-white shadow bg-sage/10" />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-bark dark:text-white text-sm truncate">{p.author_name}</p>
                    <p className="text-xs text-bark/50 dark:text-white/50">{p.is_public ? 'Публичная история' : 'Только семья'}</p>
                  </div>

                  {/* Кнопки управления — только для своих */}
                  {isMine && (
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEdit(p)}
                        className="p-2 rounded-lg text-bark/50 hover:text-sage hover:bg-sage/10 transition"
                        title="Редактировать"
                      >
                        <Pencil size={16} />
                      </button>
                      <button
                        onClick={() => handleDelete(p)}
                        className="p-2 rounded-lg text-bark/50 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"
                        title="Удалить"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  )}
                </div>

                {p.image_url && <img src={p.image_url} alt="" className="w-full max-h-[500px] object-cover" />}

                <div className="p-4">
                  <p className="text-bark/80 dark:text-white/80 text-sm md:text-base mb-3 whitespace-pre-wrap">{p.caption}</p>

                  <div className="flex items-center gap-4 text-sm text-bark/60 dark:text-white/60 pt-3 border-t border-bark/5 dark:border-white/5">
                    <button onClick={() => handleLike(p.id)} className="flex items-center gap-1.5 hover:text-terra transition">
                      <Heart size={18} /> <span className="font-medium">{p.likes ?? 0}</span>
                    </button>
                    <button onClick={() => openComments(p.id)} className="flex items-center gap-1.5 hover:text-sage transition">
                      <MessageCircle size={18} /> Комментарии
                    </button>
                    <span className="flex items-center gap-1.5 ml-auto text-xs">
                      <Eye size={16} /> {p.views ?? 0}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Модалка создания поста */}
      {isCreating && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center p-4 border-b border-bark/10 dark:border-white/10">
              <h3 className="font-serif text-xl font-bold text-bark dark:text-white">Новая история</h3>
              <button onClick={() => setIsCreating(false)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-5 space-y-4">
              <textarea
                className="input h-32 resize-none"
                placeholder="Что нового в вашей семье?"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
              />

              <div className="flex items-center gap-3">
                <label className="cursor-pointer bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium transition">
                  <ImageIcon size={18} />
                  {photoFile ? 'Фото выбрано' : 'Прикрепить фото'}
                  <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
                </label>
                {photoPreview && (
                  <div className="relative">
                    <img src={photoPreview} className="h-12 w-12 object-cover rounded-lg" />
                    <button onClick={() => { setPhotoFile(null); setPhotoPreview(''); }} className="absolute -top-2 -right-2 bg-terra text-white rounded-full p-1"><X size={12} /></button>
                  </div>
                )}
              </div>

              {photoPreview && <img src={photoPreview} className="w-full max-h-60 object-contain rounded-xl bg-bark/5" />}

              <label className="flex items-center gap-2 text-sm text-bark/80 dark:text-white/80 bg-bark/5 dark:bg-white/5 p-3 rounded-xl cursor-pointer">
                <input type="checkbox" checked={isPublic} onChange={(e) => setIsPublic(e.target.checked)} className="w-4 h-4 accent-terra" />
                Показать в общей ленте (для всех)
              </label>

              <button onClick={handleCreatePost} disabled={submitting} className="btn-primary w-full">
                {submitting ? 'Публикация...' : 'Опубликовать'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Модалка редактирования */}
      {editingPost && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center p-4 border-b border-bark/10 dark:border-white/10">
              <h3 className="font-serif text-xl font-bold text-bark dark:text-white">Редактировать историю</h3>
              <button onClick={() => setEditingPost(null)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-5 space-y-4">
              {editingPost.image_url && (
                <img src={editingPost.image_url} className="w-full max-h-60 object-contain rounded-xl bg-bark/5" />
              )}
              <textarea
                className="input h-32 resize-none"
                placeholder="Текст истории..."
                value={editCaption}
                onChange={(e) => setEditCaption(e.target.value)}
              />
              <label className="flex items-center gap-2 text-sm text-bark/80 dark:text-white/80 bg-bark/5 dark:bg-white/5 p-3 rounded-xl cursor-pointer">
                <input type="checkbox" checked={editIsPublic} onChange={(e) => setEditIsPublic(e.target.checked)} className="w-4 h-4 accent-terra" />
                Показать в общей ленте (для всех)
              </label>
              <div className="flex gap-2">
                <button onClick={() => setEditingPost(null)} className="flex-1 py-3 rounded-2xl bg-bark/5 dark:bg-white/5 text-bark dark:text-white font-medium hover:bg-bark/10 transition">
                  Отмена
                </button>
                <button onClick={handleSaveEdit} disabled={savingEdit} className="btn-primary flex-1 flex items-center justify-center gap-2">
                  {savingEdit ? 'Сохранение...' : <><Check size={18} /> Сохранить</>}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Модалка комментариев — без изменений */}
      {commentsPostId && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4">
          <div className="bg-white dark:bg-[#232020] w-full md:max-w-lg h-[80vh] md:h-auto md:max-h-[80vh] rounded-t-3xl md:rounded-3xl flex flex-col shadow-2xl animate-slide-up">
            <div className="p-4 border-b border-bark/10 dark:border-white/10 flex justify-between items-center">
              <h3 className="font-serif text-lg font-bold text-bark dark:text-white">Комментарии</h3>
              <button onClick={() => setCommentsPostId(null)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={20} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-cream/30 dark:bg-black/20">
              {loadingComments ? (
                <p className="text-center text-sm text-bark/50 mt-10">Загрузка...</p>
              ) : comments.length === 0 ? (
                <p className="text-center text-sm text-bark/50 mt-10">Пока нет комментариев. Будьте первым!</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="flex gap-3">
                    <img src={c.avatar_url} className="w-8 h-8 rounded-full object-cover shadow-sm" />
                    <div className="bg-white dark:bg-[#1a1715] rounded-2xl rounded-tl-none p-3 shadow-sm border border-bark/5 dark:border-white/5 max-w-[85%]">
                      <p className="text-xs font-bold text-bark dark:text-white mb-1">{c.author_name}</p>
                      <p className="text-sm text-bark/80 dark:text-white/80 leading-relaxed">{c.text}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-bark/10 dark:border-white/10 bg-white dark:bg-[#232020] rounded-b-3xl">
              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Написать комментарий..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddComment()}
                />
                <button onClick={handleAddComment} className="btn-primary px-5">Отпр.</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}