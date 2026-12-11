import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { supabase } from './supabaseClient';
import { LEGAL_VERSION } from './i18n/legal';
import type { Person, Post, Profile, TimelineEvent, Photo, Message, ChatUser } from './types';

export interface ConsentRecord {
  id: string;
  accepted_at: string;
  version: string;
  user_id?: string;
  revoked_at?: string;
}

export interface FavoriteItem {
  id: string;
  user_id: string;
  type: 'contact' | 'message';
  target_user_id?: string;
  target_id?: number;
  other_user_id?: string;
  label?: string;
  created_at: string;
}

interface AppState {
  currentUser: Profile | null;
  persons: Person[];
  events: TimelineEvent[];
  posts: Post[];
  photos: Photo[];
  onlineUsers: string[];
  loading: boolean;
  signUp: (
    email: string,
    password: string,
    profile: { full_name: string; birth_date: string; avatar_url: string },
    invitedBy?: string,
    consents?: Record<string, boolean>,
  ) => Promise<{ needsEmailConfirm: boolean }>;
  requestPasswordReset: (email: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateProfile: (patch: Partial<Profile>) => Promise<void>;
  updatePerson: (id: number, patch: Partial<Person>) => Promise<void>;
  deletePerson: (id: number) => Promise<void>;
  addPerson: (person: Omit<Person, 'id' | 'user_id'>) => Promise<Person>;
  linkPersonToMe: (personId: number) => Promise<void>;
  unlinkPersonFromMe: (personId: number) => Promise<void>;
  addEvent: (event: Omit<TimelineEvent, 'id' | 'user_id'>) => Promise<void>;
  addPost: (post: { caption: string; image_url?: string; is_public: boolean }) => Promise<void>;
  addPhoto: (photo: Omit<Photo, 'id' | 'user_id' | 'created_at'>) => Promise<void>;
  deletePhoto: (id: number) => Promise<void>;
  uploadAvatar: (file: File) => Promise<string>;
  uploadPhoto: (file: File, folder?: string) => Promise<string>;
  sendMessage: (receiverId: string, text: string) => Promise<void>;
  getMessages: (otherUserId: string) => Promise<Message[]>;
  getAllUsers: () => Promise<ChatUser[]>;
  markMessagesAsRead: (senderId: string) => Promise<void>;
  searchUserByPublicId: (publicId: string) => Promise<ChatUser | null>;
  /** Редактировать текст своего сообщения/заметки */
  updateMessage: (id: number, text: string) => Promise<void>;
  /** Удалить своё сообщение/заметку */
  deleteMessage: (id: number) => Promise<void>;
  recordConsents: (consents: Record<string, { version: string; date: string }>) => Promise<void>;
  revokeConsent: (consentId: string) => Promise<void>;
  getMyConsents: () => Promise<ConsentRecord[]>;
  exportMyData: () => Promise<Blob>;
  /** Избранное */
  getFavorites: () => Promise<FavoriteItem[]>;
  pinContact: (userId: string, label?: string) => Promise<void>;
  unpinContact: (userId: string) => Promise<void>;
  isContactPinned: (userId: string) => Promise<boolean>;
  pinMessage: (targetId: number, otherUserId: string, label?: string) => Promise<void>;
  unpinMessage: (targetId: number) => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [persons, setPersons] = useState<Person[]>([]);
  const [events, setEvents] = useState<TimelineEvent[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const loadUserData = useCallback(async (userId: string) => {
    const { data: profile } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (profile) setCurrentUser(profile as Profile);

    const ownerId = (profile as any)?.family_owner_id || userId;

    const { data: personsData } = await supabase.from('persons').select('*').eq('user_id', ownerId).order('birth_date', { ascending: true });
    setPersons((personsData as Person[]) ?? []);

    const { data: eventsData } = await supabase.from('events').select('*').eq('user_id', ownerId).order('date', { ascending: true });
    setEvents((eventsData as TimelineEvent[]) ?? []);

    const { data: photosData } = await supabase.from('photos').select('*').eq('user_id', ownerId).order('year', { ascending: false });
    setPhotos((photosData as Photo[]) ?? []);

    const { data: postsData } = await supabase.from('posts').select('*').order('created_at', { ascending: false });
    setPosts((postsData as Post[]) ?? []);
  }, []);

  useEffect(() => {
    const initSession = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      if (session?.user) {
        await new Promise(resolve => setTimeout(resolve, 100));
        await loadUserData(session.user.id);
      }
      setLoading(false);
    };
    initSession();

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) loadUserData(session.user.id);
      else {
        setCurrentUser(null);
        setPersons([]);
        setEvents([]);
        setPosts([]);
        setPhotos([]);
        setOnlineUsers([]);
      }
    });

    return () => listener.subscription.unsubscribe();
  }, [loadUserData]);

  useEffect(() => {
    if (!currentUser) return;
    const channel = supabase.channel('online-users', { config: { presence: { key: currentUser.id } } });
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const ids: string[] = [];
        Object.values(state).forEach((presences: any) => {
          presences.forEach((p: any) => { if (p.user_id) ids.push(p.user_id); });
        });
        setOnlineUsers(Array.from(new Set(ids)));
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') await channel.track({ user_id: currentUser.id });
      });
    return () => { supabase.removeChannel(channel); };
  }, [currentUser?.id]);

  useEffect(() => {
    if (!currentUser) return;
    const updateSeen = async () => {
      await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentUser.id);
    };
    updateSeen();
    const interval = setInterval(updateSeen, 30000);
    return () => clearInterval(interval);
  }, [currentUser?.id]);

  const signUp = async (
    email: string,
    password: string,
    profile: { full_name: string; birth_date: string; avatar_url: string },
    invitedBy?: string,
    consents?: Record<string, boolean>,
  ) => {
    const consentIds = Object.entries(consents ?? {})
      .filter(([, v]) => v)
      .map(([k]) => k);

    const { data: authData, error: authError } = await supabase.auth.signUp({
      email, password,
      options: {
        data: {
          full_name: profile.full_name,
          birth_date: profile.birth_date,
          avatar_url: profile.avatar_url,
          invited_by: invitedBy || null,
          consent_ids: consentIds,
          consent_at: new Date().toISOString(),
        },
      },
    });
    if (authError) throw authError;

    if (authData.session && consentIds.length) {
      await recordConsents(
        Object.fromEntries(consentIds.map((id) => [id, { version: LEGAL_VERSION, date: new Date().toISOString() }])),
      ).catch(() => undefined);
    }

    return { needsEmailConfirm: !authData.session };
  };

  const requestPasswordReset = async (email: string) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}${window.location.pathname}#/reset`,
    });
    if (error) throw error;
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
  };

  const signOut = async () => {
    if (currentUser) await supabase.from('profiles').update({ last_seen: new Date().toISOString() }).eq('id', currentUser.id);
    await supabase.auth.signOut();
  };

  const deleteAccount = async () => {
    const { error } = await supabase.rpc('delete_own_account');
    if (error) throw error;
    await supabase.auth.signOut();
  };

  const updateProfile = async (patch: Partial<Profile>) => {
    if (!currentUser) return;
    const { error } = await supabase.from('profiles').update(patch).eq('id', currentUser.id);
    if (error) throw error;
    setCurrentUser({ ...currentUser, ...patch });
  };

  const updatePerson = async (id: number, patch: Partial<Person>) => {
    const payload = Object.fromEntries(
      Object.entries(patch).map(([k, v]) => [k, v === undefined ? null : v]),
    );
    const { error } = await supabase.from('persons').update(payload).eq('id', id);
    if (error) throw error;
    setPersons((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const deletePerson = async (id: number) => {
    const { error } = await supabase.from('persons').delete().eq('id', id);
    if (error) throw error;

    const orphans = persons.filter((p) => p.id !== id && (p.parent_ids?.includes(id) || p.spouse_id === id));
    await Promise.all(
      orphans.map((p) =>
        supabase
          .from('persons')
          .update({
            parent_ids: (p.parent_ids ?? []).filter((x) => x !== id),
            spouse_id: p.spouse_id === id ? null : p.spouse_id,
          })
          .eq('id', p.id),
      ),
    );

    setPersons((prev) =>
      prev
        .filter((p) => p.id !== id)
        .map((p) => ({
          ...p,
          parent_ids: (p.parent_ids ?? []).filter((x) => x !== id),
          spouse_id: p.spouse_id === id ? undefined : p.spouse_id,
        })),
    );
  };

  const addPerson = async (person: Omit<Person, 'id' | 'user_id'>): Promise<Person> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = (currentUser as any)?.family_owner_id || user.id;
    const { data, error } = await supabase.from('persons').insert({ ...person, user_id: ownerId }).select().single();
    if (error) throw error;
    setPersons((prev) => [...prev, data as Person]);
    return data as Person;
  };

  const linkPersonToMe = async (personId: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');

    await supabase.from('persons').update({ is_me: false, linked_user_id: null }).eq('user_id', user.id);

    const { error } = await supabase.from('persons')
      .update({ is_me: true, linked_user_id: user.id })
      .eq('id', personId);
    if (error) throw error;

    setPersons(prev => prev.map(p => ({
      ...p,
      is_me: p.id === personId,
      linked_user_id: p.id === personId ? user.id : undefined
    })));
  };

  const unlinkPersonFromMe = async (personId: number) => {
    const { error } = await supabase.from('persons')
      .update({ is_me: false, linked_user_id: null })
      .eq('id', personId);
    if (error) throw error;

    setPersons(prev => prev.map(p =>
      p.id === personId ? { ...p, is_me: false, linked_user_id: undefined } : p
    ));
  };

  const addEvent = async (event: Omit<TimelineEvent, 'id' | 'user_id'>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = (currentUser as any)?.family_owner_id || user.id;
    const { data, error } = await supabase.from('events').insert({ ...event, user_id: ownerId }).select().single();
    if (error) throw error;
    setEvents((prev) => [...prev, data as TimelineEvent]);
  };

  const addPost = async (post: { caption: string; image_url?: string; is_public: boolean }) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const { data, error } = await supabase.from('posts').insert({
      user_id: user.id, author_name: currentUser?.full_name ?? 'Без имени',
      avatar_url: currentUser?.avatar_url ?? '', caption: post.caption,
      image_url: post.image_url, is_public: post.is_public,
    }).select().single();
    if (error) throw error;
    setPosts((prev) => [data as Post, ...prev]);
  };

  const addPhoto = async (photo: Omit<Photo, 'id' | 'user_id' | 'created_at'>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const ownerId = (currentUser as any)?.family_owner_id || user.id;
    const { data, error } = await supabase.from('photos').insert({ ...photo, user_id: ownerId }).select().single();
    if (error) throw error;
    setPhotos((prev) => [data as Photo, ...prev]);
  };

  const deletePhoto = async (id: number) => {
    const { error } = await supabase.from('photos').delete().eq('id', id);
    if (error) throw error;
    setPhotos((prev) => prev.filter((p) => p.id !== id));
  };

  const uploadAvatar = async (file: File): Promise<string> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const fileName = `${user.id}/avatar-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(fileName, file, { upsert: true, contentType: file.type || 'image/jpeg' });
    if (error) throw error;
    const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const uploadPhoto = async (file: File, folder = 'photos'): Promise<string> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const fileName = `${user.id}/${folder}/photo-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('avatars').upload(fileName, file, { contentType: file.type || 'image/jpeg' });
    if (error) throw error;
    const { data } = supabase.storage.from('avatars').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const sendMessage = async (receiverId: string, text: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const { error } = await supabase.from('messages').insert({ sender_id: user.id, receiver_id: receiverId, text: text.trim() });
    if (error) throw error;
  };

  const getMessages = async (otherUserId: string): Promise<Message[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('Не авторизован');
    const { data, error } = await supabase.from('messages').select('*')
      .or(`and(sender_id.eq.${user.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user.id})`)
      .order('created_at', { ascending: true });
    if (error) throw error;
    return (data as Message[]) ?? [];
  };

  const getAllUsers = async (): Promise<ChatUser[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const ownerId = (currentUser as any)?.family_owner_id || user.id;
    const { data, error } = await supabase.from('profiles')
      .select('id, full_name, avatar_url, last_seen, public_id')
      .or(`id.eq.${ownerId},family_owner_id.eq.${ownerId}`)
      .neq('id', user.id);
    if (error) throw error;
    return (data as ChatUser[]) ?? [];
  };

  const markMessagesAsRead = async (senderId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from('messages').update({ is_read: true })
      .eq('receiver_id', user.id).eq('sender_id', senderId).eq('is_read', false);
  };

  const searchUserByPublicId = async (publicId: string): Promise<ChatUser | null> => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, avatar_url, last_seen, public_id')
      .eq('public_id', publicId.trim().toUpperCase())
      .maybeSingle();
    if (error) throw error;
    return (data as ChatUser) || null;
  };

  /** Редактировать текст своего сообщения (в т.ч. заметки в «Избранном») */
  const updateMessage = async (id: number, text: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase
      .from('messages')
      .update({ text: text.trim() })
      .eq('id', id)
      .eq('sender_id', user.id);
    if (error) throw error;
  };

  /** Удалить своё сообщение (в т.ч. заметку в «Избранном») */
  const deleteMessage = async (id: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase
      .from('messages')
      .delete()
      .eq('id', id)
      .eq('sender_id', user.id);
    if (error) throw error;
  };

  const recordConsents = async (consents: Record<string, { version: string; date: string }>) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const rows = Object.entries(consents).map(([id, meta]) => ({
      user_id: user.id,
      consent_id: id,
      version: meta.version,
      lang: localStorage.getItem('fa.lang') || 'ru',
      accepted_at: meta.date,
      user_agent: navigator.userAgent.slice(0, 256),
    }));
    if (!rows.length) return;
    const { error } = await supabase.from('user_consents').insert(rows);
    if (error) throw error;
  };

  const revokeConsent = async (consentId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('user_consents')
      .update({ revoked_at: new Date().toISOString() })
      .eq('user_id', user.id)
      .eq('consent_id', consentId)
      .is('revoked_at', null);
    if (error) throw error;
  };

  const getMyConsents = async (): Promise<ConsentRecord[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('user_consents')
      .select('consent_id, version, accepted_at, revoked_at')
      .eq('user_id', user.id)
      .order('accepted_at', { ascending: true });
    if (error) return [];
    return ((data as any[]) ?? []).map((r) => ({
      id: r.consent_id,
      version: r.version,
      accepted_at: r.accepted_at,
      revoked_at: r.revoked_at ?? undefined,
    }));
  };

  const exportMyData = async (): Promise<Blob> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const ownerId = (currentUser as any)?.family_owner_id || user.id;

    const [profile, personsRes, eventsRes, photosRes, postsRes, messagesRes, consentsRes] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', user.id).maybeSingle(),
      supabase.from('persons').select('*').eq('user_id', ownerId),
      supabase.from('events').select('*').eq('user_id', ownerId),
      supabase.from('photos').select('*').eq('user_id', ownerId),
      supabase.from('posts').select('*').eq('user_id', user.id),
      supabase.from('messages')
        .select('*')
        .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`),
      supabase.from('user_consents').select('*').eq('user_id', user.id),
    ]);

    const packet = {
      exported_at: new Date().toISOString(),
      format_version: 1,
      note: 'Машинночитаемая копия ваших данных (GDPR Art. 20 / 152-ФЗ ст. 18)',
      account: { id: user.id, email: user.email, profile: profile.data },
      persons: personsRes.data ?? [],
      events: eventsRes.data ?? [],
      photos: photosRes.data ?? [],
      posts: postsRes.data ?? [],
      messages: messagesRes.data ?? [],
      consents: consentsRes.data ?? [],
    };

    return new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
  };

  const getFavorites = async (): Promise<FavoriteItem[]> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return [];
    const { data, error } = await supabase
      .from('favorites')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });
    if (error) return [];
    return (data as FavoriteItem[]) ?? [];
  };

  const pinContact = async (userId: string, label?: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('favorites').upsert(
      { user_id: user.id, type: 'contact', target_user_id: userId, label: label ?? null },
      { onConflict: 'user_id,type,target_user_id' },
    );
    if (error) throw error;
  };

  const unpinContact = async (userId: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('favorites')
      .delete().eq('user_id', user.id).eq('type', 'contact').eq('target_user_id', userId);
    if (error) throw error;
  };

  const isContactPinned = async (userId: string): Promise<boolean> => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return false;
    const { data } = await supabase.from('favorites')
      .select('id').eq('user_id', user.id).eq('type', 'contact').eq('target_user_id', userId).maybeSingle();
    return !!data;
  };

  const pinMessage = async (targetId: number, otherUserId: string, label?: string) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) throw new Error('auth.notSignedIn');
    const { error } = await supabase.from('favorites').upsert(
      {
        user_id: user.id, type: 'message', target_id: targetId,
        other_user_id: otherUserId, label: label ?? null,
      },
      { onConflict: 'user_id,type,target_id' },
    );
    if (error) throw error;
  };

  const unpinMessage = async (targetId: number) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase.from('favorites')
      .delete().eq('user_id', user.id).eq('type', 'message').eq('target_id', targetId);
    if (error) throw error;
  };

  return (
    <Ctx.Provider value={{
      currentUser, persons, events, posts, photos, onlineUsers, loading,
      signUp, signIn, signOut, deleteAccount, requestPasswordReset, updateProfile,
      updatePerson, deletePerson, addPerson, linkPersonToMe, unlinkPersonFromMe,
      addEvent, addPost, addPhoto, deletePhoto, uploadAvatar, uploadPhoto,
      sendMessage, getMessages, getAllUsers, markMessagesAsRead, searchUserByPublicId,
      updateMessage, deleteMessage,
      recordConsents, revokeConsent, getMyConsents, exportMyData,
      getFavorites, pinContact, unpinContact, isContactPinned, pinMessage, unpinMessage,
    }}>
      {children}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp должен использоваться внутри AppProvider');
  return ctx;
}