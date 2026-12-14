import { useEffect, useMemo, useState } from 'react';
import {
  Baby, Calendar, Camera, Edit3, Heart, Image as ImageIcon, Plus, Sparkles,
  Trash2, Users, X,
} from 'lucide-react';
import type { Person, PersonMedia } from '../types';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import { birthYear, initialsAvatar, mediaTypeForFile } from '../utils';

interface Props {
  person: Person;
  onClose: () => void;
  onDeleted?: () => void;
}

type View = 'main' | 'settings' | 'links';
type LinkType = 'parent' | 'spouse' | 'child';

export default function PersonModal({ person, onClose, onDeleted }: Props) {
  const {
    currentUser, activeFamilyId, persons, updatePerson, deletePerson, uploadAvatar, uploadPhoto,
  } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();

  const [view, setView] = useState<View>('main');
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [editName, setEditName] = useState(person.full_name);
  const [editBirthYear, setEditBirthYear] = useState(birthYear(person.birth_date));
  const [editBio, setEditBio] = useState(person.biography ?? '');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [linkType, setLinkType] = useState<LinkType | null>(null);

  const canEdit = currentUser != null;
  const canDelete = activeFamilyId === person.user_id;
  const parents = persons.filter((candidate) => person.parent_ids.includes(candidate.id));
  const children = persons.filter((candidate) => candidate.parent_ids.includes(person.id));
  const spouse = persons.find((candidate) => candidate.id === person.spouse_id);

  const media = useMemo(() => [
    ...(person.photos ?? []).map((url) => ({ url, type: 'image' as const, legacy: true })),
    ...(person.media ?? []).map((item) => ({ ...item, legacy: false })),
  ], [person.photos, person.media]);

  useEffect(() => {
    setEditName(person.full_name);
    setEditBirthYear(birthYear(person.birth_date));
    setEditBio(person.biography ?? '');
    setAvatarFile(null);
    setAvatarPreview('');
  }, [person.id, person.full_name, person.birth_date, person.biography]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (view !== 'main') setView('main');
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [view, onClose]);

  const handleSaveSettings = async () => {
    if (!editName.trim()) {
      toast(t('tree.errName'), 'warning');
      return;
    }
    if (editBirthYear && (!/^\d{1,4}$/.test(editBirthYear) || Number(editBirthYear) < 1)) {
      toast(t('tree.errBirth'), 'warning');
      return;
    }

    setSaving(true);
    try {
      const avatarUrl = avatarFile ? await uploadAvatar(avatarFile) : person.avatar_url;
      await updatePerson(person.id, {
        full_name: editName.trim(),
        birth_date: editBirthYear ? editBirthYear.padStart(4, '0') : '',
        biography: editBio.trim(),
        avatar_url: avatarUrl,
      });
      setView('main');
      toast(t('modal.saveOk'), 'success');
    } catch (error) {
      toast(`${t('modal.saveError')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleMediaUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (!files.length) return;

    setUploadingMedia(true);
    try {
      const uploaded = await Promise.all(files.map(async (file): Promise<PersonMedia> => ({
        url: await uploadPhoto(file, 'gallery'),
        type: mediaTypeForFile(file),
      })));
      await updatePerson(person.id, { media: [...(person.media ?? []), ...uploaded] });
    } catch (error) {
      toast(`${t('modal.uploadError')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    } finally {
      setUploadingMedia(false);
      event.target.value = '';
    }
  };

  const removeMedia = async (item: (typeof media)[number]) => {
    try {
      if (item.legacy) {
        await updatePerson(person.id, { photos: person.photos.filter((url) => url !== item.url) });
      } else {
        await updatePerson(person.id, {
          media: (person.media ?? []).filter((entry) => entry.url !== item.url),
        });
      }
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const handleDelete = async () => {
    if (!canDelete || !confirm(t('modal.deleteConfirm', { name: person.full_name }))) return;
    try {
      await deletePerson(person.id);
      onDeleted?.();
      onClose();
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const handleAddLink = async (targetId: number) => {
    if (!linkType) return;
    try {
      if (linkType === 'parent' && !person.parent_ids.includes(targetId)) {
        await updatePerson(person.id, { parent_ids: [...person.parent_ids, targetId] });
      } else if (linkType === 'spouse') {
        const previousSpouseId = person.spouse_id;
        await updatePerson(person.id, { spouse_id: targetId });
        await updatePerson(targetId, { spouse_id: person.id });
        if (previousSpouseId && previousSpouseId !== targetId) {
          await updatePerson(previousSpouseId, { spouse_id: undefined });
        }
      } else if (linkType === 'child') {
        const child = persons.find((candidate) => candidate.id === targetId);
        if (child && !child.parent_ids.includes(person.id)) {
          await updatePerson(targetId, { parent_ids: [...child.parent_ids, person.id] });
        }
      }
      setLinkType(null);
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const handleRemoveLink = async (targetId: number, type: LinkType) => {
    try {
      if (type === 'parent') {
        await updatePerson(person.id, { parent_ids: person.parent_ids.filter((id) => id !== targetId) });
      } else if (type === 'spouse') {
        await updatePerson(person.id, { spouse_id: undefined });
        await updatePerson(targetId, { spouse_id: undefined });
      } else {
        const child = persons.find((candidate) => candidate.id === targetId);
        if (child) {
          await updatePerson(targetId, { parent_ids: child.parent_ids.filter((id) => id !== person.id) });
        }
      }
    } catch (error) {
      toast(`${t('common.error')}: ${error instanceof Error ? error.message : String(error)}`, 'error');
    }
  };

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      setAvatarFile(file);
      setAvatarPreview(URL.createObjectURL(file));
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-bark/70 backdrop-blur-md flex items-end md:items-center justify-center p-0 md:p-4 animate-fade-in" onClick={onClose}>
      <div className="bg-cream dark:bg-[#232020] w-full md:max-w-3xl sheet overflow-y-auto rounded-t-3xl md:rounded-[2.5rem] shadow-2xl relative animate-slide-up" onClick={(event) => event.stopPropagation()}>
        <button onClick={onClose} className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/90 dark:bg-black/50 hover:bg-white flex items-center justify-center text-bark dark:text-white shadow-lg z-20 transition hover:rotate-90" aria-label={t('common.close')}>
          <X size={20} />
        </button>

        <div className="relative">
          <div className="h-40 md:h-52 bg-gradient-to-br from-sage/60 via-terra/40 to-bark/80" />
          <div className="px-5 md:px-10 pb-6 -mt-16 md:-mt-20 flex flex-col md:flex-row items-center md:items-end gap-4 md:gap-8 relative z-10">
            <img src={avatarPreview || person.avatar_url || initialsAvatar(person.full_name)} alt="" className="w-32 h-32 md:w-40 md:h-40 rounded-full ring-[6px] ring-cream dark:ring-[#232020] shadow-2xl object-cover bg-white" />
            <div className="text-center md:text-left pb-2 flex-1">
              <h2 className="font-serif text-3xl md:text-4xl text-bark dark:text-white leading-tight font-bold">{person.full_name}</h2>
              <div className="mt-2 inline-flex items-center gap-2 text-sm text-bark/60 dark:text-white/60">
                <Calendar size={16} />
                <span>{birthYear(person.birth_date) || '—'}</span>
              </div>
            </div>
          </div>
        </div>

        {view === 'settings' ? (
          <div className="px-5 md:px-10 pb-10 pt-2 space-y-5">
            <div className="flex items-center justify-between border-b border-bark/10 dark:border-white/10 pb-3">
              <h3 className="font-serif text-xl text-bark dark:text-white">{t('modal.editTitle')}</h3>
              <button onClick={() => setView('main')} className="text-sm text-bark/60 dark:text-white/50">{t('common.cancel')}</button>
            </div>
            <div className="flex items-center gap-5 bg-white dark:bg-black/20 p-4 rounded-2xl border border-bark/5 dark:border-white/5">
              <label className="cursor-pointer w-20 h-20 rounded-full overflow-hidden bg-sage/10 border-2 border-dashed border-sage/30 flex items-center justify-center relative shrink-0">
                {avatarPreview ? <img src={avatarPreview} alt="" className="w-full h-full object-cover" /> : <Camera className="text-sage" size={24} />}
                <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} />
              </label>
              <p className="text-sm text-bark/60 dark:text-white/60">{t('tree.avatar')}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="md:col-span-2 text-sm font-medium text-bark/80 dark:text-white/80">
                {t('tree.fullName')}
                <input type="text" value={editName} onChange={(event) => setEditName(event.target.value)} className="input mt-1" />
              </label>
              <label className="text-sm font-medium text-bark/80 dark:text-white/80">
                {t('tree.birthYear')}
                <input type="number" min="1" max="9999" step="1" value={editBirthYear} onChange={(event) => setEditBirthYear(event.target.value)} className="input mt-1" />
              </label>
              <label className="md:col-span-2 text-sm font-medium text-bark/80 dark:text-white/80">
                {t('tree.biography')}
                <textarea value={editBio} onChange={(event) => setEditBio(event.target.value)} className="input mt-1 h-28 resize-none" />
              </label>
            </div>
            <button onClick={handleSaveSettings} disabled={saving} className="btn-primary w-full">
              {saving ? t('tree.saving') : t('modal.saveChanges')}
            </button>
          </div>
        ) : view === 'links' ? (
          <div className="px-5 md:px-10 pb-10 pt-2">
            <div className="flex items-center justify-between border-b border-bark/10 dark:border-white/10 pb-3 mb-5">
              <h3 className="font-serif text-xl text-bark dark:text-white">{t('modal.linksTitle')}</h3>
              <button onClick={() => { setView('main'); setLinkType(null); }} className="text-sm text-bark/60 dark:text-white/50">{t('modal.done')}</button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <RelationGroup title={t('modal.parents')} icon={Users} onAdd={() => setLinkType('parent')}>
                {parents.length ? parents.map((relative) => (
                  <RelationRow key={relative.id} name={relative.full_name} onRemove={() => handleRemoveLink(relative.id, 'parent')} removeLabel={t('modal.remove')} />
                )) : <p className="text-xs text-bark/40">{t('modal.notSet')}</p>}
              </RelationGroup>
              <RelationGroup title={t('tree.spouseField')} icon={Heart} onAdd={() => setLinkType('spouse')}>
                {spouse ? <RelationRow name={spouse.full_name} onRemove={() => handleRemoveLink(spouse.id, 'spouse')} removeLabel={t('modal.remove')} /> : <p className="text-xs text-bark/40">{t('modal.notSet')}</p>}
              </RelationGroup>
              <RelationGroup title={t('modal.children')} icon={Baby} onAdd={() => setLinkType('child')}>
                {children.length ? children.map((relative) => (
                  <RelationRow key={relative.id} name={relative.full_name} onRemove={() => handleRemoveLink(relative.id, 'child')} removeLabel={t('modal.remove')} />
                )) : <p className="text-xs text-bark/40">{t('modal.notSet')}</p>}
              </RelationGroup>
            </div>
            {linkType && (
              <div className="mt-5 p-4 bg-sage/5 dark:bg-white/5 rounded-2xl border border-sage/20 dark:border-white/10">
                <p className="text-sm font-medium mb-3 text-bark dark:text-white">
                  {linkType === 'parent' && t('modal.whoParent')}
                  {linkType === 'child' && t('modal.whoChild')}
                  {linkType === 'spouse' && t('modal.whoSpouse')}
                </p>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {persons.filter((candidate) => candidate.id !== person.id).map((candidate) => (
                    <button key={candidate.id} onClick={() => handleAddLink(candidate.id)} className="w-full text-left flex items-center gap-3 p-2 hover:bg-white dark:hover:bg-black/40 rounded-xl">
                      <img src={candidate.avatar_url || initialsAvatar(candidate.full_name)} alt="" className="w-8 h-8 rounded-full object-cover" />
                      <span className="text-sm text-bark dark:text-white/90">{candidate.full_name}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="px-5 md:px-10 pb-10">
            <div className="flex items-center justify-between mb-3 mt-2">
              <h3 className="font-serif text-xl text-bark dark:text-white flex items-center gap-2">
                <Sparkles size={18} className="text-terra" /> {t('tree.biography')}
              </h3>
              {canEdit && (
                <div className="flex gap-2">
                  <button onClick={() => setView('links')} className="text-sm flex items-center gap-1.5 bg-sage/10 text-sageDark hover:bg-sage/20 min-h-[36px] px-3 rounded-xl">
                    <Edit3 size={14} /> {t('modal.links')}
                  </button>
                  <button onClick={() => setView('settings')} className="text-sm flex items-center gap-1.5 bg-bark/5 dark:bg-white/5 text-bark dark:text-white/80 min-h-[36px] px-3 rounded-xl">
                    <Edit3 size={14} /> {t('modal.edit')}
                  </button>
                </div>
              )}
            </div>
            <div className="bg-white dark:bg-black/20 p-5 rounded-2xl border border-bark/5 dark:border-white/5 shadow-sm min-h-[100px]">
              <p className="text-bark/80 dark:text-white/70 leading-relaxed whitespace-pre-wrap">{person.biography || t('modal.noBio')}</p>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif text-xl text-bark dark:text-white flex items-center gap-2">
                  <ImageIcon size={18} className="text-sage" /> {t('modal.photos')}
                  <span className="text-sm text-bark/40 font-sans font-normal">({media.length})</span>
                </h3>
                {canEdit && (
                  <label className="cursor-pointer bg-sage/10 hover:bg-sage/20 text-sageDark dark:text-sage px-3 py-1.5 rounded-xl text-sm font-medium flex items-center gap-1.5">
                    {uploadingMedia ? t('modal.uploading') : <><Plus size={14} /> {t('modal.addPhoto')}</>}
                    <input type="file" accept="image/*,video/*" multiple className="hidden" onChange={handleMediaUpload} disabled={uploadingMedia} />
                  </label>
                )}
              </div>
              {media.length ? (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {media.map((item, index) => (
                    <div key={`${item.url}-${index}`} className="relative group overflow-hidden rounded-xl border border-bark/5 dark:border-white/10">
                      {item.type === 'video'
                        ? <video src={item.url} controls className="w-full h-40 object-cover bg-black" />
                        : <img src={item.url} alt="" className="w-full h-40 object-cover" />}
                      {canEdit && (
                        <button onClick={() => removeMedia(item)} aria-label={t('modal.remove')} className="absolute top-2 right-2 bg-bark/70 text-white p-2 rounded-full opacity-100 md:opacity-0 md:group-hover:opacity-100 transition">
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-white dark:bg-black/20 p-6 rounded-2xl border border-dashed border-bark/10 dark:border-white/10 text-center">
                  <ImageIcon size={32} className="text-bark/20 mx-auto mb-2" />
                  <p className="text-sm text-bark/40">{t('modal.noPhotos')}</p>
                </div>
              )}
            </div>

            {canDelete && (
              <div className="mt-8 pt-6 border-t border-bark/10 dark:border-white/10">
                <button onClick={handleDelete} className="w-full py-3 rounded-xl bg-red-50 dark:bg-red-900/20 text-red-500 dark:text-red-400 hover:bg-red-100 transition font-medium flex items-center justify-center gap-2">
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

function RelationGroup({ title, icon: Icon, onAdd, children }: {
  title: string;
  icon: typeof Users;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <div className="bg-white dark:bg-black/20 p-4 rounded-2xl shadow-sm border border-bark/5 dark:border-white/5">
      <div className="flex justify-between items-center mb-3">
        <h4 className="font-medium text-bark dark:text-white flex items-center gap-2"><Icon size={16} className="text-sage" /> {title}</h4>
        <button onClick={onAdd} className="text-xs bg-sage/20 text-sageDark px-2 py-1 rounded-lg hover:bg-sage/30 flex items-center gap-1">
          <Plus size={12} /> {t('common.add')}
        </button>
      </div>
      {children}
    </div>
  );
}

function RelationRow({ name, onRemove, removeLabel }: { name: string; onRemove: () => void; removeLabel: string }) {
  return (
    <div className="flex justify-between items-center py-1 border-b border-bark/5 dark:border-white/5 last:border-0">
      <span className="text-sm text-bark dark:text-white/80 truncate">{name}</span>
      <button onClick={onRemove} className="text-xs text-terra hover:underline ml-2 shrink-0">{removeLabel}</button>
    </div>
  );
}
