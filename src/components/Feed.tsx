import { useState, useEffect } from 'react';
import { Heart, Rss, MessageCircle, Eye, Plus, Image as ImageIcon, X, Pencil, Trash2, Check } from 'lucide-react';
import { useApp } from '../store';
import EmptyState from './EmptyState';
import Memories from './Memories';
import { supabase } from '../supabaseClient';
import type { Post, Profile } from '../types';
import ProfileModal from './ProfileModal';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';

export default function Feed() {
  const { posts, currentUser, uploadPhoto, toggleLike, getCommentsCount } = useApp();
  const { toast } = useToast();
  const { t } = useI18n();
  const [localPosts, setLocalPosts] = useState<Post[]>(posts);

  const [isCreating, setIsCreating] = useState(false);
  const [caption, setCaption] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [editingPost, setEditingPost] = useState<Post | null>(null);
  const [editCaption, setEditCaption] = useState('');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  const [commentsPostId, setCommentsPostId] = useState<number | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');
  const [loadingComments, setLoadingComments] = useState(false);

  const [commentProfile, setCommentProfile] = useState<Profile | null>(null);
  const [pendingLikes, setPendingLikes] = useState<Set<number>>(() => new Set());

  useEffect(() => { setLocalPosts(posts); }, [posts]);

  useEffect(() => {
    const enrichPosts = async () => {
      if (!currentUser) return;
      const enriched = await Promise.all(
        posts.map(async (p) => {
          const { data: like } = await supabase
            .from('post_likes')
            .select('id')
            .eq('post_id', p.id)
            .eq('user_id', currentUser.id)
            .maybeSingle();
          const commentsCount = await getCommentsCount(p.id);
          return { ...p, is_liked_by_me: !!like, comments_count: commentsCount };
        })
      );
      setLocalPosts(enriched);
    };
    if (posts.length > 0 && currentUser) enrichPosts();
  }, [posts, currentUser, getCommentsCount]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setPhotoFile(file); setPhotoPreview(URL.createObjectURL(file)); }
  };

  const handleCreatePost = async () => {
    if (!currentUser) return;
    if (!caption.trim() && !photoFile) { alert('Напишите текст или прикрепите фото'); return; }
    setSubmitting(true);
    try {
      let imageUrl = '';
      if (photoFile) imageUrl = await uploadPhoto(photoFile, 'posts');
      const { data, error } = await supabase.from('posts').insert({
        user_id: currentUser.id, author_name: currentUser.full_name, avatar_url: currentUser.avatar_url,
        caption: caption, image_url: imageUrl || null, is_public: isPublic,
      }).select().single();
      if (error) throw error;
      setLocalPosts([data as Post, ...localPosts]);
      setIsCreating(false); setCaption(''); setPhotoFile(null); setPhotoPreview('');
    } catch (err: any) { alert('Ошибка публикации: ' + err.message); }
    finally { setSubmitting(false); }
  };

  const handleLike = async (postId: number) => {
    if (!currentUser || pendingLikes.has(postId)) return;
    const target = localPosts.find((post) => post.id === postId);
    if (!target) return;
    const wasLiked = !!target.is_liked_by_me;
    setPendingLikes((prev) => new Set(prev).add(postId));
    setLocalPosts((prev) =>
      prev.map((post) => post.id === postId
        ? { ...post, is_liked_by_me: !wasLiked, likes: Math.max(0, post.likes + (wasLiked ? -1 : 1)) }
        : post)
    );
    try {
      const { liked, likes } = await toggleLike(postId);
      setLocalPosts((prev) => prev.map((p) => p.id === postId ? { ...p, is_liked_by_me: liked, likes } : p));
    } catch (error) {
      setLocalPosts((prev) => prev.map((post) => post.id === postId
        ? { ...post, is_liked_by_me: wasLiked, likes: target.likes }
        : post));
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setPendingLikes((prev) => {
        const next = new Set(prev);
        next.delete(postId);
        return next;
      });
    }
  };

  const handleDelete = async (post: Post) => {
    if (!confirm('Удалить эту историю навсегда?')) return;
    const { error } = await supabase.from('posts').delete().eq('id', post.id);
    if (error) { alert('Ошибка удаления: ' + error.message); return; }
    setLocalPosts((prev) => prev.filter((p) => p.id !== post.id));
  };

  const openEdit = (post: Post) => { setEditingPost(post); setEditCaption(post.caption); setEditIsPublic(post.is_public); };

  const handleSaveEdit = async () => {
    if (!editingPost) return;
    setSavingEdit(true);
    try {
      const { data, error } = await supabase.from('posts').update({ caption: editCaption, is_public: editIsPublic }).eq('id', editingPost.id).select().single();
      if (error) throw error;
      setLocalPosts((prev) => prev.map((p) => (
        p.id === editingPost.id
          ? { ...p, ...(data as Post), is_liked_by_me: p.is_liked_by_me, comments_count: p.comments_count }
          : p
      )));
      setEditingPost(null);
    } catch (err: any) { alert('Ошибка сохранения: ' + err.message); }
    finally { setSavingEdit(false); }
  };

  const openComments = async (postId: number) => {
    setCommentsPostId(postId);
    setLoadingComments(true);
    const { data } = await supabase.from('comments').select('*').eq('post_id', postId).order('created_at', { ascending: true });
    setComments(data || []);
    setLoadingComments(false);
    await supabase.rpc('increment_views', { post_id: postId });
  };

  const handleAddComment = async () => {
    if (!currentUser || !commentsPostId || !newComment.trim()) return;
    const { data, error } = await supabase.from('comments').insert({
      post_id: commentsPostId, user_id: currentUser.id, author_name: currentUser.full_name,
      avatar_url: currentUser.avatar_url, text: newComment.trim(),
    }).select().single();
    if (!error && data) {
      setComments([...comments, data]);
      setNewComment('');
      setLocalPosts((prev) => prev.map((p) => p.id === commentsPostId ? { ...p, comments_count: (p.comments_count || 0) + 1 } : p));
    }
  };

  const openProfileFromComment = async (userId: string) => {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (error) {
      toast(`${t('common.error')}: ${error.message}`, 'error');
      return;
    }
    if (!data) {
      toast(t('common.error'), 'error');
      return;
    }
    setCommentProfile(data as Profile);
  };

  const visiblePosts = localPosts.filter((p) => p.is_public || p.user_id === currentUser?.id);

  return (
    <div className="max-w-2xl mx-auto py-8 md:py-12 px-4 md:px-6 relative">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-serif text-3xl md:text-4xl text-bark dark:text-white">Истории семей</h2>
          <p className="text-bark/60 dark:text-white/60 text-sm mt-1">Делитесь моментами и общайтесь</p>
        </div>
        <button onClick={() => setIsCreating(true)} className="btn-primary flex items-center justify-center gap-2 w-full md:w-auto shadow-lg">
          <Plus size={20} /> Создать историю
        </button>
      </div>

      <Memories />

      {visiblePosts.length === 0 ? (
        <EmptyState icon={Rss} title="Пока тихо" description="Нажмите «Создать историю», чтобы поделиться первым моментом." />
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
                  {isMine && (
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(p)} className="p-2 rounded-lg text-bark/50 hover:text-sage hover:bg-sage/10 transition"><Pencil size={16} /></button>
                      <button onClick={() => handleDelete(p)} className="p-2 rounded-lg text-bark/50 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 transition"><Trash2 size={16} /></button>
                    </div>
                  )}
                </div>

                {p.image_url && <img src={p.image_url} alt="" className="w-full max-h-[500px] object-cover" />}

                <div className="p-4">
                  <p className="text-bark/80 dark:text-white/80 text-sm md:text-base mb-3 whitespace-pre-wrap">{p.caption}</p>
                  <div className="flex items-center gap-4 text-sm text-bark/60 dark:text-white/60 pt-3 border-t border-bark/5 dark:border-white/5">
                    <button onClick={() => void handleLike(p.id)} disabled={pendingLikes.has(p.id)} className={`flex items-center gap-1.5 transition active:scale-90 disabled:opacity-60 ${p.is_liked_by_me ? 'text-red-500' : 'hover:text-terra'}`}>
                      <Heart size={18} fill={p.is_liked_by_me ? 'currentColor' : 'none'} /> <span className="font-medium">{p.likes ?? 0}</span>
                    </button>
                    <button onClick={() => openComments(p.id)} className="flex items-center gap-1.5 hover:text-sage transition">
                      <MessageCircle size={18} /> {p.comments_count ?? 0}
                    </button>
                    <span className="flex items-center gap-1.5 ml-auto text-xs"><Eye size={16} /> {p.views ?? 0}</span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {isCreating && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center p-4 border-b border-bark/10 dark:border-white/10">
              <h3 className="font-serif text-xl font-bold text-bark dark:text-white">Новая история</h3>
              <button onClick={() => setIsCreating(false)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-5 space-y-4">
              <textarea className="input h-32 resize-none" placeholder="Что нового в вашей семье?" value={caption} onChange={(e) => setCaption(e.target.value)} />
              <div className="flex items-center gap-3">
                <label className="cursor-pointer bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage px-4 py-2 rounded-xl flex items-center gap-2 text-sm font-medium transition">
                  <ImageIcon size={18} /> {photoFile ? 'Фото выбрано' : 'Прикрепить фото'}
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
              <button onClick={handleCreatePost} disabled={submitting} className="btn-primary w-full">{submitting ? 'Публикация...' : 'Опубликовать'}</button>
            </div>
          </div>
        </div>
      )}

      {editingPost && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center p-4 border-b border-bark/10 dark:border-white/10">
              <h3 className="font-serif text-xl font-bold text-bark dark:text-white">Редактировать историю</h3>
              <button onClick={() => setEditingPost(null)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-5 space-y-4">
              {editingPost.image_url && <img src={editingPost.image_url} className="w-full max-h-60 object-contain rounded-xl bg-bark/5" />}
              <textarea className="input h-32 resize-none" placeholder="Текст истории..." value={editCaption} onChange={(e) => setEditCaption(e.target.value)} />
              <label className="flex items-center gap-2 text-sm text-bark/80 dark:text-white/80 bg-bark/5 dark:bg-white/5 p-3 rounded-xl cursor-pointer">
                <input type="checkbox" checked={editIsPublic} onChange={(e) => setEditIsPublic(e.target.checked)} className="w-4 h-4 accent-terra" />
                Показать в общей ленте (для всех)
              </label>
              <div className="flex gap-2">
                <button onClick={() => setEditingPost(null)} className="flex-1 py-3 rounded-2xl bg-bark/5 dark:bg-white/5 text-bark dark:text-white font-medium hover:bg-bark/10 transition">Отмена</button>
                <button onClick={handleSaveEdit} disabled={savingEdit} className="btn-primary flex-1 flex items-center justify-center gap-2">{savingEdit ? 'Сохранение...' : <><Check size={18} /> Сохранить</>}</button>
              </div>
            </div>
          </div>
        </div>
      )}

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
                    <img src={c.avatar_url} className="w-8 h-8 rounded-full object-cover shadow-sm cursor-pointer hover:ring-2 ring-sage transition" onClick={() => openProfileFromComment(c.user_id)} />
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
                <input className="input" placeholder="Написать комментарий..." value={newComment} onChange={(e) => setNewComment(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleAddComment()} />
                <button onClick={handleAddComment} className="btn-primary px-5">Отпр.</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {commentProfile && (
        <ProfileModal profile={commentProfile} onClose={() => setCommentProfile(null)} />
      )}
    </div>
  );
}