import { useEffect, useState } from 'react';
import {
  Calendar, Edit3, MapPin, X, Image as ImageIcon, Link as LinkIcon,
  Users, Heart, Baby, Plus, Camera, Trash2, Sparkles, Hash,
  UserCheck, UserX, Copy, Check, Home
} from 'lucide-react';
import type { Person } from '../types';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import { formatDate, initialsAvatar } from '../utils';
import { supabase } from '../supabaseClient';

interface Props {
  person: Person;
  onClose: () => void;
  isOwnProfile?: boolean;
  onDeleted?: () => void;
}

export default function PersonModal({ person, onClose, isOwnProfile = false, onDeleted }: Props) {
  const {
    updatePerson, updateProfile, currentUser, uploadAvatar, uploadPhoto,
    persons, deletePerson, linkPersonToMe, unlinkPersonFromMe
  } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();

  const [view, setView] = useState<'main' | 'settings' | 'links'>('main');
  const [saving, setSaving] = useState(false);

  const [editName, setEditName] = useState(person.full_name);
  const [editBirthDate, setEditBirthDate] = useState(person.birth_date);
  const [editDeathDate, setEditDeathDate] = useState(person.death_date ?? '');
  const [editBirthPlace, setEditBirthPlace] = useState(person.birth_place ?? '');
  const [editGender, setEditGender] = useState<'male' | 'female'>(person.gender || 'male');
  const [editBio, setEditBio] = useState(person.biography ?? '');
  const [editCity, setEditCity] = useState(person.city ?? '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [newGalleryPhotos, setNewGalleryPhotos] = useState<File[]>([]);

  const [linkType, setLinkType] = useState<'parent' | 'spouse' | 'child' | null>(null);
  const [copied, setCopied] = useState(false);
  const [targetPublicId, setTargetPublicId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  useEffect(() => {
    const fetchId = async () => {
      if (isOwnProfile) {
        setTargetPublicId(currentUser?.public_id || null);
      } else if (person.linked_user_id) {
        const { data } = await supabase
          .from('profiles')
          .select('public_id')
          .eq('id', person.linked_user_id)
          .maybeSingle();
        setTargetPublicId((data as any)?.public_id || null);
      } else {
        setTargetPublicId(null);
      }
    };
    fetchId();
  }, [isOwnProfile, currentUser?.public_id, person.linked_user_id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (view !== 'main') setView('main');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [view, onClose]);

  const canEdit = isOwnProfile || currentUser?.id === person.user_id;
  const isLinkedToMe = person.linked_user_id === currentUser?.id;
  const isMyAccountLinkedToSomething = persons.some(p => p.linked_user_id === currentUser?.id);

  const parents = persons.filter(p => person.parent_ids.includes(p.id));
  const children = persons.filter(p => p.parent_ids.includes(person.id));
  const spouse = persons.find(p => p.id === person.spouse_id);

  const handleCopyId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleLinkMe = async () => {
    if (confirm(t('modal.linkConfirm'))) {
      await linkPersonToMe(person.id);
      onClose();
    }
  };

  const handleUnlinkMe = async () => {
    if (confirm(t('modal.unlinkConfirm'))) {
      await unlinkPersonFromMe(person.id);
      onClose();
    }
  };

  // === УСТАНОВКА СВЯЗИ (без перезагрузки страницы) ===
  const handleAddLink = async (targetId: number) => {
    if (!linkType) return;

    if (linkType === 'parent') {
      if (person.parent_ids.includes(targetId)) return;
      await updatePerson(person.id, { parent_ids: [...person.parent_ids, targetId] });
    } else if (linkType === 'spouse') {
      // Взаимная связь: у второй половины снимаем прежнего супруга, иначе пара «односторонняя».
      const previous = person.spouse_id;
      await updatePerson(person.id, { spouse_id: targetId });
      await updatePerson(targetId, { spouse_id: person.id });
      if (previous && previous !== targetId) {
        await updatePerson(previous, { spouse_id: undefined });
      }
    } else if (linkType === 'child') {
      const child = persons.find((p) => p.id === targetId);
      if (child && !child.parent_ids.includes(person.id)) {
        await updatePerson(targetId, { parent_ids: [...child.parent_ids, person.id] });
      }
    }
    setLinkType(null);
  };

  const handleRemoveLink = async (targetId: number, type: 'parent' | 'spouse' | 'child') => {
    if (type === 'parent') {
      await updatePerson(person.id, { parent_ids: person.parent_ids.filter((id) => id !== targetId) });
    }
    if (type === 'spouse') {
      await updatePerson(person.id, { spouse_id: undefined });
      await updatePerson(targetId, { spouse_id: undefined });
    }
    if (type === 'child') {
      const child = persons.find((p) => p.id === targetId);
      if (child) await updatePerson(targetId, { parent_ids: child.parent_ids.filter((id) => id !== person.id) });
    }
  };

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadPhoto(file, 'gallery');
      await updatePerson(person.id, { photos: [...(person.photos || []), url] });
    } catch (err: any) {
      toast(t('modal.uploadError') + ': ' + err.message, 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveSettings = async () => {
    // Валидация до загрузки файлов — иначе пользователь ждёт аплоада ради ошибки в дате.
    if (!editName.trim()) { toast(t('tree.errName'), 'warning'); return; }
    if (!editBirthDate) { toast(t('tree.errBirth'), 'warning'); return; }
    if (editDeathDate && editBirthDate && editDeathDate < editBirthDate) {
      toast(t('tree.errDeathBefore'), 'warning');
      return;
    }

    setSaving(true);
    try {
      let newAvatarUrl = person.avatar_url;
      if (avatarFile) newAvatarUrl = await uploadAvatar(avatarFile);

      let updatedPhotos = person.photos || [];
      for (const file of newGalleryPhotos) {
        const url = await uploadPhoto(file, 'gallery');
        updatedPhotos.push(url);
      }

      const updates = {
        full_name: editName.trim(),
        birth_date: editBirthDate,
        death_date: editDeathDate || undefined,
        birth_place: editBirthPlace,
        gender: editGender,
        biography: editBio,
        city: editCity,
        avatar_url: newAvatarUrl,
        photos: updatedPhotos,
      };

      if (isOwnProfile) {
        // Профиль и карточка в древе — две разные записи. Раньше правка своего
        // профиля обновляла только profiles, и древо показывало старые данные.
        await updateProfile({
          full_name: updates.full_name,
          birth_date: updates.birth_date,
          biography: updates.biography,
          city: updates.city,
          avatar_url: updates.avatar_url,
        });
        // В own-profile модалке person — синтетический (id: 0), поэтому настоящую
        // карточку древа ищем по привязке аккаунта.
        const ownCard = persons.find((p) => p.linked_user_id === currentUser?.id || p.is_me);
        if (ownCard) await updatePerson(ownCard.id, updates);
      } else {
        await updatePerson(person.id, updates);
      }

      setAvatarFile(null);
      setAvatarPreview('');
      setNewGalleryPhotos([]);
      setView('main');
      toast(t('modal.saveOk'), 'success');
    } catch {
      toast(t('modal.saveError'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (confirm(t('modal.deleteConfirm', { name: person.full_name }))) {
      await deletePerson(person.id);
      if (onDeleted) onDeleted();
      onClose();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setAvatarFile(file); setAvatarPreview(URL.createObjectURL(file)); }
  };

  const handleGalleryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setNewGalleryPhotos(Array.from(e.target.files));
  };

  return (
    <div className="fixed inset-0 z-50 bg-bark/70 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-4 animate-fade-in" onClick={onClose}>
      <div
        className="bg-cream dark:bg-[#232020] w-full md:max-w-3xl sheet overflow-y-auto rounded-t-3xl md:rounded-[2.5rem] shadow-2xl relative animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/90 dark:bg-black/50 hover:bg-white flex items-center justify-center text-bark dark:text-white shadow-lg z-20 transition hover:rotate-90">
          <X size={20} />
        </button>

        <div className="relative">
          <div className="h-40 md:h-52 bg-gradient-to-br from-sage/60 via-terra/40 to-bark/80 relative overflow-hidden">
            <div className="absolute inset-0 opacity-30" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.2'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E")` }} />
          </div>

          <div className="px-5 md:px-10 pb-6 -mt-16 md:-mt-20 flex flex-col md:flex-row items-center md:items-end gap-4 md:gap-8 relative z-10">
            <div className="relative group">
              <img
                src={avatarPreview || person.avatar_url || initialsAvatar(person.full_name)}
                alt=""
                className="w-32 h-32 md:w-40 md:h-40 rounded-full ring-[6px] ring-cream dark:ring-[#232020] shadow-2xl object-cover bg-white"
              />
              <span className={`absolute bottom-2 right-2 w-8 h-8 rounded-full border-4 border-cream dark:border-[#232020] flex items-center justify-center text-white text-sm shadow-md ${editGender === 'male' ? 'bg-blue-500' : 'bg-pink-500'}`}>
                {editGender === 'male' ? '♂' : '♀'}
              </span>
            </div>

            <div className="text-center md:text-left pb-2 flex-1">
              <h2 className="font-serif text-3xl md:text-4xl text-bark dark:text-white leading-tight font-bold">
                {person.full_name}
              </h2>
              <p className="text-bark/60 dark:text-white/60 text-sm md:text-base mt-1 flex items-center justify-center md:justify-start gap-2">
                <Sparkles size={16} className="text-terra" />
                {person.is_me ? t('modal.isYou') : (person.linked_user_id ? t('modal.hasAccount') : t('modal.member'))}
              </p>
            </div>
          </div>
        </div>

        {view === 'settings' ? (
          <div className="px-5 md:px-10 pb-10 pt-4 space-y-5 animate-fade-in">
            <div className="flex items-center justify-between border-b border-bark/10 dark:border-white/10 pb-3">
              <h3 className="font-serif text-xl text-bark dark:text-white">{t('modal.editTitle')}</h3>
              <button onClick={() => setView('main')} className="text-sm text-bark/60 hover:text-bark dark:text-white/50 dark:hover:text-white">{t('common.cancel')}</button>
            </div>

            <div className="flex items-center gap-5 bg-white dark:bg-black/20 p-4 rounded-2xl border border-bark/5 dark:border-white/5">
              <label className="cursor-pointer w-20 h-20 rounded-full overflow-hidden bg-sage/10 border-2 border-dashed border-sage/30 flex items-center justify-center relative hover:border-sage transition shrink-0">
                {avatarPreview ? <img src={avatarPreview} className="w-full h-full object-cover" /> : <Camera className="text-sage" size={24} />}
                <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              </label>
              <div>
                <p className="font-medium text-bark dark:text-white text-sm">{t('tree.avatar')}</p>
                <p className="text-xs text-bark/50 dark:text-white/50">{t('tree.avatarHint')}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2"><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.fullName')}</label><input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="input mt-1" /></div>
              <div><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.birthDate')}</label><input type="date" value={editBirthDate} onChange={(e) => setEditBirthDate(e.target.value)} className="input mt-1" /></div>
              <div><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.deathDate')} ({t('common.optional')})</label><input type="date" value={editDeathDate} onChange={(e) => setEditDeathDate(e.target.value)} className="input mt-1" /></div>
              <div><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.birthPlace')}</label><input type="text" value={editBirthPlace} onChange={(e) => setEditBirthPlace(e.target.value)} className="input mt-1" placeholder={t('tree.birthPlaceExample')} /></div>
              <div><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.city')}</label><input type="text" value={editCity} onChange={(e) => setEditCity(e.target.value)} className="input mt-1" placeholder={t('tree.cityExample')} /></div>
              <div className="md:col-span-2">
                <label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.gender')}</label>
                <div className="flex gap-2 mt-1">
                  <button onClick={() => setEditGender('male')} className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${editGender === 'male' ? 'bg-blue-100 text-blue-700 ring-2 ring-blue-400' : 'bg-bark/5 text-bark/60 dark:bg-white/5 dark:text-white/60'}`}>{t('tree.f')}</button>
                  <button onClick={() => setEditGender('female')} className={`flex-1 py-2 rounded-xl text-sm font-medium transition ${editGender === 'female' ? 'bg-pink-100 text-pink-700 ring-2 ring-pink-400' : 'bg-bark/5 text-bark/60 dark:bg-white/5 dark:text-white/60'}`}>{t('tree.m')}</button>
                </div>
              </div>
            </div>

            <div><label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('tree.biography')}</label><textarea value={editBio} onChange={(e) => setEditBio(e.target.value)} className="input mt-1 h-28 resize-none" /></div>

            <div>
              <label className="text-sm font-medium text-bark/80 dark:text-white/80 block mb-2">{t('modal.addToGallery')}</label>
              <label className="cursor-pointer bg-sage/10 hover:bg-sage/20 border border-sage/30 px-4 py-3 rounded-xl text-sm font-medium text-sageDark dark:text-sage flex items-center justify-center gap-2 transition w-full">
                <ImageIcon size={18} /> {t('modal.chooseFiles')}
                <input type="file" accept="image/*" multiple className="hidden" onChange={handleGalleryChange} />
              </label>
              {newGalleryPhotos.length > 0 && <p className="text-xs text-terra mt-2">{t('modal.selectedCount', { n: newGalleryPhotos.length })}</p>}
            </div>

            <div className="pt-4 border-t border-bark/10 dark:border-white/10 flex flex-col gap-3">
              <button onClick={handleSaveSettings} disabled={saving} className="btn-primary w-full">{saving ? t('tree.saving') : t('modal.saveChanges')}</button>
            </div>
          </div>
        ) : view === 'links' ? (
          <div className="px-5 md:px-10 pb-10 pt-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-bark/10 dark:border-white/10 pb-3 mb-5">
              <h3 className="font-serif text-xl text-bark dark:text-white">{t('modal.linksTitle')}</h3>
              <button onClick={() => { setView('main'); setLinkType(null); }} className="text-sm text-bark/60 hover:text-bark dark:text-white/50 dark:hover:text-white">{t('modal.done')}</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white dark:bg-black/20 p-4 rounded-2xl shadow-sm border border-bark/5 dark:border-white/5">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="font-medium text-bark dark:text-white flex items-center gap-2"><Users size={16} className="text-sage" /> {t('modal.parents')}</h4>
                  <button onClick={() => setLinkType('parent')} className="text-xs bg-sage/20 text-sageDark px-2 py-1 rounded-lg hover:bg-sage/30 flex items-center gap-1"><Plus size={12} /> {t('common.add')}</button>
                </div>
                {parents.length === 0 ? <p className="text-xs text-bark/40 dark:text-white/40">{t('modal.notSet')}</p> : parents.map(p => (
                  <div key={p.id} className="flex justify-between items-center py-1 border-b border-bark/5 dark:border-white/5 last:border-0">
                    <span className="text-sm text-bark dark:text-white/80 truncate">{p.full_name}</span>
                    <button onClick={() => handleRemoveLink(p.id, 'parent')} className="text-xs text-terra hover:underline ml-2 shrink-0">{t('modal.remove')}</button>
                  </div>
                ))}
              </div>

              <div className="bg-white dark:bg-black/20 p-4 rounded-2xl shadow-sm border border-bark/5 dark:border-white/5">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="font-medium text-bark dark:text-white flex items-center gap-2"><Heart size={16} className="text-terra" /> {t('tree.spouseField')}</h4>
                  <button onClick={() => setLinkType('spouse')} className="text-xs bg-terra/10 text-terraDark px-2 py-1 rounded-lg hover:bg-terra/20 flex items-center gap-1"><Plus size={12} /> {t('common.add')}</button>
                </div>
                {!spouse ? <p className="text-xs text-bark/40 dark:text-white/40">{t('modal.notSet')}</p> : (
                  <div className="flex justify-between items-center py-1">
                    <span className="text-sm text-bark dark:text-white/80 truncate">{spouse.full_name}</span>
                    <button onClick={() => handleRemoveLink(spouse.id, 'spouse')} className="text-xs text-terra hover:underline ml-2 shrink-0">{t('modal.remove')}</button>
                  </div>
                )}
              </div>

              <div className="bg-white dark:bg-black/20 p-4 rounded-2xl shadow-sm border border-bark/5 dark:border-white/5">
                <div className="flex justify-between items-center mb-3">
                  <h4 className="font-medium text-bark dark:text-white flex items-center gap-2"><Baby size={16} className="text-blue-500" /> {t('modal.children')}</h4>
                  <button onClick={() => setLinkType('child')} className="text-xs bg-blue-50 text-blue-600 px-2 py-1 rounded-lg hover:bg-blue-100 flex items-center gap-1"><Plus size={12} /> {t('common.add')}</button>
                </div>
                {children.length === 0 ? <p className="text-xs text-bark/40 dark:text-white/40">{t('modal.notSet')}</p> : children.map(c => (
                  <div key={c.id} className="flex justify-between items-center py-1 border-b border-bark/5 dark:border-white/5 last:border-0">
                    <span className="text-sm text-bark dark:text-white/80 truncate">{c.full_name}</span>
                    <button onClick={() => handleRemoveLink(c.id, 'child')} className="text-xs text-terra hover:underline ml-2 shrink-0">{t('modal.remove')}</button>
                  </div>
                ))}
              </div>
            </div>

            {linkType && (
              <div className="mt-5 p-4 bg-sage/5 dark:bg-white/5 rounded-2xl border border-sage/20 dark:border-white/10 animate-slide-up">
                <p className="text-sm font-medium mb-3 text-bark dark:text-white">
                  {linkType === 'parent' && t('modal.whoParent')}
                  {linkType === 'child' && t('modal.whoChild')}
                  {linkType === 'spouse' && t('modal.whoSpouse')}
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1 pr-2">
                  {persons.filter(p => p.id !== person.id).map(p => (
                    <button key={p.id} onClick={() => handleAddLink(p.id)} className="w-full text-left flex items-center gap-3 p-2 hover:bg-white dark:hover:bg-black/40 rounded-xl transition border border-transparent hover:border-bark/5">
                      <img src={p.avatar_url} className="w-8 h-8 rounded-full object-cover" />
                      <span className="text-sm text-bark dark:text-white/90">{p.full_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-5 md:px-10 pb-10">
            {!isLinkedToMe && !person.is_me && (
              <div className="bg-gradient-to-r from-sage/10 to-terra/10 dark:from-sage/20 dark:to-terra/20 border border-sage/30 dark:border-sage/50 rounded-2xl p-4 mb-4 flex items-center justify-between animate-fade-in">
                <div>
                  <p className="font-medium text-bark dark:text-white">{t('modal.thisIsYou')}</p>
                  <p className="text-xs text-bark/60 dark:text-white/60">
                    {isMyAccountLinkedToSomething
                      ? t('modal.alreadyLinked')
                      : t('modal.linkHint')}
                  </p>
                </div>
                <button 
                  onClick={handleLinkMe} 
                  disabled={isMyAccountLinkedToSomething}
                  className="px-4 py-2 rounded-xl bg-sage text-white text-sm font-medium hover:bg-sageDark transition flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <UserCheck size={16} /> {t('tree.me')}
                </button>
              </div>
            )}

            {isLinkedToMe && (
              <div className="bg-gradient-to-r from-blue-50 to-sage/10 dark:from-blue-900/20 dark:to-sage/20 border border-blue-200 dark:border-blue-700/50 rounded-2xl p-4 mb-4 flex items-center justify-between animate-fade-in">
                <div>
                  <p className="font-medium text-bark dark:text-white">{t('modal.linkedToYou')}</p>
                  <p className="text-xs text-bark/60 dark:text-white/60">{t('modal.thisIsYouRecord')}</p>
                </div>
                <button onClick={handleUnlinkMe} className="px-3 py-2 rounded-xl bg-white dark:bg-black/30 text-bark dark:text-white text-sm font-medium hover:bg-red-50 dark:hover:bg-red-900/30 hover:text-red-500 transition flex items-center gap-1.5">
                  <UserX size={14} /> {t('modal.unlink')}
                </button>
              </div>
            )}

            {targetPublicId && (
              <div className="bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border border-amber-200 dark:border-amber-700/50 rounded-2xl p-3 mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-full bg-amber-500 flex items-center justify-center text-white shadow">
                    <Hash size={18} />
                  </div>
                  <div>
                    <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">{t('modal.chatId')}</p>
                    <p className="font-mono text-base font-bold text-amber-900 dark:text-amber-300">{targetPublicId}</p>
                  </div>
                </div>
                <button
                  onClick={() => handleCopyId(targetPublicId)}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-medium transition flex items-center gap-1.5"
                >
                  {copied ? <><Check size={14} /> {t('common.copied')}</> : <><Copy size={14} /> {t('common.copy')}</>}
                </button>
              </div>
            )}

            <div className="grid grid-cols-2 md:grid-cols-3 gap-3 my-4">
              <div className="bg-white dark:bg-black/20 p-3 rounded-2xl border border-bark/5 dark:border-white/5 flex items-center gap-3 shadow-sm">
                <div className="w-10 h-10 rounded-full bg-sage/10 flex items-center justify-center text-sage"><Calendar size={18} /></div>
                <div><p className="text-xs text-bark/50 dark:text-white/50">{t('tree.birthDate')}</p><p className="text-sm font-medium text-bark dark:text-white">{formatDate(person.birth_date)}</p></div>
              </div>
              {person.death_date && (
                <div className="bg-white dark:bg-black/20 p-3 rounded-2xl border border-bark/5 dark:border-white/5 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 rounded-full bg-bark/10 flex items-center justify-center text-bark/50 dark:text-white/50"><Calendar size={18} /></div>
                  <div><p className="text-xs text-bark/50 dark:text-white/50">{t('tree.deathDate')}</p><p className="text-sm font-medium text-bark dark:text-white">{formatDate(person.death_date)}</p></div>
                </div>
              )}
              {person.birth_place && (
                <div className="bg-white dark:bg-black/20 p-3 rounded-2xl border border-bark/5 dark:border-white/5 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-blue-600 dark:text-blue-400"><Home size={18} /></div>
                  <div><p className="text-xs text-bark/50 dark:text-white/50">{t('tree.birthPlace')}</p><p className="text-sm font-medium text-bark dark:text-white">{person.birth_place}</p></div>
                </div>
              )}
              {person.city && (
                <div className="bg-white dark:bg-black/20 p-3 rounded-2xl border border-bark/5 dark:border-white/5 flex items-center gap-3 shadow-sm">
                  <div className="w-10 h-10 rounded-full bg-terra/10 flex items-center justify-center text-terra"><MapPin size={18} /></div>
                  <div><p className="text-xs text-bark/50 dark:text-white/50">{t('tree.city')}</p><p className="text-sm font-medium text-bark dark:text-white">{person.city}</p></div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between mb-3 mt-6">
              <h3 className="font-serif text-xl text-bark dark:text-white flex items-center gap-2"><Sparkles size={18} className="text-terra" /> {t('tree.biography')}</h3>
              <div className="flex gap-2">
                {canEdit && <button onClick={() => setView('links')} className="text-sm flex items-center gap-1.5 bg-sage/10 text-sageDark hover:bg-sage/20 min-h-[36px] px-3 rounded-xl transition"><LinkIcon size={14} /> {t('modal.links')}</button>}
                {canEdit && <button onClick={() => setView('settings')} className="text-sm flex items-center gap-1.5 bg-bark/5 dark:bg-white/5 text-bark dark:text-white/80 hover:bg-bark/10 min-h-[36px] px-3 rounded-xl transition"><Edit3 size={14} /> {t('modal.edit')}</button>}
              </div>
            </div>

            <div className="bg-white dark:bg-black/20 p-5 rounded-2xl border border-bark/5 dark:border-white/5 shadow-sm min-h-[100px]">
              <p className="text-bark/80 dark:text-white/70 leading-relaxed whitespace-pre-wrap">{person.biography || t('modal.noBio')}</p>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-xl text-bark dark:text-white flex items-center gap-2">
                  <ImageIcon size={18} className="text-sage" /> {t('modal.photos')}
                  <span className="text-sm text-bark/40 dark:text-white/40 font-sans font-normal ml-2">({(person.photos || []).length})</span>
                </h3>
                {canEdit && (
                  <label className="cursor-pointer bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage px-3 py-1.5 rounded-xl text-sm font-medium flex items-center gap-1.5 transition">
                    {uploadingPhoto ? t('modal.uploading') : <><Plus size={14} /> {t('modal.addPhoto')}</>}
                    <input type="file" accept="image/*" className="hidden" onChange={handleQuickPhotoUpload} disabled={uploadingPhoto} />
                  </label>
                )}
              </div>

              {(person.photos && person.photos.length > 0) ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {person.photos.map((url, i) => (
                    <img key={i} src={url} className="w-full h-40 object-cover rounded-xl shadow-sm border border-bark/5 dark:border-white/10 hover:scale-[1.02] transition cursor-pointer" />
                  ))}
                </div>
              ) : (
                <div className="bg-white dark:bg-black/20 p-6 rounded-2xl border border-dashed border-bark/10 dark:border-white/10 text-center">
                  <ImageIcon size={32} className="text-bark/20 dark:text-white/20 mx-auto mb-2" />
                  <p className="text-sm text-bark/40 dark:text-white/40">{t('modal.noPhotos')}</p>
                </div>
              )}
            </div>

            {canEdit && (
              <div className="mt-8 pt-6 border-t border-bark/10 dark:border-white/10">
                <button
                  onClick={handleDelete}
                  className="w-full py-3 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40 transition font-medium flex items-center justify-center gap-2"
                >
                  <Trash2 size={18} /> {t('modal.deleteCard')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}