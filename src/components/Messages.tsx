import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send, ArrowLeft, Search, UserPlus, Phone, Pin, PinOff, Bookmark,
  BookmarkCheck, Loader2, PhoneIncoming, Pencil, Trash2, Check,
} from 'lucide-react'; // FIX: убран неиспользуемый X
import { useApp } from '../store';
import type { FavoriteItem } from '../store';
import { useCall } from '../context/CallContext';
import { useToast } from '../context/ToastContext';
import { useI18n } from '../i18n';
import type { ChatUser, Message } from '../types';
import { supabase } from '../supabaseClient';
import { formatLastSeen } from '../utils/onlineStatus';
import { initialsAvatar } from '../utils';
import { ChatsSkeleton } from './Skeleton';

function avatarOf(user: { avatar_url?: string; full_name?: string }): string {
  return user.avatar_url || initialsAvatar(user.full_name || '?');
}

export default function Messages() {
  const {
    currentUser, onlineUsers, getAllUsers, getMessages, sendMessage, markMessagesAsRead,
    searchUserByPublicId, getFavorites, pinContact, unpinContact, pinMessage, unpinMessage,
    updateMessage, deleteMessage,
  } = useApp();
  const { callPeer, status: callStatus, busy } = useCall();
  const { t, formatTime } = useI18n();
  const { toast } = useToast();

  const [users, setUsers] = useState<ChatUser[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favOpen, setFavOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [callError, setCallError] = useState('');

  const [searchId, setSearchId] = useState('');
  const [searchResult, setSearchResult] = useState<ChatUser | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  // === «Избранное» как чат с самим собой ===
  const [selfMessages, setSelfMessages] = useState<Message[]>([]);
  const [selfInput, setSelfInput] = useState('');
  const [selfSending, setSelfSending] = useState(false);
  const [selfLoading, setSelfLoading] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editText, setEditText] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const selfEndRef = useRef<HTMLDivElement>(null);

  const refreshFavorites = useCallback(() => {
    getFavorites().then(setFavorites).catch(() => setFavorites([]));
  }, [getFavorites]);

  useEffect(() => {
    getAllUsers()
      .then(setUsers)
      .finally(() => setLoading(false));
    refreshFavorites();
  }, [getAllUsers, refreshFavorites]);

  const pinnedIds = useMemo(
    () => new Set(favorites.filter((f) => f.type === 'contact' && f.target_user_id).map((f) => f.target_user_id!)),
    [favorites],
  );
  const savedMessageIds = useMemo(
    () => new Set(favorites.filter((f) => f.type === 'message' && f.target_id != null).map((f) => f.target_id!)),
    [favorites],
  );

  const orderedUsers = useMemo(() => {
    const withFlag = users.map((u) => ({ u, pinned: pinnedIds.has(u.id) }));
    return withFlag.sort((a, b) => Number(b.pinned) - Number(a.pinned)).map((x) => x.u);
  }, [users, pinnedIds]);

  // Обычный чат
  useEffect(() => {
    if (!selectedUser) return;

    getMessages(selectedUser.id).then(setMessages);
    markMessagesAsRead(selectedUser.id);

    const channel = supabase.channel('chat-' + selectedUser.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (payload) => {
        const newMsg = payload.new as Message;
        if (
          (newMsg.sender_id === currentUser?.id && newMsg.receiver_id === selectedUser.id) ||
          (newMsg.sender_id === selectedUser.id && newMsg.receiver_id === currentUser?.id)
        ) {
          setMessages((prev) => (prev.some((m) => m.id === newMsg.id) ? prev : [...prev, newMsg]));
          if (newMsg.receiver_id === currentUser?.id) markMessagesAsRead(selectedUser.id);
        }
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [selectedUser, currentUser?.id, getMessages, markMessagesAsRead]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // === Загрузка «Избранного» (заметок себе) ===
  useEffect(() => {
    if (!favOpen || !currentUser) return;
    let cancelled = false;
    setSelfLoading(true);
    getMessages(currentUser.id)
      .then((list) => { if (!cancelled) setSelfMessages(list); })
      .finally(() => { if (!cancelled) setSelfLoading(false); });

    const channel = supabase.channel('self-notes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${currentUser.id}` },
        (payload) => {
          const m = payload.new as Message;
          if (m.sender_id === currentUser.id) {
            setSelfMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
          }
        },
      )
      .subscribe();

    return () => { cancelled = true; supabase.removeChannel(channel); };
  }, [favOpen, currentUser?.id, getMessages]);

  useEffect(() => {
    selfEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [selfMessages]);

  const handleSend = async () => {
    if (!selectedUser || !newMessage.trim()) return;
    setSending(true);
    const text = newMessage.trim();
    setNewMessage('');
    try {
      await sendMessage(selectedUser.id, text);
    } catch (err: any) {
      setNewMessage(text);
      toast(`${t('common.error')}: ${err?.message ?? err}`, 'error');
    } finally {
      setSending(false);
    }
  };

  // === Отправка заметки себе ===
  const handleSendSelf = async () => {
    if (!currentUser || !selfInput.trim()) return;
    setSelfSending(true);
    const text = selfInput.trim();
    setSelfInput('');
    try {
      await sendMessage(currentUser.id, text);
      const fresh = await getMessages(currentUser.id);
      setSelfMessages(fresh);
    } catch (err: any) {
      setSelfInput(text);
      toast(`${t('common.error')}: ${err?.message ?? err}`, 'error');
    } finally {
      setSelfSending(false);
    }
  };

  const startEdit = (m: Message) => {
    setEditingId(m.id);
    setEditText(m.text);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditText('');
  };

  const saveEdit = async (id: number) => {
    if (!editText.trim()) return;
    try {
      await updateMessage(id, editText);
      setSelfMessages((prev) => prev.map((m) => (m.id === id ? { ...m, text: editText.trim() } : m)));
      cancelEdit();
    } catch (err: any) {
      toast(`${t('common.error')}: ${err?.message ?? err}`, 'error');
    }
  };

  const removeSelf = async (id: number) => {
    if (!confirm(t('messages.deleteNoteConfirm') ?? 'Удалить заметку?')) return;
    try {
      await deleteMessage(id);
      setSelfMessages((prev) => prev.filter((m) => m.id !== id));
    } catch (err: any) {
      toast(`${t('common.error')}: ${err?.message ?? err}`, 'error');
    }
  };

  const handleSearch = async () => {
    if (!searchId.trim()) return;
    setSearching(true);
    setSearchError('');
    setSearchResult(null);
    try {
      const user = await searchUserByPublicId(searchId);
      if (!user) setSearchError(t('messages.notFound'));
      else if (user.id === currentUser?.id) setSearchError(t('messages.selfId'));
      else setSearchResult(user);
    } catch {
      setSearchError(t('common.error'));
    } finally {
      setSearching(false);
    }
  };

  const startChat = (user: ChatUser) => {
    setSelectedUser(user);
    setFavOpen(false);
    setSearchResult(null);
    setSearchId('');
    setSearchError('');
  };

  const openFavorites = () => {
    setFavOpen(true);
    setSelectedUser(null);
    setSearchResult(null);
    setSearchId('');
    setSearchError('');
    setEditingId(null);
  };

  const closeChat = () => {
    setSelectedUser(null);
    setFavOpen(false);
    setEditingId(null);
  };

  const togglePinContact = async (user: ChatUser) => {
    try {
      if (pinnedIds.has(user.id)) await unpinContact(user.id);
      else await pinContact(user.id, user.full_name);
      refreshFavorites();
    } catch {
      toast(t('common.error'), 'error');
    }
  };

  const toggleSaveMessage = async (msg: Message) => {
    if (!selectedUser) return;
    try {
      if (savedMessageIds.has(msg.id)) await unpinMessage(msg.id);
      else await pinMessage(msg.id, selectedUser.id, msg.text.slice(0, 160));
      refreshFavorites();
    } catch {
      toast(t('common.error'), 'error');
    }
  };

  const startCall = (user: ChatUser) => {
    setCallError('');
    if (busy) return;
    if (!user.id) return;
    void callPeer(user.id, user.full_name);
  };

  const isOnline = (userId: string) => onlineUsers.includes(userId);

  if (loading) {
    return (
      <div className="chat-frame flex flex-col md:flex-row overflow-hidden rounded-[2rem] bg-white dark:bg-[#232020] shadow-warm border border-bark/5 dark:border-white/5">
        <div className="w-full md:w-80 border-r border-bark/10 dark:border-white/10 shrink-0">
          <div className="p-3 border-b border-bark/10 dark:border-white/10">
            <div className="skeleton h-10 rounded-xl" />
          </div>
          <ChatsSkeleton />
        </div>
        <div className="hidden md:flex flex-1 items-center justify-center">
          <div className="skeleton w-24 h-24 rounded-full" />
        </div>
      </div>
    );
  }

  const savedItemsCount = favorites.filter((f) => f.type === 'message').length;

  return (
    <div className="max-w-6xl mx-auto py-5 md:py-8 px-2 md:px-4">
      <div className="mb-5">
        <h2 className="font-serif text-3xl md:text-5xl text-bark dark:text-white">{t('messages.title')}</h2>
        <p className="text-bark/60 dark:text-white/60 text-sm mt-1">{t('messages.subtitle')}</p>
      </div>

      <div className="chat-frame flex flex-col md:flex-row overflow-hidden">

        {/* Левая панель */}
        <div className={`w-full md:w-80 border-r border-bark/10 dark:border-white/10 flex flex-col shrink-0 ${selectedUser || favOpen ? 'hidden md:flex' : 'flex'}`}>

          {/* Поиск по ID */}
          <div className="p-3 border-b border-bark/10 dark:border-white/10 bg-amber-50/50 dark:bg-amber-900/10">
            <div className="flex items-center gap-1 mb-2">
              <UserPlus size={14} className="text-amber-600" />
              <p className="text-xs font-medium text-amber-700 dark:text-amber-400">{t('messages.findBy')}</p>
            </div>
            <div className="flex gap-1">
              <input
                type="text"
                placeholder={t('messages.idPlaceholder')}
                value={searchId}
                onChange={(e) => setSearchId(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                className="input text-xs py-2 px-2 flex-1 font-mono uppercase"
                inputMode="text"
              />
              <button onClick={handleSearch} disabled={searching} className="px-3 py-2 rounded-xl bg-amber-500 text-white text-xs font-medium hover:bg-amber-600 transition min-h-[38px]">
                {searching ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />}
              </button>
            </div>
            {searchError && <p className="text-xs text-red-500 mt-1">{searchError}</p>}
            {searchResult && (
              <div className="mt-2 bg-white dark:bg-black/30 rounded-lg p-2 flex items-center gap-2 border border-amber-200 animate-fade-in">
                <img src={avatarOf(searchResult)} className="w-8 h-8 rounded-full object-cover" alt="" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-bark dark:text-white truncate">{searchResult.full_name}</p>
                  <p className="text-[10px] text-amber-600 font-mono">{searchResult.public_id}</p>
                </div>
                <button onClick={() => startChat(searchResult)} className="text-xs bg-sage text-white px-2 py-1 rounded-lg min-h-[30px]">
                  {t('common.open')}
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto">
            {/* «Избранное» — первым в списке */}
            <button
              onClick={openFavorites}
              className={`group w-full flex items-center gap-3 px-3 py-2.5 transition text-left border-l-4 tap-scale ${
                favOpen ? 'bg-sage/15 border-terra' : 'border-transparent hover:bg-cream dark:hover:bg-black/30'
              }`}
            >
              <span className="relative shrink-0">
                <span className="w-10 h-10 rounded-full bg-gradient-to-br from-sage to-terra text-white flex items-center justify-center shadow-sm">
                  <Bookmark size={18} />
                </span>
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium text-sm text-bark dark:text-white truncate">{t('messages.favorites')}</span>
                <span className="block text-xs text-bark/50 dark:text-white/50 truncate">
                  {t('messages.savedHint')}
                </span>
              </span>
              {savedItemsCount > 0 && (
                <span className="text-[10px] bg-terra text-white rounded-full px-1.5 py-0.5 leading-none shrink-0">{savedItemsCount}</span>
              )}
            </button>

            {orderedUsers.length === 0 ? (
              <p className="p-6 text-center text-sm text-bark/50 dark:text-white/50">{t('messages.noContacts')}</p>
            ) : (
              <>
                <div className="px-4 pt-3 pb-1 text-[10px] uppercase tracking-wider font-semibold text-bark/40 dark:text-white/40">
                  {t('messages.contacts').replace('{count}', String(orderedUsers.length))}
                </div>
                {orderedUsers.map((u, i) => (
                  <ContactRow
                    key={u.id}
                    user={u}
                    online={isOnline(u.id)}
                    active={selectedUser?.id === u.id}
                    pinned={pinnedIds.has(u.id)}
                    onSelect={() => setSelectedUser(u)}
                    onPin={() => void togglePinContact(u)}
                    index={i}
                  />
                ))}
              </>
            )}
          </div>
        </div>

        {/* Правая панель */}
        <div className={`flex-1 flex flex-col min-w-0 ${!selectedUser && !favOpen ? 'hidden md:flex' : 'flex'}`}>
          {favOpen ? (
            <>
              {/* Шапка Избранного */}
              <div className="p-3 md:p-4 border-b border-bark/10 dark:border-white/10 bg-cream/50 dark:bg-black/20 flex items-center gap-3">
                <button onClick={closeChat} className="md:hidden p-2 -ml-2 text-bark/60 hover:text-bark dark:text-white/60" aria-label={t('common.back')}>
                  <ArrowLeft size={20} />
                </button>
                <span className="w-10 h-10 rounded-full bg-gradient-to-br from-sage to-terra text-white flex items-center justify-center shrink-0">
                  <Bookmark size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-bark dark:text-white truncate">{t('messages.favorites')}</p>
                  <p className="text-xs text-bark/50 dark:text-white/50">{t('messages.savedHint')}</p>
                </div>
              </div>

              {/* Лента заметок себе */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#faf6f0] dark:bg-[#1a1715]">
                {selfLoading ? (
                  <p className="text-center text-sm text-bark/40 dark:text-white/40 mt-10">{t('common.loading')}</p>
                ) : selfMessages.length === 0 ? (
                  <div className="text-center mt-10">
                    <div className="text-5xl mb-3">🔖</div>
                    <p className="text-sm text-bark/40 dark:text-white/40">{t('messages.noFavorites')}</p>
                    <p className="text-xs text-bark/40 dark:text-white/40 mt-1">{t('messages.savedHint')}</p>
                  </div>
                ) : (
                  selfMessages.map((m, index) => {
                    const isEditing = editingId === m.id;
                    return (
                      <div
                        key={m.id}
                        className="group flex items-end gap-1.5 justify-end"
                        style={{ animation: `fadeInUp 0.3s ease-out ${Math.min(index * 0.03, 0.4)}s both` }}
                      >
                        {isEditing ? (
                          <div className="max-w-[85%] w-full bg-white dark:bg-[#232020] border border-bark/10 dark:border-bark/10 rounded-2xl px-3 py-2 shadow-sm">
                            <textarea
                              className="input text-sm h-20 resize-none"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              autoFocus
                            />
                            <div className="flex gap-2 justify-end mt-2">
                              <button onClick={cancelEdit} className="px-3 py-1.5 rounded-lg text-xs bg-bark/5 dark:bg-white/5 text-bark dark:text-white">
                                {t('common.cancel')}
                              </button>
                              <button onClick={() => void saveEdit(m.id)} className="px-3 py-1.5 rounded-lg text-xs bg-sage text-white flex items-center gap-1">
                                <Check size={13} /> {t('common.save')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="p-2 rounded-lg shrink-0 transition text-bark/30 dark:text-white/30 hover:text-terra hover:bg-terra/10 hoverable:opacity-0 hoverable:group-hover:opacity-100">
                              <button onClick={() => startEdit(m)} title={t('common.edit')} aria-label={t('common.edit')} className="block">
                                <Pencil size={14} />
                              </button>
                              <button onClick={() => void removeSelf(m.id)} title={t('common.delete')} aria-label={t('common.delete')} className="block mt-1">
                                <Trash2 size={14} />
                              </button>
                            </div>
                            <div className="max-w-[78%] px-4 py-2.5 rounded-2xl shadow-sm bg-terra text-white rounded-br-sm">
                              <p className="text-sm whitespace-pre-wrap break-words">{m.text}</p>
                              <p className="text-[10px] mt-1 text-white/70">{formatTime(m.created_at)}</p>
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={selfEndRef} />
              </div>

              {/* Поле ввода заметки */}
              <div className="p-3 border-t border-bark/10 dark:border-white/10 bg-white dark:bg-[#232020]">
                <div className="flex gap-2">
                  <input
                    className="input flex-1"
                    placeholder={t('messages.notePlaceholder') ?? 'Заметка для себя...'}
                    value={selfInput}
                    onChange={(e) => setSelfInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSendSelf(); } }}
                    disabled={selfSending}
                    enterKeyHint="send"
                  />
                  <button onClick={() => void handleSendSelf()} disabled={selfSending || !selfInput.trim()} className="btn-primary px-4 shrink-0">
                    {selfSending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </>
          ) : !selectedUser ? (
            <div className="flex-1 flex items-center justify-center text-center p-6">
              <div>
                <div className="text-6xl mb-4 animate-float">💬</div>
                <p className="font-serif text-xl text-bark dark:text-white mb-1">{t('messages.choose')}</p>
                <p className="text-sm text-bark/50 dark:text-white/50">{t('messages.chooseHint')}</p>
              </div>
            </div>
          ) : (
            <>
              <div className="p-3 md:p-4 border-b border-bark/10 dark:border-white/10 bg-cream/50 dark:bg-black/20 flex items-center gap-3">
                <button onClick={closeChat} className="md:hidden p-2 -ml-2 text-bark/60 hover:text-bark dark:text-white/60" aria-label={t('common.back')}>
                  <ArrowLeft size={20} />
                </button>
                <div className="relative shrink-0 ring-gradient rounded-full">
                  <img src={avatarOf(selectedUser)} className="w-10 h-10 rounded-full object-cover" alt="" />
                  {isOnline(selectedUser.id) && <span className="online-dot absolute bottom-0 right-0" />}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-bark dark:text-white truncate">{selectedUser.full_name}</p>
                  <p className={`text-xs truncate ${isOnline(selectedUser.id) ? 'text-green-600 font-medium' : 'text-bark/50 dark:text-white/50'}`}>
                    {isOnline(selectedUser.id) ? t('common.online') : formatLastSeen(selectedUser.last_seen, t)}
                  </p>
                </div>

                <button
                  onClick={() => void togglePinContact(selectedUser)}
                  className={`p-2.5 rounded-xl transition min-h-[40px] min-w-[40px] flex items-center justify-center ${
                    pinnedIds.has(selectedUser.id)
                      ? 'bg-terra/15 text-terra'
                      : 'text-bark/45 hover:text-bark hover:bg-bark/5 dark:text-white/45'
                  }`}
                  title={pinnedIds.has(selectedUser.id) ? t('messages.unpin') : t('messages.pin')}
                >
                  {pinnedIds.has(selectedUser.id) ? <PinOff size={18} /> : <Pin size={18} />}
                </button>

                <button
                  onClick={() => startCall(selectedUser)}
                  disabled={busy}
                  className="p-2.5 rounded-xl bg-sage hover:bg-sageDark text-white transition min-h-[40px] min-w-[40px] flex items-center justify-center disabled:opacity-40 active:scale-90"
                  title={t('messages.callWith').replace('{name}', selectedUser.full_name)}
                >
                  {callStatus === 'connected' ? <PhoneIncoming size={18} className="animate-pulse" /> : <Phone size={18} />}
                </button>
              </div>

              {callError && <p className="px-4 py-2 text-xs text-red-500 bg-red-50 dark:bg-red-900/20">{callError}</p>}

              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#faf6f0] dark:bg-[#1a1715]">
                {messages.length === 0 ? (
                  <p className="text-center text-sm text-bark/40 dark:text-white/40 mt-10">{t('messages.first')}</p>
                ) : (
                  messages.map((m, index) => {
                    const isMine = m.sender_id === currentUser?.id;
                    const saved = savedMessageIds.has(m.id);
                    return (
                      <div
                        key={m.id}
                        className={`group flex items-end gap-1.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                        style={{ animation: `fadeInUp 0.3s ease-out ${Math.min(index * 0.03, 0.4)}s both` }}
                      >
                        {!isMine && (
                          <SaveBtn saved={saved} onClick={() => void toggleSaveMessage(m)} title={saved ? t('messages.unsave') : t('messages.save')} side="left" />
                        )}
                        <div className={`max-w-[78%] px-4 py-2.5 rounded-2xl shadow-sm ${
                          saved ? 'ring-2 ring-terra/50 ' : ''
                        }${
                          isMine ? 'bg-terra text-white rounded-br-sm' : 'bg-white text-bark border border-bark/5 rounded-bl-sm dark:bg-[#232020] dark:border-bark/10 dark:text-white'
                        }`}>
                          <p className="text-sm whitespace-pre-wrap break-words">{m.text}</p>
                          <p className={`text-[10px] mt-1 flex items-center gap-1 ${isMine ? 'text-white/70' : 'text-bark/40 dark:text-white/40'}`}>
                            {saved && <BookmarkCheck size={10} />}
                            {formatTime(m.created_at)}
                          </p>
                        </div>
                        {isMine && (
                          <SaveBtn saved={saved} onClick={() => void toggleSaveMessage(m)} title={saved ? t('messages.unsave') : t('messages.save')} side="right" />
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-3 border-t border-bark/10 dark:border-white/10 bg-white dark:bg-[#232020]">
                <div className="flex gap-2">
                  <input
                    className="input flex-1"
                    placeholder={t('messages.placeholder')}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); } }}
                    disabled={sending}
                    enterKeyHint="send"
                  />
                  <button onClick={() => void handleSend()} disabled={sending || !newMessage.trim()} className="btn-primary px-4 shrink-0">
                    {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function ContactRow({
  user,
  online,
  active,
  pinned,
  onSelect,
  onPin,
  index,
}: {
  user: ChatUser;
  online: boolean;
  active: boolean;
  pinned: boolean;
  onSelect: () => void;
  onPin: () => void;
  index: number;
}) {
  const { t } = useI18n();
  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2.5 transition animate-fade-in ${
        active ? 'bg-sage/15 border-l-4 border-terra' : 'hover:bg-cream dark:hover:bg-black/30 border-l-4 border-transparent'
      }`}
      style={{ animationDelay: `${Math.min(index * 0.035, 0.35)}s` }}
    >
      <button onClick={onSelect} className="flex items-center gap-3 flex-1 min-w-0 text-left">
        <span className="relative shrink-0">
          <img src={avatarOf(user)} className="w-10 h-10 rounded-full object-cover" alt="" />
          {online && <span className="online-dot absolute bottom-0 right-0" />}
        </span>
        <span className="flex-1 min-w-0">
          <span className="flex items-center gap-1.5">
            {pinned && <Pin size={11} className="text-terra shrink-0" />}
            <span className="font-medium text-sm text-bark dark:text-white truncate">{user.full_name}</span>
          </span>
          <span className={`block text-xs ${online ? 'text-green-600 font-medium' : 'text-bark/50 dark:text-white/50'}`}>
            {online ? t('common.online') : formatLastSeen(user.last_seen, t)}
          </span>
        </span>
      </button>
      <button
        onClick={onPin}
        className={`p-2 rounded-lg shrink-0 transition ${
          pinned
            ? 'text-terra bg-terra/10'
            : 'text-bark/40 hover:text-terra hoverable:opacity-0 hoverable:group-hover:opacity-100 hoverable:focus:opacity-100'
        }`}
        title={pinned ? t('messages.unpin') : t('messages.pin')}
        aria-label={pinned ? t('messages.unpin') : t('messages.pin')}
      >
        {pinned ? <PinOff size={15} /> : <Pin size={15} />}
      </button>
    </div>
  );
}

function SaveBtn({
  saved,
  onClick,
  title,
  side,
}: {
  saved: boolean;
  onClick: () => void;
  title: string;
  side: 'left' | 'right';
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      className={`p-2 rounded-lg shrink-0 transition text-bark/30 dark:text-white/30 hover:text-terra hover:bg-terra/10 ${
        saved ? 'text-terra' : 'hoverable:opacity-0 hoverable:group-hover:opacity-100 hoverable:focus:opacity-100'
      } ${side === 'right' ? 'order-3' : ''}`}
    >
      <Bookmark size={15} />
    </button>
  );
}