import { useState, useEffect } from 'react';
import { Image as ImageIcon, Plus, Search, X, Calendar } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import EmptyState from './EmptyState';
import Lightbox from './Lightbox';
import type { Photo } from '../types';

export default function Timeline() {
  const { photos, addPhoto, uploadPhoto } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();
  const [localPhotos, setLocalPhotos] = useState<Photo[]>(photos);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  
  // Лайтбокс
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Форма добавления
  const [isAdding, setIsAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [year, setYear] = useState(new Date().getFullYear().toString());
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setLocalPhotos(photos);
  }, [photos]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSave = async () => {
    if (!title.trim() || !photoFile) {
      toast(t('timeline.needFields'), 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const imageUrl = await uploadPhoto(photoFile, 'album');
      await addPhoto({
        title: title.trim(),
        description: description.trim(),
        year: parseInt(year),
        image_url: imageUrl,
      });
      setIsAdding(false);
      setTitle('');
      setDescription('');
      setPhotoFile(null);
      setPhotoPreview('');
    } catch (err: any) {
      toast(t('timeline.error') + ': ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  // Фильтрация
  const filteredPhotos = localPhotos.filter(p => {
    const matchesSearch = p.title.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          p.description?.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesYear = selectedYear === 'all' || p.year.toString() === selectedYear;
    return matchesSearch && matchesYear;
  });

  const years = Array.from(new Set(localPhotos.map(p => p.year))).sort((a, b) => b - a);

  return (
    <div className="max-w-6xl mx-auto py-8 md:py-12 px-4 md:px-6">
      
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="font-serif text-3xl md:text-4xl text-bark dark:text-white">{t('timeline.title')}</h2>
          <p className="text-bark/60 dark:text-white/60 text-sm mt-1">{t('timeline.subtitle')}</p>
        </div>
        <button 
          onClick={() => setIsAdding(true)} 
          className="btn-primary flex items-center justify-center gap-2 w-full md:w-auto shadow-lg"
        >
          <Plus size={20} /> {t('timeline.addPhoto')}
        </button>
      </div>

      <div className="bg-white dark:bg-[#232020] p-4 rounded-2xl shadow-sm border border-bark/5 dark:border-white/5 mb-8 flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-bark/40" size={20} />
          <input
            type="text"
            className="input pl-10"
            placeholder={t('timeline.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <select 
          className="input md:w-48 cursor-pointer"
          value={selectedYear}
          onChange={(e) => setSelectedYear(e.target.value)}
        >
          <option value="all">{t('timeline.allYears')}</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>{t('album.yearN', { year: y })}</option>
          ))}
        </select>
      </div>

      {filteredPhotos.length === 0 ? (
        <EmptyState 
          icon={ImageIcon} 
          title={t('timeline.noResults')} 
          description={localPhotos.length === 0 ? t('timeline.empty') : t('timeline.changeQuery')} 
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {filteredPhotos.map((p, index) => (
            <div 
              key={p.id} 
              className="group relative bg-white dark:bg-[#232020] p-2 rounded-xl shadow-sm hover:shadow-warm transition duration-300 cursor-pointer tap-scale"
              onClick={() => setLightboxIndex(index)}
            >
              <div className="aspect-square overflow-hidden rounded-lg bg-bark/5">
                <img src={p.image_url} alt={p.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
              </div>
              <div className="pt-3 pb-1 px-1">
                <h3 className="font-serif text-bark dark:text-white font-medium truncate">{p.title}</h3>
                <p className="text-xs text-bark/50 dark:text-white/50 line-clamp-1">{p.description || t('timeline.noDesc')}</p>
                <div className="flex items-center gap-1 mt-2 text-xs font-medium text-terra bg-terra/10 w-fit px-2 py-0.5 rounded-full">
                  <Calendar size={10} /> {t('timeline.yearN', { year: p.year })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Лайтбокс */}
      {lightboxIndex !== null && (
        <Lightbox
          photos={filteredPhotos}
          currentIndex={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
          onDeleted={() =>
            setLightboxIndex((i) => {
              if (i === null) return null;
              const remaining = filteredPhotos.length - 1;
              if (remaining <= 0) return null;
              return Math.min(i, remaining - 1);
            })
          }
        />
      )}

      {/* Модалка добавления */}
      {isAdding && (
        <div className="fixed inset-0 z-50 bg-bark/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#232020] rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-slide-up">
            <div className="flex justify-between items-center p-4 border-b border-bark/10 dark:border-white/10">
              <h3 className="font-serif text-xl font-bold text-bark dark:text-white">{t('album.newPhoto')}</h3>
              <button onClick={() => setIsAdding(false)} className="text-bark/50 hover:text-bark dark:text-white/50 dark:hover:text-white"><X size={24} /></button>
            </div>
            <div className="p-5 space-y-4">
              <label className="cursor-pointer flex flex-col items-center justify-center h-40 border-2 border-dashed border-bark/20 hover:border-sage rounded-xl bg-cream/50 dark:bg-white/5 transition overflow-hidden relative">
                {photoPreview ? (
                  <img src={photoPreview} className="w-full h-full object-cover" />
                ) : (
                  <>
                    <ImageIcon size={32} className="text-bark/30 mb-2" />
                    <span className="text-sm text-bark/50">{t('common.pickPhoto')}</span>
                  </>
                )}
                <input type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
              </label>
              <div>
                <label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('album.photoTitle')}</label>
                <input className="input mt-1" placeholder={t('album.photoTitleExample')} value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('album.photoDesc')}</label>
                <textarea className="input mt-1 h-20 resize-none" placeholder={t('album.photoDescPlaceholder')} value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <div>
                <label className="text-sm font-medium text-bark/80 dark:text-white/80">{t('album.photoYear')}</label>
                <input type="number" className="input mt-1" value={year} onChange={(e) => setYear(e.target.value)} />
              </div>
              <button onClick={handleSave} disabled={submitting} className="btn-primary w-full mt-2">
                {submitting ? t('common.loading') : t('album.saveToAlbum')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}