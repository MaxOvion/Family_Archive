import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Send, ArrowLeft, Search, UserPlus, Phone, Bookmark, BookmarkCheck, Loader2,
  PhoneIncoming, Pencil, Trash2, Check, CheckCheck, Paperclip, Mic, Square,
  X, Reply, Forward, SmilePlus, FileText, Image as ImageIcon, MoreVertical,
} from 'lucide-react';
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
import ProfileModal from './ProfileModal';
import type { MessageReaction, Profile } from '../types';

function avatarOf(user: { avatar_url?: string; full_name?: string }): string {
  return user.avatar_url || initialsAvatar(user.full_name || '?');
}

function mergeChatUsers(...groups: ChatUser[][]): ChatUser[] {
  const usersById = new Map<string, ChatUser>();
  groups.forEach((group) => {
    group.forEach((user) => {
      usersById.set(user.id, { ...usersById.get(user.id), ...user });
    });
  });
  return Array.from(usersById.values());
}

export default function Messages() {
  const {
    currentUser, onlineUsers, getAllUsers, getMessages, sendMessage, markMessagesAsRead,
    searchUserByPublicId, getFavorites, pinContact, unpinContact, pinMessage, unpinMessage,
    updateMessage, deleteMessage, uploadChatAttachment, getSignedChatAttachment, deleteChatAttachment,
    getMessageReactions, toggleMessageReaction, clearChatForMe, chatRequest, clearChatRequest,
  } = useApp();
  const { callPeer, status: callStatus, busy, supported: callsSupported } = useCall();
  const { t, formatTime } = useI18n();
  const { toast } = useToast();

  const [users, setUsers] = useState<ChatUser[]>([]);
  const [favorites, setFavorites] = useState<FavoriteItem[]>([]);
  const [favOpen, setFavOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<ChatUser | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentType, setAttachmentType] = useState<Message['message_type']>('file');
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  const [forwardingMessage, setForwardingMessage] = useState<Message | null>(null);
  const [forwardTargetId, setForwardTargetId] = useState('');
  const [forwardingBusy, setForwardingBusy] = useState(false);
  const [reactionPickerId, setReactionPickerId] = useState<number | null>(null);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [viewedProfile, setViewedProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [callError, setCallError] = useState('');
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [showClearChatConfirm, setShowClearChatConfirm] = useState(false);
  const [clearingChat, setClearingChat] = useState(false);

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
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingIntervalRef = useRef<number | null>(null);
  const selectedChatIdRef = useRef<string | null>(null);
  selectedChatIdRef.current = selectedUser?.id ?? null;

  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
    if (recordingIntervalRef.current !== null) window.clearInterval(recordingIntervalRef.current);
  }, []);

  const refreshFavorites = useCallback(() => {
    getFavorites().then(setFavorites).catch((error: unknown) => {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    });
  }, [getFavorites, t, toast]);

  useEffect(() => {
    getAllUsers()
      .then((loaded) => {
        setUsers((previous) => mergeChatUsers(loaded, previous));
      })
      .catch((error: unknown) => {
        toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
      })
      .finally(() => setLoading(false));
    refreshFavorites();
  }, [getAllUsers, refreshFavorites, t, toast]);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    const channel = supabase.channel(`inbox-${currentUser.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `receiver_id=eq.${currentUser.id}` },
        async (payload) => {
          const message = payload.new as Message;
          if (message.sender_id === currentUser.id) return;
          try {
            const { data: peer, error } = await supabase.from('profiles')
              .select('id, full_name, avatar_url, last_seen, public_id')
              .eq('id', message.sender_id)
              .maybeSingle();
            if (error) throw error;
            if (!active || !peer) return;
            setUsers((previous) => {
              const existing = previous.find((user) => user.id === peer.id);
              const unread = selectedChatIdRef.current === peer.id ? 0 : 1;
              return mergeChatUsers(previous, [{
                ...peer,
                last_message_at: message.created_at,
                last_message: message.text || (message.message_type === 'voice' ? '🎤' : message.attachment_name ? `📎 ${message.attachment_name}` : ''),
                unread_count: (existing?.unread_count ?? 0) + unread,
              }]);
            });
          } catch (error: unknown) {
            if (active) toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
          }
        },
      )
      .subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [currentUser?.id, t, toast]);

  const savedMessageIds = useMemo(
    () => new Set(favorites.filter((f) => f.type === 'message' && f.target_id != null).map((f) => f.target_id!)),
    [favorites],
  );
  const savedContactIds = useMemo(
    () => new Set(favorites.filter((favorite) => favorite.type === 'contact' && favorite.target_user_id).map((favorite) => favorite.target_user_id!)),
    [favorites],
  );

  const orderedUsers = useMemo(() => {
    return [...users].sort((a, b) => {
      if (a.last_message_at && b.last_message_at) {
        return Date.parse(b.last_message_at) - Date.parse(a.last_message_at);
      }
      if (a.last_message_at) return -1;
      if (b.last_message_at) return 1;
      return a.full_name.localeCompare(b.full_name);
    });
  }, [users]);

  const activeMessages = useMemo(() => {
    if (!selectedUser || !currentUser) return [];
    return messages.filter((message) =>
      (message.sender_id === currentUser.id && message.receiver_id === selectedUser.id)
      || (message.sender_id === selectedUser.id && message.receiver_id === currentUser.id),
    );
  }, [messages, selectedUser, currentUser?.id]);

  const visibleMessages = useMemo(() => {
    const query = messageSearch.trim().toLocaleLowerCase();
    if (!query) return activeMessages;
    return activeMessages.filter((message) =>
      `${message.text} ${message.attachment_name ?? ''} ${message.forwarded_from_name ?? ''}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [activeMessages, messageSearch]);

  const reactionsByMessage = useMemo(() => {
    const grouped = new Map<number, { emoji: string; count: number; mine: boolean }[]>();
    reactions.forEach((reaction) => {
      const current = grouped.get(reaction.message_id) ?? [];
      const item = current.find((entry) => entry.emoji === reaction.emoji);
      if (item) {
        item.count += 1;
        item.mine = item.mine || reaction.user_id === currentUser?.id;
      } else {
        current.push({
          emoji: reaction.emoji,
          count: 1,
          mine: reaction.user_id === currentUser?.id,
        });
      }
      grouped.set(reaction.message_id, current);
    });
    return grouped;
  }, [reactions, currentUser?.id]);

  // Обычный чат
  useEffect(() => {
    if (!selectedUser) return;

    let active = true;
    const matchesChat = (message: Message) =>
      (message.sender_id === currentUser?.id && message.receiver_id === selectedUser.id)
      || (message.sender_id === selectedUser.id && message.receiver_id === currentUser?.id);
    const conversationMessageIds = new Set<number>();
    const upsertMessage = (message: Message) => {
      if (!matchesChat(message)) return;
      conversationMessageIds.add(message.id);
      setMessages((prev) => {
        const existing = prev.findIndex((item) => item.id === message.id);
        const next = existing < 0
          ? [...prev, message]
          : prev.map((item, index) => index === existing ? message : item);
        return next.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
      });
    };
    setMessages((previous) => previous.filter(matchesChat));

    setReactions([]);
    const channel = supabase.channel(`chat-${currentUser?.id}-${selectedUser.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, async (payload) => {
        if (!active) return;
        let message = (payload.new ?? payload.old) as Message;
        if (!matchesChat(message)) return;
        if (payload.eventType === 'DELETE') {
          setMessages((prev) => prev.filter((item) => item.id !== message.id));
          conversationMessageIds.delete(message.id);
          return;
        }
        if (payload.eventType === 'UPDATE' && !conversationMessageIds.has(message.id)) return;
        if (message.attachment_path && !message.attachment_url) {
          try {
            message = {
              ...message,
              attachment_url: await getSignedChatAttachment(message.attachment_path),
            };
          } catch (error: unknown) {
            if (active) toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
          }
        }
        upsertMessage(message);
        if (payload.eventType === 'INSERT' && message.receiver_id === currentUser?.id) {
          setUsers((previous) => mergeChatUsers(previous.map((user) => user.id === selectedUser.id
            ? { ...user, unread_count: 0 }
            : user), [{
            ...selectedUser,
            last_message_at: message.created_at,
            last_message: message.text || (message.message_type === 'voice' ? '🎤' : message.attachment_name ? `📎 ${message.attachment_name}` : ''),
            unread_count: 0,
          }]));
          void markMessagesAsRead(selectedUser.id).catch((error: unknown) => {
            toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
          });
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions' }, (payload) => {
        if (!active) return;
        const reaction = (payload.new ?? payload.old) as MessageReaction;
        if (!conversationMessageIds.has(reaction.message_id)) return;
        if (payload.eventType === 'DELETE') {
          setReactions((previous) => previous.filter((item) => item.id !== reaction.id));
          return;
        }
        setReactions((previous) => [
          ...previous.filter((item) => item.id !== reaction.id),
          reaction,
        ]);
      })
      .subscribe();

    void (async () => {
      const loaded = await getMessages(selectedUser.id);
      if (!active) return;
      loaded.forEach(upsertMessage);
      const loadedReactions = await getMessageReactions(loaded.map((message) => message.id));
      if (!active) return;
      setReactions(loadedReactions);
      setUsers((previous) => previous.map((user) =>
        user.id === selectedUser.id ? { ...user, unread_count: 0 } : user,
      ));
      await markMessagesAsRead(selectedUser.id);
    })().catch((error: unknown) => {
      if (active) toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    });

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [selectedUser, currentUser?.id, getMessages, getMessageReactions, getSignedChatAttachment, markMessagesAsRead, t, toast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeMessages]);

  useEffect(() => {
    if (!chatRequest) return;
    const user: ChatUser = chatRequest;
    startChat(user);
    clearChatRequest();
  }, [chatRequest, clearChatRequest]);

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
    if (!selectedUser || !currentUser || (!newMessage.trim() && !attachment)) return;
    setSending(true);
    const text = newMessage.trim();
    let uploadedPath: string | undefined;
    try {
      if (attachment) uploadedPath = await uploadChatAttachment(attachment);
      const saved = await sendMessage(selectedUser.id, text, {
        message_type: attachment ? attachmentType : 'text',
        attachment_path: uploadedPath,
        attachment_name: attachment?.name,
        attachment_type: attachment?.type || undefined,
        reply_to_id: replyingTo?.id,
      });
      setMessages((prev) => {
        if (prev.some((message) => message.id === saved.id)) return prev;
        return [...prev, saved].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
      });
      setUsers((previous) => mergeChatUsers(previous, [{
        ...selectedUser,
        last_message_at: saved.created_at,
        last_message: saved.text || (saved.message_type === 'voice' ? '🎤' : saved.attachment_name ? `📎 ${saved.attachment_name}` : '📎'),
      }]));
      setNewMessage('');
      setAttachment(null);
      setReplyingTo(null);
    } catch (err: unknown) {
      if (uploadedPath) {
        try {
          await deleteChatAttachment(uploadedPath);
        } catch (cleanupError: unknown) {
          toast(`${t('common.error')}: ${cleanupError instanceof Error ? cleanupError.message : String(cleanupError)}`, 'error');
        }
      }
      toast(`${t('common.error')}: ${err instanceof Error ? err.message : String(err)}`, 'error');
    } finally {
      setSending(false);
    }
  };

  const startVoiceRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast(t('messages.voiceUnsupported'), 'warning');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;
      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        recorderRef.current = null;
        if (recordingIntervalRef.current !== null) window.clearInterval(recordingIntervalRef.current);
        recordingIntervalRef.current = null;
        setRecordingVoice(false);
        if (blob.size === 0) return;
        if (blob.size > 25 * 1024 * 1024) {
          toast(t('messages.attachmentTooLarge'), 'warning');
          return;
        }
        const extension = blob.type.includes('ogg') ? 'ogg' : blob.type.includes('mp4') ? 'm4a' : 'webm';
        setAttachment(new File([blob], `voice-message-${Date.now()}.${extension}`, { type: blob.type }));
        setAttachmentType('voice');
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setRecordingVoice(true);
      recordingIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds((seconds) => seconds + 1);
      }, 1000);
    } catch (error: unknown) {
      recordingStreamRef.current?.getTracks().forEach((track) => track.stop());
      recordingStreamRef.current = null;
      toast(`${t('messages.noMic')} ${error instanceof Error ? error.message : ''}`, 'error');
    }
  };

  const stopVoiceRecording = () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  };

  const handleAttachmentSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      toast(t('messages.attachmentTooLarge'), 'warning');
      return;
    }
    setAttachment(file);
    setAttachmentType(file.type.startsWith('image/') ? 'image' : 'file');
  };

  const sendForwardedMessage = async () => {
    if (!forwardingMessage || !forwardTargetId || !selectedUser || !currentUser || forwardingBusy) return;
    const target = users.find((user) => user.id === forwardTargetId);
    if (!target) return;
    setForwardingBusy(true);
    try {
      const forwarded = await sendMessage(target.id, forwardingMessage.text, {
        message_type: forwardingMessage.message_type,
        attachment_path: forwardingMessage.attachment_path ?? undefined,
        attachment_name: forwardingMessage.attachment_name ?? undefined,
        attachment_type: forwardingMessage.attachment_type ?? undefined,
        forwarded_from_name: forwardingMessage.sender_id === currentUser.id
          ? currentUser.full_name
          : selectedUser.full_name,
      });
      setUsers((previous) => mergeChatUsers(previous, [{
        ...target,
        last_message_at: forwarded.created_at,
        last_message: forwarded.text || (forwarded.message_type === 'voice' ? '🎤' : forwarded.attachment_name ? `📎 ${forwarded.attachment_name}` : '📎'),
      }]));
      setForwardingMessage(null);
      setForwardTargetId('');
      toast(t('messages.forwarded'), 'success');
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setForwardingBusy(false);
    }
  };

  const handleReaction = async (messageId: number, emoji: string) => {
    try {
      const result = await toggleMessageReaction(messageId, emoji);
      setReactions((previous) => [
        ...previous.filter((reaction) =>
          !(reaction.message_id === messageId && reaction.user_id === currentUser?.id && reaction.emoji === emoji),
        ),
        ...(result ? [result] : []),
      ]);
      setReactionPickerId(null);
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const openUserProfile = async (userId: string) => {
    setProfileLoading(true);
    try {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
      if (error) throw error;
      if (!data) throw new Error(t('messages.profileUnavailable'));
      setViewedProfile(data as Profile);
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setProfileLoading(false);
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
    } catch (error: unknown) {
      setSearchError(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setSearching(false);
    }
  };

  const startChat = (user: ChatUser) => {
    selectedChatIdRef.current = user.id;
    setSelectedUser(user);
    setChatMenuOpen(false);
    setShowClearChatConfirm(false);
    setUsers((previous) => mergeChatUsers(previous, [{ ...user, unread_count: 0 }]));
    setFavOpen(false);
    setSearchResult(null);
    setSearchId('');
    setSearchError('');
    setReplyingTo(null);
    setMessageSearch('');
    setMessageSearchOpen(false);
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
    selectedChatIdRef.current = null;
    setSelectedUser(null);
    setChatMenuOpen(false);
    setShowClearChatConfirm(false);
    setFavOpen(false);
    setEditingId(null);
    setReplyingTo(null);
  };

  const clearActiveChat = async () => {
    if (!selectedUser || clearingChat) return;
    const peerId = selectedUser.id;
    setClearingChat(true);
    try {
      await clearChatForMe(peerId);
      setMessages((previous) => previous.filter((message) => !(
        (message.sender_id === currentUser?.id && message.receiver_id === peerId)
        || (message.sender_id === peerId && message.receiver_id === currentUser?.id)
      )));
      setReactions([]);
      setUsers((previous) => previous.filter((user) => user.id !== peerId));
      closeChat();
      toast(t('messages.chatCleared'), 'success');
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setClearingChat(false);
    }
  };

  const toggleSaveMessage = async (msg: Message) => {
    if (!selectedUser) return;
    try {
      if (savedMessageIds.has(msg.id)) await unpinMessage(msg.id);
      else await pinMessage(msg.id, selectedUser.id, msg.text.slice(0, 160));
      refreshFavorites();
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const toggleSaveContact = async (userId: string) => {
    try {
      if (savedContactIds.has(userId)) await unpinContact(userId);
      else await pinContact(userId);
      refreshFavorites();
    } catch (error: unknown) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const startCall = (user: ChatUser) => {
    setCallError('');
    if (busy) return;
    if (!user.id) return;
    if (!callsSupported) {
      toast(t('messages.noWebrtc'), 'error');
      return;
    }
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

      <div className="chat-frame flex flex-col md:flex-row overflow-hidden rounded-[2rem] bg-white/80 dark:bg-[#211e1c] border border-bark/10 dark:border-white/10 shadow-[0_24px_70px_-35px_rgba(80,54,38,0.5)] animate-fade-in">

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
                    saved={savedContactIds.has(u.id)}
                    onSelect={() => startChat(u)}
                    onProfile={() => void openUserProfile(u.id)}
                    onToggleSave={() => void toggleSaveContact(u.id)}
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
                  <button
                    type="button"
                    onClick={() => void openUserProfile(selectedUser.id)}
                    disabled={profileLoading}
                    className="block max-w-full font-bold text-bark dark:text-white truncate text-left hover:text-terra transition"
                  >
                    {selectedUser.full_name}
                  </button>
                  <p className={`text-xs truncate ${isOnline(selectedUser.id) ? 'text-green-600 font-medium' : 'text-bark/50 dark:text-white/50'}`}>
                    {isOnline(selectedUser.id) ? t('common.online') : formatLastSeen(selectedUser.last_seen, t)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setChatMenuOpen(false);
                    setMessageSearchOpen((open) => !open);
                    setMessageSearch('');
                  }}
                  className="w-10 h-10 rounded-xl flex items-center justify-center text-bark/55 dark:text-white/60 hover:bg-bark/5 dark:hover:bg-white/10 transition"
                  title={t('messages.searchMessages')}
                  aria-label={t('messages.searchMessages')}
                >
                  <Search size={18} />
                </button>
                <button
                  onClick={() => { setChatMenuOpen(false); startCall(selectedUser); }}
                  disabled={busy}
                  className="p-2.5 rounded-xl bg-sage hover:bg-sageDark text-white transition min-h-[40px] min-w-[40px] flex items-center justify-center disabled:opacity-40 active:scale-90"
                  title={t('messages.callWith').replace('{name}', selectedUser.full_name)}
                >
                  {callStatus === 'connected' ? <PhoneIncoming size={18} className="animate-pulse" /> : <Phone size={18} />}
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setChatMenuOpen((open) => !open)}
                    aria-label={t('messages.chatActions')}
                    aria-haspopup="menu"
                    aria-expanded={chatMenuOpen}
                    className="grid h-10 w-10 place-items-center rounded-xl text-bark/55 transition hover:bg-bark/5 hover:text-bark active:scale-95 dark:text-white/60 dark:hover:bg-white/10 dark:hover:text-white"
                  >
                    <MoreVertical size={19} />
                  </button>
                  {chatMenuOpen && (
                    <div role="menu" className="absolute right-0 top-full z-30 mt-2 min-w-48 rounded-2xl border border-bark/10 bg-white/95 p-1.5 shadow-xl backdrop-blur-xl animate-scale-in dark:border-white/10 dark:bg-[#302a26]/95">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => { setChatMenuOpen(false); setShowClearChatConfirm(true); }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-red-600 transition hover:bg-red-50 active:scale-[0.98] dark:text-red-300 dark:hover:bg-red-900/20"
                      >
                        <Trash2 size={16} />
                        {t('messages.clearChat')}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {callError && <p className="px-4 py-2 text-xs text-red-500 bg-red-50 dark:bg-red-900/20">{callError}</p>}

              {messageSearchOpen && (
                <div className="px-4 py-3 bg-white/80 dark:bg-[#232020] border-b border-bark/10 dark:border-white/10 animate-fade-in">
                  <div className="flex items-center gap-2 rounded-xl bg-cream/70 dark:bg-black/20 px-3">
                    <Search size={16} className="text-bark/40 shrink-0" />
                    <input
                      autoFocus
                      value={messageSearch}
                      onChange={(event) => setMessageSearch(event.target.value)}
                      placeholder={t('messages.searchPlaceholder')}
                      className="min-w-0 flex-1 bg-transparent py-2.5 text-sm text-bark dark:text-white outline-none"
                    />
                    {messageSearch && <span className="text-xs text-bark/40">{visibleMessages.length}</span>}
                    <button
                      type="button"
                      onClick={() => { setMessageSearch(''); setMessageSearchOpen(false); }}
                      className="p-1 text-bark/40 hover:text-bark dark:hover:text-white"
                      aria-label={t('common.close')}
                    >
                      <X size={16} />
                    </button>
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-white via-[#faf6f0] to-[#f5ede4] dark:from-[#302a26] dark:via-[#211e1c] dark:to-[#1a1715]">
                {visibleMessages.length === 0 ? (
                  <p className="text-center text-sm text-bark/40 dark:text-white/40 mt-10">
                    {messageSearch.trim() ? t('messages.searchNoResults') : t('messages.first')}
                  </p>
                ) : (
                  visibleMessages.map((m, index) => {
                    const isMine = m.sender_id === currentUser?.id;
                    const saved = savedMessageIds.has(m.id);
                    const repliedMessage = activeMessages.find((message) => message.id === m.reply_to_id);
                    const messageReactions = reactionsByMessage.get(m.id) ?? [];
                    return (
                      <div
                        key={m.id}
                        className={`group flex ${isMine ? 'justify-end' : 'justify-start'}`}
                        style={{ animation: `fadeInUp 0.3s ease-out ${Math.min(index * 0.03, 0.4)}s both` }}
                      >
                        <div className={`relative flex max-w-[88%] flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                          <div className={`max-w-full rounded-2xl px-4 py-3 shadow-sm transition-all duration-200 hover:shadow-md ${
                            saved ? 'ring-2 ring-terra/40 ' : ''
                          }${
                            isMine
                              ? 'bg-gradient-to-br from-terra to-[#9b5846] text-white rounded-br-md'
                              : 'bg-white/95 text-bark border border-bark/5 rounded-bl-md dark:bg-[#2b2724] dark:border-white/10 dark:text-white'
                          }`}>
                            {m.forwarded_from_name && (
                              <p className={`mb-1.5 flex items-center gap-1 text-[11px] font-semibold ${isMine ? 'text-white/75' : 'text-terra'}`}>
                                <Forward size={13} /> {t('messages.forwardedFrom', { name: m.forwarded_from_name })}
                              </p>
                            )}
                            {m.reply_to_id && (
                              <div className={`mb-2 rounded-lg border-l-2 px-2.5 py-1 text-xs ${
                                isMine ? 'border-white/60 bg-white/10 text-white/80' : 'border-terra bg-terra/5 text-bark/60 dark:text-white/60'
                              }`}>
                                {repliedMessage?.text || repliedMessage?.attachment_name || t('messages.replyUnavailable')}
                              </div>
                            )}
                            {m.attachment_url && m.message_type === 'image' && (
                              <a href={m.attachment_url} target="_blank" rel="noreferrer" className="mb-2 block overflow-hidden rounded-xl">
                                <img src={m.attachment_url} alt={m.attachment_name || t('messages.imageAttachment')} className="max-h-72 max-w-full rounded-xl object-cover" />
                              </a>
                            )}
                            {m.attachment_url && m.message_type === 'voice' && (
                              <audio controls preload="metadata" src={m.attachment_url} className="mb-2 max-w-full" />
                            )}
                            {m.attachment_url && m.message_type !== 'voice' && m.message_type !== 'image' && (
                              <a
                                href={m.attachment_url}
                                target="_blank"
                                rel="noreferrer"
                                className={`mb-2 flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${
                                  isMine ? 'bg-white/15 text-white' : 'bg-cream text-bark dark:bg-black/20 dark:text-white'
                                }`}
                              >
                                <FileText size={18} />
                                <span className="max-w-48 truncate">{m.attachment_name || t('messages.fileAttachment')}</span>
                              </a>
                            )}
                            {m.attachment_path && !m.attachment_url && (
                              <p className="mb-2 text-xs opacity-70">{t('messages.attachmentUnavailable')}</p>
                            )}
                            {m.text && <p className="text-sm whitespace-pre-wrap break-words">{m.text}</p>}
                            <p className={`mt-1.5 flex items-center gap-1 text-[10px] ${isMine ? 'text-white/70' : 'text-bark/40 dark:text-white/40'}`}>
                              {saved && <BookmarkCheck size={10} />}
                              {formatTime(m.created_at)}
                              {isMine && (m.is_read
                                ? <CheckCheck size={12} className="text-sage/80" />
                                : <Check size={12} />)}
                            </p>
                          </div>
                          <div className="mt-1 flex items-center gap-1 rounded-full border border-bark/5 bg-white/80 px-1 py-0.5 shadow-sm ring-1 ring-black/[0.03] transition group-hover:shadow-md dark:border-white/10 dark:bg-black/25">
                            <button
                              type="button"
                              onClick={() => setReplyingTo(m)}
                              className="rounded-full p-2 text-bark/55 transition hover:scale-110 hover:bg-sage/15 hover:text-sage dark:text-white/60"
                              title={t('messages.reply')}
                              aria-label={t('messages.reply')}
                            >
                              <Reply size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => { setForwardingMessage(m); setForwardTargetId(''); }}
                              className="rounded-full p-2 text-bark/55 transition hover:scale-110 hover:bg-sage/15 hover:text-sage dark:text-white/60"
                              title={t('messages.forward')}
                              aria-label={t('messages.forward')}
                            >
                              <Forward size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setReactionPickerId((id) => id === m.id ? null : m.id)}
                              className="rounded-full p-2 text-bark/55 transition hover:scale-110 hover:bg-sage/15 hover:text-sage dark:text-white/60"
                              title={t('messages.addReaction')}
                              aria-label={t('messages.addReaction')}
                            >
                              <SmilePlus size={14} />
                            </button>
                            <SaveBtn saved={saved} onClick={() => void toggleSaveMessage(m)} title={saved ? t('messages.unsave') : t('messages.save')} side="right" />
                          </div>
                          {reactionPickerId === m.id && (
                            <div className={`absolute -top-12 z-10 flex gap-0.5 rounded-full border border-white/70 bg-white/95 p-1.5 shadow-xl ring-1 ring-black/5 backdrop-blur-xl dark:border-white/10 dark:bg-[#302a26]/95 ${isMine ? 'right-0' : 'left-0'} animate-scale-in`}>
                              {['👍', '❤️', '😂', '😮', '🙏'].map((emoji) => (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => void handleReaction(m.id, emoji)}
                                  className="grid h-9 w-9 place-items-center rounded-full text-lg transition duration-150 hover:scale-125 hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sage dark:hover:bg-white/10"
                                  aria-label={`${t('messages.addReaction')} ${emoji}`}
                                >
                                  {emoji}
                                </button>
                              ))}
                            </div>
                          )}
                          {messageReactions.length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {messageReactions.map((reaction) => (
                                <button
                                  key={reaction.emoji}
                                  type="button"
                                  onClick={() => void handleReaction(m.id, reaction.emoji)}
                                  aria-pressed={reaction.mine}
                                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[13px] shadow-sm transition duration-150 hover:-translate-y-0.5 hover:shadow-md active:scale-95 ${
                                    reaction.mine
                                      ? 'border-sage/50 bg-gradient-to-b from-sage/20 to-sage/10 font-semibold text-sageDark dark:text-sage'
                                      : 'border-bark/10 bg-white/85 text-bark/75 dark:border-white/10 dark:bg-black/25 dark:text-white/75'
                                  }`}
                                  aria-label={`${reaction.emoji} ${reaction.count}`}
                                >
                                  <span className="text-base leading-none">{reaction.emoji}</span>
                                  <span className="min-w-3 text-center">{reaction.count}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="border-t border-bark/10 bg-white/90 p-3 dark:border-white/10 dark:bg-[#232020]">
                {replyingTo && (
                  <div className="mb-2 flex items-center gap-2 rounded-xl border-l-2 border-terra bg-terra/5 px-3 py-2 animate-fade-in">
                    <Reply size={15} className="shrink-0 text-terra" />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-terra">{t('messages.replyingTo')}</p>
                      <p className="truncate text-xs text-bark/60 dark:text-white/60">{replyingTo.text || replyingTo.attachment_name}</p>
                    </div>
                    <button type="button" onClick={() => setReplyingTo(null)} className="rounded-full p-1 text-bark/40 hover:bg-bark/5 dark:text-white/50" aria-label={t('common.close')}>
                      <X size={15} />
                    </button>
                  </div>
                )}
                {attachment && (
                  <div className="mb-2 flex items-center gap-2 rounded-xl bg-cream/70 px-3 py-2 text-sm dark:bg-black/20 animate-fade-in">
                    {attachmentType === 'image' ? <ImageIcon size={16} className="text-terra" /> : attachmentType === 'voice' ? <Mic size={16} className="text-terra" /> : <FileText size={16} className="text-terra" />}
                    <span className="min-w-0 flex-1 truncate text-bark dark:text-white">{attachment.name}</span>
                    {attachmentType === 'voice' && <span className="text-xs text-bark/45 dark:text-white/45">{t('messages.voiceReady')}</span>}
                    <button
                      type="button"
                      onClick={() => { setAttachment(null); setAttachmentType('file'); }}
                      className="rounded-full p-1 text-bark/40 hover:bg-bark/10 dark:text-white/50"
                      aria-label={t('messages.removeAttachment')}
                    >
                      <X size={15} />
                    </button>
                  </div>
                )}
                {recordingVoice && (
                  <div className="mb-2 flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600 dark:bg-red-950/30 dark:text-red-300 animate-pulse">
                    <span className="h-2 w-2 rounded-full bg-red-500" />
                    <span className="flex-1">{t('messages.recordingVoice')}</span>
                    <span className="font-mono text-xs">{Math.floor(recordingSeconds / 60)}:{String(recordingSeconds % 60).padStart(2, '0')}</span>
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <label aria-label={t('messages.addAttachment')} className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full text-bark/50 transition hover:bg-sage/10 hover:text-sage dark:text-white/55 dark:hover:text-white">
                    <Paperclip size={19} />
                    <input type="file" className="hidden" disabled={sending || recordingVoice} onChange={handleAttachmentSelect} />
                  </label>
                  <input
                    className="input min-w-0 flex-1 rounded-full bg-cream/60 px-5 dark:bg-black/20"
                    placeholder={t('messages.placeholder')}
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend(); } }}
                    disabled={sending}
                    enterKeyHint="send"
                  />
                  <button
                    type="button"
                    onClick={() => recordingVoice ? stopVoiceRecording() : void startVoiceRecording()}
                    disabled={sending || (!!attachment && !recordingVoice)}
                    className={`grid h-11 w-11 shrink-0 place-items-center rounded-full transition active:scale-90 disabled:opacity-40 ${
                      recordingVoice ? 'bg-red-500 text-white shadow-lg shadow-red-500/25' : 'text-bark/55 hover:bg-sage/10 hover:text-sage dark:text-white/55'
                    }`}
                    title={recordingVoice ? t('messages.stopRecording') : t('messages.recordVoice')}
                    aria-label={recordingVoice ? t('messages.stopRecording') : t('messages.recordVoice')}
                  >
                    {recordingVoice ? <Square size={16} fill="currentColor" /> : <Mic size={19} />}
                  </button>
                  <button onClick={() => void handleSend()} disabled={sending || (!newMessage.trim() && !attachment)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-terra to-[#9b5846] text-white shadow-md transition hover:shadow-lg active:scale-90 disabled:opacity-40">
                    {sending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {forwardingMessage && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-bark/45 p-4 backdrop-blur-sm animate-fade-in">
          <div className="w-full max-w-sm rounded-3xl border border-white/30 bg-white p-5 shadow-2xl dark:border-white/10 dark:bg-[#282421] animate-slide-up">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-serif text-xl text-bark dark:text-white">{t('messages.forward')}</h3>
                <p className="mt-1 max-w-64 truncate text-xs text-bark/50 dark:text-white/50">
                  {forwardingMessage.text || forwardingMessage.attachment_name || t('messages.fileAttachment')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setForwardingMessage(null)}
                className="rounded-full p-2 text-bark/45 hover:bg-bark/5 dark:text-white/55 dark:hover:bg-white/10"
                aria-label={t('common.close')}
              >
                <X size={18} />
              </button>
            </div>
            <label className="mb-4 block text-xs font-medium text-bark/60 dark:text-white/60">
              {t('messages.forwardTo')}
              <select
                className="input mt-1"
                value={forwardTargetId}
                onChange={(event) => setForwardTargetId(event.target.value)}
              >
                <option value="">{t('messages.chooseRecipient')}</option>
                {orderedUsers.filter((user) => user.id !== selectedUser?.id).map((user) => (
                  <option key={user.id} value={user.id}>{user.full_name}</option>
                ))}
              </select>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setForwardingMessage(null)}
                className="rounded-xl px-4 py-2 text-sm text-bark/60 transition hover:bg-bark/5 dark:text-white/60 dark:hover:bg-white/10"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => void sendForwardedMessage()}
                disabled={!forwardTargetId || forwardingBusy}
                className="btn-primary flex items-center gap-2 disabled:opacity-40"
              >
                {forwardingBusy ? <Loader2 size={16} className="animate-spin" /> : <Forward size={16} />}
                {t('messages.forward')}
              </button>
            </div>
          </div>
        </div>
      )}
      {showClearChatConfirm && selectedUser && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-bark/55 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => { if (!clearingChat) setShowClearChatConfirm(false); }}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="clear-chat-title"
            aria-describedby="clear-chat-description"
            className="w-full max-w-sm rounded-3xl border border-white/30 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-[#282421] animate-slide-up"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-300">
              <Trash2 size={21} />
            </div>
            <h3 id="clear-chat-title" className="font-serif text-xl font-bold text-bark dark:text-white">
              {t('messages.clearChatTitle')}
            </h3>
            <p id="clear-chat-description" className="mt-2 text-sm leading-relaxed text-bark/60 dark:text-white/60">
              {t('messages.clearChatConfirm').replace('{name}', selectedUser.full_name)}
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowClearChatConfirm(false)}
                disabled={clearingChat}
                className="rounded-xl px-4 py-2.5 text-sm font-medium text-bark/65 transition hover:bg-bark/5 disabled:opacity-50 dark:text-white/65 dark:hover:bg-white/10"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={() => void clearActiveChat()}
                disabled={clearingChat}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 active:scale-95 disabled:opacity-60"
              >
                {clearingChat ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}
                {t('messages.clearChat')}
              </button>
            </div>
          </div>
        </div>
      )}
      {viewedProfile && (
        <ProfileModal profile={viewedProfile} onClose={() => setViewedProfile(null)} />
      )}
    </div>
  );
}

function ContactRow({
  user,
  online,
  active,
  saved,
  onSelect,
  onProfile,
  onToggleSave,
  index,
}: {
  user: ChatUser;
  online: boolean;
  active: boolean;
  saved: boolean;
  onSelect: () => void;
  onProfile: () => void;
  onToggleSave: () => void;
  index: number;
}) {
  const { t } = useI18n();
  const unreadCount = user.unread_count ?? 0;
  return (
    <div
      className={`group flex items-center gap-3 px-3 py-2.5 transition animate-fade-in ${
        active ? 'bg-sage/15 border-l-4 border-terra' : 'hover:bg-cream dark:hover:bg-black/30 border-l-4 border-transparent'
      }`}
      style={{ animationDelay: `${Math.min(index * 0.035, 0.35)}s` }}
    >
      <button type="button" onClick={onSelect} className="relative shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-sage">
        <span className="relative shrink-0">
          <img src={avatarOf(user)} className="w-10 h-10 rounded-full object-cover" alt="" />
          {online && <span className="online-dot absolute bottom-0 right-0" />}
        </span>
      </button>
      <span className="flex-1 min-w-0">
        <button
          type="button"
          onClick={onProfile}
          className="block max-w-full truncate text-left font-medium text-sm text-bark transition hover:text-terra dark:text-white"
        >
          {user.full_name}
        </button>
        <button type="button" onClick={onSelect} className="block w-full text-left">
          <span className={`block text-xs truncate ${user.last_message ? 'text-bark/55 dark:text-white/55' : online ? 'text-green-600 font-medium' : 'text-bark/50 dark:text-white/50'}`}>
            {user.last_message || (online ? t('common.online') : t('common.offline'))}
          </span>
        </button>
      </span>
      {unreadCount > 0 && (
        <span className="grid min-h-5 min-w-5 shrink-0 place-items-center rounded-full bg-sage px-1.5 text-[10px] font-semibold text-white shadow-sm animate-scale-in">
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      )}
      <button
        type="button"
        onClick={onToggleSave}
        title={t(saved ? 'messages.unsave' : 'messages.addFavorite')}
        aria-label={t(saved ? 'messages.unsave' : 'messages.addFavorite')}
        aria-pressed={saved}
        className={`shrink-0 rounded-lg p-2 transition hover:bg-terra/10 ${
          saved ? 'text-terra' : 'text-bark/30 hover:text-terra dark:text-white/30'
        }`}
      >
        {saved ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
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