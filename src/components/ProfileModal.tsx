import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, Calendar, Camera, Check, CheckCheck, ChevronRight, Clock3,
  Copy, Globe2, Hash, Heart, MapPin, MessageCircle, Pencil, Rss, Search,
  UserPlus, Users, X, Eye,
} from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import type { Post, Profile } from '../types';
import { DEFAULT_AVATAR, formatDate } from '../utils';

interface Props {
  profile: Profile;
  onClose: () => void;
  canEdit?: boolean;
}

type View = 'profile' | 'friends' | 'posts';

export default function ProfileModal({ profile, onClose, canEdit = false }: Props) {
  const {
    currentUser, posts, updateProfile, uploadAvatar, getFriends,
    getFriendshipStatus, sendFriendRequest, openChat,
  } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();
  const [view, setView] = useState<View>('profile');
  const [activeProfile, setActiveProfile] = useState(profile);
  const [friends, setFriends] = useState<Profile[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendSearch, setFriendSearch] = useState('');
  const [friendshipStatus, setFriendshipStatus] = useState<'none' | 'pending_outgoing' | 'pending_incoming' | 'friends'>('none');
  const [friendshipLoading, setFriendshipLoading] = useState(false);
  const [requestSending, setRequestSending] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(profile.full_name);
  const [birthDate, setBirthDate] = useState(profile.birth_date);
  const [city, setCity] = useState(profile.city ?? '');
  const [biography, setBiography] = useState(profile.biography ?? '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');

  const isOwnProfile = canEdit && activeProfile.id === profile.id && activeProfile.id === currentUser?.id;
  const profilePosts = useMemo(
    () => posts
      .filter((post) => post.user_id === activeProfile.id && (
        post.is_public || activeProfile.id === currentUser?.id || friendshipStatus === 'friends'
      ))
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [posts, activeProfile.id, currentUser?.id, friendshipStatus],
  );
  const hidePosts = !isOwnProfile && !!activeProfile.privacy?.hide_posts;
  const visibleFriends = useMemo(() => {
    const query = friendSearch.trim().toLocaleLowerCase();
    if (!query) return friends;
    return friends.filter((friend) =>
      friend.full_name.toLocaleLowerCase().includes(query)
      || (friend.city ?? '').toLocaleLowerCase().includes(query),
    );
  }, [friends, friendSearch]);

  useEffect(() => {
    setActiveProfile(profile);
  }, [profile.id, profile.full_name, profile.birth_date, profile.avatar_url, profile.biography, profile.city]);

  useEffect(() => {
    let active = true;
    setFriendsLoading(true);
    setFriends([]);
    getFriends(activeProfile.id)
      .then((result) => { if (active) setFriends(result); })
      .catch((error: unknown) => {
        if (active) {
          toast(`${t('profile.friendsLoadError')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
        }
      })
      .finally(() => { if (active) setFriendsLoading(false); });
    return () => { active = false; };
  }, [activeProfile.id, getFriends, t, toast]);

  useEffect(() => {
    if (!currentUser || activeProfile.id === currentUser.id) {
      setFriendshipStatus('none');
      setFriendshipLoading(false);
      return;
    }
    let active = true;
    setFriendshipLoading(true);
    getFriendshipStatus(activeProfile.id)
      .then((status) => {
        if (active) setFriendshipStatus(status);
      })
      .catch((error: unknown) => {
        if (active) toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
      })
      .finally(() => {
        if (active) setFriendshipLoading(false);
      });
    return () => { active = false; };
  }, [activeProfile.id, currentUser?.id, getFriendshipStatus, t, toast]);

  useEffect(() => {
    setName(profile.full_name);
    setBirthDate(profile.birth_date);
    setCity(profile.city ?? '');
    setBiography(profile.biography ?? '');
    setAvatarFile(null);
    setAvatarPreview('');
  }, [profile.id, profile.full_name, profile.birth_date, profile.city, profile.biography]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  const goBack = () => {
    if (view === 'posts') {
      setView('profile');
    } else if (view === 'friends') {
      setView('profile');
      setFriendSearch('');
    } else if (activeProfile.id !== profile.id) {
      setActiveProfile(profile);
      setView('friends');
    }
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (editing) {
        setEditing(false);
      } else if (view !== 'profile' || activeProfile.id !== profile.id) {
        goBack();
      } else {
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editing, view, activeProfile.id, profile.id, onClose]);

  const save = async () => {
    if (!name.trim()) {
      toast(t('tree.errName'), 'warning');
      return;
    }
    setSaving(true);
    try {
      const avatarUrl = avatarFile ? await uploadAvatar(avatarFile) : profile.avatar_url;
      await updateProfile({
        full_name: name.trim(),
        birth_date: birthDate,
        city: city.trim(),
        biography: biography.trim(),
        avatar_url: avatarUrl,
      });
      setEditing(false);
      setAvatarFile(null);
      setAvatarPreview('');
      toast(t('modal.saveOk'), 'success');
    } catch (error) {
      toast(`${t('modal.saveError')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openFriendProfile = (friend: Profile) => {
    setActiveProfile(friend);
    setView('profile');
    setEditing(false);
  };

  const copyPublicId = async () => {
    if (!activeProfile.public_id) return;
    try {
      await navigator.clipboard.writeText(activeProfile.public_id);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const addFriend = async () => {
    setRequestSending(true);
    try {
      await sendFriendRequest(activeProfile.id);
      setFriendshipStatus('pending_outgoing');
      toast(t('profile.requestSentToast'), 'success');
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setRequestSending(false);
    }
  };

  const messageFriend = () => {
    openChat({
      id: activeProfile.id,
      full_name: activeProfile.full_name,
      avatar_url: activeProfile.avatar_url,
      last_seen: activeProfile.last_seen,
      public_id: activeProfile.public_id,
    });
    onClose();
  };

  const imageForProfile = (target: Profile, isOwner: boolean) => (
    target.privacy?.hide_avatar && !isOwner
      ? DEFAULT_AVATAR
      : target.avatar_url || DEFAULT_AVATAR
  );

  return (
    <div className="fixed inset-0 z-50 bg-bark/70 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-4 animate-fade-in" onClick={onClose}>
      <div className="bg-cream dark:bg-[#232020] w-full md:max-w-4xl max-h-[95dvh] sheet overflow-y-auto rounded-t-3xl md:rounded-[2.5rem] shadow-2xl relative animate-slide-up" onClick={(event) => event.stopPropagation()}>
        <button onClick={onClose} aria-label={t('common.close')} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/90 dark:bg-black/50 flex items-center justify-center text-bark dark:text-white shadow-lg z-20">
          <X size={20} />
        </button>
        <div className={`relative overflow-hidden bg-gradient-to-br from-[#cbdcc8] via-[#f0cdb9] to-[#f3e2d2] dark:from-[#4a5949] dark:via-[#66493e] dark:to-[#423f36] ${view === 'profile' ? 'h-48' : 'h-24'}`}>
          <div className="absolute -right-10 -top-24 h-72 w-72 rounded-full border border-white/45 dark:border-white/10" />
          <div className="absolute right-12 -top-12 h-48 w-48 rounded-full border border-terra/20 dark:border-white/10" />
          <div className="absolute left-1/3 bottom-0 h-24 w-64 rounded-full bg-white/45 blur-3xl dark:bg-sage/15" />
        </div>

        {view === 'profile' ? (
          <div className="px-5 md:px-10 pb-8 -mt-10 relative z-10">
            {activeProfile.id !== profile.id && (
              <button onClick={goBack} className="mb-3 inline-flex items-center gap-2 text-sm font-medium text-bark/60 dark:text-white/60 hover:text-terra transition">
                <ArrowLeft size={17} /> {t('profile.backToFriends')}
              </button>
            )}
            <div className="flex flex-col sm:flex-row items-center sm:items-end gap-4">
              {editing ? (
                <label className="relative h-32 w-32 shrink-0 cursor-pointer rounded-full shadow-2xl">
                  <img src={avatarPreview || profile.avatar_url || DEFAULT_AVATAR} alt="" className="h-full w-full rounded-full bg-white object-cover ring-[6px] ring-cream dark:ring-[#232020]" />
                  <span className="absolute bottom-0 right-0 grid h-9 w-9 place-items-center rounded-full border-2 border-cream bg-sage text-white shadow-md dark:border-[#232020]">
                    <Camera size={16} />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) {
                        setAvatarFile(file);
                        setAvatarPreview(URL.createObjectURL(file));
                      }
                    }}
                  />
                </label>
              ) : (
                <img src={imageForProfile(activeProfile, isOwnProfile)} alt="" className="h-32 w-32 shrink-0 rounded-full bg-white object-cover shadow-2xl ring-[6px] ring-cream dark:ring-[#232020]" />
              )}
              <div className="flex-1 text-center sm:text-left pb-2 min-w-0">
                {editing ? (
                  <input value={name} onChange={(event) => setName(event.target.value)} className="input text-xl font-serif font-bold" aria-label={t('tree.fullName')} />
                ) : (
                  <h2 title={activeProfile.full_name} className="truncate whitespace-nowrap font-serif text-2xl font-bold text-bark dark:text-white md:text-3xl">{activeProfile.full_name}</h2>
                )}
                {activeProfile.public_id && (
                  <button
                    type="button"
                    onClick={() => void copyPublicId()}
                    aria-label={copiedId ? t('common.copied') : t('profile.copyId')}
                    className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/75 dark:bg-black/25 px-3 py-1.5 text-xs text-bark/60 dark:text-white/70 font-mono hover:bg-white dark:hover:bg-black/40 transition"
                    title={t('profile.copyId')}
                  >
                    <Hash size={14} />
                    <span>{activeProfile.public_id}</span>
                    {copiedId ? <Check size={14} className="text-sage" /> : <Copy size={13} />}
                  </button>
                )}
              </div>
              {isOwnProfile && !editing && (
                <button onClick={() => setEditing(true)} className="mb-2 btn-ghost flex items-center gap-2">
                  <Pencil size={16} /> {t('modal.edit')}
                </button>
              )}
            </div>

            {editing ? (
              <div className="mt-6 space-y-4">
                <label className="block text-sm font-medium text-bark/80 dark:text-white/80">
                  {t('tree.birthDate')}
                  <input type="date" value={birthDate} onChange={(event) => setBirthDate(event.target.value)} className="input mt-1" />
                </label>
                <label className="block text-sm font-medium text-bark/80 dark:text-white/80">
                  {t('tree.city')}
                  <input value={city} onChange={(event) => setCity(event.target.value)} className="input mt-1" />
                </label>
                <label className="block text-sm font-medium text-bark/80 dark:text-white/80">
                  {t('tree.biography')}
                  <textarea value={biography} onChange={(event) => setBiography(event.target.value)} className="input mt-1 h-28 resize-none" />
                </label>
                <div className="flex gap-2">
                  <button onClick={() => setEditing(false)} className="btn-ghost flex-1">{t('common.cancel')}</button>
                  <button onClick={save} disabled={saving} className="btn-primary flex-1">{saving ? t('tree.saving') : t('modal.saveChanges')}</button>
                </div>
              </div>
            ) : (
              <div className="mt-6 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  {activeProfile.birth_date && !activeProfile.privacy?.hide_birth_date && (
                    <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-black/20 px-4 py-3 text-sm text-bark/70 dark:text-white/70">
                      <Calendar size={17} className="text-sage" /> {formatDate(activeProfile.birth_date)}
                    </div>
                  )}
                  <button
                    onClick={() => setView('friends')}
                    aria-label={`${t('profile.friends')}: ${friendsLoading ? '…' : friends.length}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-sage/15 bg-gradient-to-br from-sage/10 to-sage/5 px-4 py-3 text-sm font-semibold text-sageDark shadow-sm transition hover:-translate-y-0.5 hover:border-sage/30 hover:shadow-md dark:text-sage"
                  >
                    <Users size={17} />
                    <span>{t('profile.friends')}</span>
                    <span className="min-w-7 rounded-full bg-white/80 px-2 py-0.5 text-center dark:bg-black/20">
                      {friendsLoading ? '…' : friends.length}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                  {activeProfile.city && (
                    <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-black/20 px-4 py-3 text-sm text-bark/70 dark:text-white/70">
                      <MapPin size={17} className="text-terra" /> {activeProfile.city}
                    </div>
                  )}
                </div>
                {!isOwnProfile && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void addFriend()}
                      disabled={friendshipLoading || requestSending || friendshipStatus !== 'none'}
                      className={`min-h-12 rounded-2xl px-3 py-3 text-sm font-semibold flex items-center justify-center gap-2 transition shadow-sm ${
                        friendshipStatus === 'friends'
                          ? 'bg-sage/15 text-sageDark dark:text-sage'
                          : 'bg-gradient-to-r from-sage to-[#6e9a80] text-white hover:shadow-lg hover:brightness-105'
                      } disabled:cursor-default disabled:hover:brightness-100`}
                    >
                      {friendshipStatus === 'friends'
                        ? <><CheckCheck size={17} /> {t('profile.alreadyFriends')}</>
                        : friendshipStatus === 'pending_outgoing'
                          ? <><Clock3 size={17} /> {t('profile.requestPending')}</>
                          : friendshipStatus === 'pending_incoming'
                            ? <><Clock3 size={17} /> {t('profile.requestReceived')}</>
                            : <><UserPlus size={17} /> {friendshipLoading || requestSending ? t('common.loading') : t('profile.addFriend')}</>}
                    </button>
                    <button
                      onClick={messageFriend}
                      className="min-h-12 rounded-2xl px-3 py-3 text-sm font-semibold flex items-center justify-center gap-2 bg-white dark:bg-white/10 border border-bark/10 dark:border-white/10 text-bark dark:text-white hover:border-terra/40 hover:bg-terra/5 transition"
                    >
                      <MessageCircle size={17} /> {t('profile.write')}
                    </button>
                  </div>
                )}
                <div className="bg-white dark:bg-black/20 p-5 rounded-2xl border border-bark/5 dark:border-white/5 min-h-20">
                  <p className="text-bark/80 dark:text-white/70 leading-relaxed whitespace-pre-wrap">
                    {activeProfile.privacy?.hide_biography && !isOwnProfile
                      ? '—'
                      : activeProfile.biography || t('modal.noBio')}
                  </p>
                </div>
                <button
                  onClick={() => setView('posts')}
                  className="w-full flex items-center gap-3 rounded-2xl bg-white dark:bg-black/20 p-4 text-left border border-bark/5 dark:border-white/5 hover:border-sage/40 hover:shadow-warm transition"
                >
                  <span className="w-11 h-11 rounded-xl bg-terra/10 text-terra flex items-center justify-center"><Rss size={20} /></span>
                  <span className="flex-1">
                    <span className="block font-semibold text-bark dark:text-white">{t('profile.posts')}</span>
                    <span className="block text-xs text-bark/50 dark:text-white/50">{hidePosts ? t('profile.postsHidden') : profilePosts.length}</span>
                  </span>
                  <ChevronRight size={18} className="text-bark/40" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="px-5 md:px-10 pb-8 pt-5 relative z-10">
            <button onClick={goBack} className="inline-flex items-center gap-2 text-sm font-medium text-bark/60 dark:text-white/60 hover:text-terra transition mb-4">
              <ArrowLeft size={17} />
              {view === 'friends' || view === 'posts' ? t('profile.backToProfile') : t('profile.backToFriends')}
            </button>

            {view === 'friends' ? (
              <section>
                <div className="mb-5 flex items-end justify-between gap-3">
                  <div>
                    <h2 className="font-serif text-2xl md:text-3xl text-bark dark:text-white">{t('profile.friends')}</h2>
                    <p className="mt-1 text-sm text-bark/50 dark:text-white/50">{activeProfile.full_name}</p>
                  </div>
                  <span className="rounded-full bg-sage/10 px-3 py-1.5 text-sm font-semibold text-sageDark dark:text-sage">
                    {friendsLoading ? '…' : friends.length}
                  </span>
                </div>
                {friends.length > 0 && (
                  <div className="relative mb-4">
                    <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-bark/40" />
                    <input
                      value={friendSearch}
                      onChange={(event) => setFriendSearch(event.target.value)}
                      placeholder={t('profile.friendsSearch')}
                      className="input pl-10"
                    />
                  </div>
                )}
                {friendsLoading ? (
                  <div className="space-y-2" aria-label={t('common.loading')}>
                    {[0, 1, 2].map((item) => (
                      <div key={item} className="flex animate-pulse items-center gap-3 rounded-2xl border border-bark/5 bg-white/70 p-3 dark:border-white/5 dark:bg-black/20">
                        <span className="h-12 w-12 rounded-full bg-sage/15" />
                        <span className="flex-1 space-y-2">
                          <span className="block h-3 w-2/5 rounded bg-bark/10 dark:bg-white/10" />
                          <span className="block h-2.5 w-1/4 rounded bg-bark/5 dark:bg-white/5" />
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="space-y-2">
                    {visibleFriends.map((friend) => (
                      <button
                        key={friend.id}
                        onClick={() => openFriendProfile(friend)}
                        className="group w-full flex items-center gap-3 p-3 rounded-2xl bg-white dark:bg-black/20 border border-bark/5 dark:border-white/5 hover:border-sage/40 hover:shadow-warm text-left transition hover:-translate-y-0.5"
                      >
                        <img src={imageForProfile(friend, false)} alt="" className="w-12 h-12 rounded-full object-cover bg-sage/10 ring-2 ring-white transition group-hover:ring-sage/30 dark:ring-white/10" />
                        <span className="flex-1 min-w-0">
                          <span className="block font-semibold text-bark dark:text-white truncate">{friend.full_name}</span>
                          {friend.city && <span className="block text-xs text-bark/50 dark:text-white/50 truncate">{friend.city}</span>}
                        </span>
                        <ChevronRight size={18} className="text-bark/35 shrink-0 transition group-hover:translate-x-0.5 group-hover:text-sage" />
                      </button>
                    ))}
                    {visibleFriends.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-bark/15 bg-white/40 p-8 text-center dark:border-white/15 dark:bg-black/10">
                        <Users size={28} className="mx-auto text-sage/70 mb-2" />
                        <p className="font-medium text-bark dark:text-white">
                          {friends.length ? t('profile.noFriendsMatch') : t('profile.noFriends')}
                        </p>
                        {!friends.length && <p className="text-sm text-bark/50 dark:text-white/50 mt-1">{t('profile.noFriendsHint')}</p>}
                      </div>
                    )}
                  </div>
                )}
              </section>
            ) : (
              <section>
                <div className="mb-5 flex items-center gap-3 rounded-2xl border border-sage/15 bg-gradient-to-r from-sage/10 via-white/80 to-terra/10 p-4 shadow-sm dark:from-sage/10 dark:via-white/5 dark:to-terra/10">
                  <img src={imageForProfile(activeProfile, isOwnProfile)} alt="" className="h-12 w-12 rounded-full bg-white object-cover ring-2 ring-white shadow-sm dark:ring-white/10" />
                  <div className="min-w-0 flex-1">
                    <h2 className="font-serif text-2xl text-bark dark:text-white">{t('profile.posts')}</h2>
                    <p className="truncate text-sm text-bark/55 dark:text-white/55">{activeProfile.full_name}</p>
                  </div>
                  <span className="rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-sageDark shadow-sm dark:bg-black/20 dark:text-sage">
                    {profilePosts.length}
                  </span>
                </div>
                {hidePosts ? (
                  <div className="rounded-2xl border border-dashed border-bark/15 dark:border-white/15 p-8 text-center">
                    <Rss size={28} className="mx-auto text-sage/70 mb-2" />
                    <p className="font-medium text-bark dark:text-white">{t('profile.postsHidden')}</p>
                  </div>
                ) : profilePosts.length ? (
                  <div className="space-y-4">
                    {profilePosts.map((post) => <ProfilePost key={post.id} post={post} author={activeProfile} />)}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-bark/15 dark:border-white/15 p-8 text-center">
                    <Rss size={28} className="mx-auto text-sage/70 mb-2" />
                    <p className="font-medium text-bark dark:text-white">{t('profile.noPosts')}</p>
                    <p className="text-sm text-bark/50 dark:text-white/50 mt-1">{t('profile.noPostsHint')}</p>
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ProfilePost({ post, author }: { post: Post; author: Profile }) {
  const { t } = useI18n();
  return (
    <article className="group overflow-hidden rounded-3xl border border-sage/15 bg-white shadow-warm transition duration-300 hover:-translate-y-0.5 hover:shadow-warm-lg dark:border-white/10 dark:bg-[#232020]">
      <header className="relative flex items-center gap-3 bg-gradient-to-r from-sage/10 via-white to-terra/10 px-4 py-4 dark:from-sage/10 dark:via-white/5 dark:to-terra/10">
        <span className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-sage/70 via-terra/60 to-sage/40" />
        <img src={author.avatar_url || DEFAULT_AVATAR} alt="" className="h-11 w-11 rounded-full bg-white object-cover ring-2 ring-white shadow-sm dark:ring-white/10" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-bark dark:text-white">{author.full_name}</p>
          <p className="mt-0.5 text-xs text-bark/50 dark:text-white/50">{formatDate(post.created_at)}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-medium ${
          post.is_public
            ? 'bg-sage/15 text-sageDark dark:text-sage'
            : 'bg-terra/10 text-terraDark dark:text-[#e3a58b]'
        }`}>
          {post.is_public ? <Globe2 size={13} /> : <Users size={13} />}
          {t(post.is_public ? 'feed.inPublic' : 'feed.inFamily')}
        </span>
      </header>
      {post.image_url && (
        <div className="overflow-hidden bg-sage/5 dark:bg-black/20">
          <img
            src={post.image_url}
            alt=""
            loading="lazy"
            className="aspect-[4/3] max-h-[34rem] w-full object-cover transition duration-500 group-hover:scale-[1.015]"
          />
        </div>
      )}
      {post.caption && (
        <div className="px-5 pb-4 pt-4">
          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-bark/80 dark:text-white/80">
            <span className="mr-1 font-semibold text-bark dark:text-white">{author.full_name}</span>
            {post.caption}
          </p>
        </div>
      )}
      <footer className="flex items-center gap-5 border-t border-bark/5 px-5 py-3.5 text-sm text-bark/55 dark:border-white/10 dark:text-white/55">
        <span className={`inline-flex items-center gap-1.5 ${post.is_liked_by_me ? 'text-terra' : ''}`}>
          <Heart size={17} fill={post.is_liked_by_me ? 'currentColor' : 'none'} />
          <span className="font-medium tabular-nums">{post.likes ?? 0}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MessageCircle size={17} />
          <span className="font-medium tabular-nums">{post.comments_count ?? 0}</span>
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 text-xs">
          <Eye size={16} />
          <span className="tabular-nums">{post.views ?? 0}</span>
        </span>
      </footer>
    </article>
  );
}
