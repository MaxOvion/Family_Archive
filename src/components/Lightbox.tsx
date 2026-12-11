import { useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Download, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';
import { useToast } from '../context/ToastContext';
import type { Photo } from '../types';

interface Props {
  photos: Photo[];
  currentIndex: number;
  onClose: () => void;
  onNavigate: (index: number) => void;
  onDeleted?: () => void;
}

export default function Lightbox({ photos, currentIndex, onClose, onNavigate, onDeleted }: Props) {
  const { currentUser, deletePhoto } = useApp();
  const { t } = useI18n();
  const { toast } = useToast();
  const currentPhoto = photos[currentIndex];

  // Управление клавиатурой
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && currentIndex > 0) onNavigate(currentIndex - 1);
      if (e.key === 'ArrowRight' && currentIndex < photos.length - 1) onNavigate(currentIndex + 1);
    };
    window.addEventListener('keydown', handleKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = prev;
    };
  }, [currentIndex, photos.length, onClose, onNavigate]);

  // Свайпы для телефона
  let touchStartX = 0;
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX = e.touches[0].clientX;
  };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) {
      if (diff > 0 && currentIndex < photos.length - 1) onNavigate(currentIndex + 1);
      if (diff < 0 && currentIndex > 0) onNavigate(currentIndex - 1);
    }
  };

  const handleDownload = () => {
    const link = document.createElement('a');
    link.href = currentPhoto.image_url;
    link.download = `${currentPhoto.title}.jpg`;
    link.target = '_blank';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDelete = async () => {
    if (!confirm(t('lightbox.deleteConfirm'))) return;
    try {
      await deletePhoto(currentPhoto.id);
      if (onDeleted) onDeleted();
      else if (photos.length <= 1) onClose();
    } catch {
      toast(t('lightbox.deleteError'), 'error');
    }
  };

  const canDelete = currentUser?.id === currentPhoto.user_id;

  if (!currentPhoto) return null;

  return (
    <div 
      className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-sm flex flex-col animate-fade-in"
      onClick={onClose}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Шапка */}
      <div className="flex items-center justify-between p-4 text-white" onClick={e => e.stopPropagation()}>
        <div>
          <h3 className="font-serif text-lg font-bold">{currentPhoto.title}</h3>
          <p className="text-xs text-white/60">
            {t('lightbox.counter', { current: currentIndex + 1, total: photos.length })} · {currentPhoto.year}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button 
            onClick={handleDownload} 
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
            title={t('lightbox.download')}
          >
            <Download size={20} />
          </button>
          {canDelete && (
            <button 
              onClick={handleDelete} 
              className="w-10 h-10 rounded-full bg-red-500/20 hover:bg-red-500/40 flex items-center justify-center transition text-red-300"
              title={t('lightbox.delete')}
            >
              <Trash2 size={20} />
            </button>
          )}
          <button 
            onClick={onClose} 
            aria-label={t('common.close')}
            className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition"
          >
            <X size={22} />
          </button>
        </div>
      </div>

      {/* Изображение */}
      <div className="flex-1 flex items-center justify-center relative overflow-hidden px-4">
        <img 
          src={currentPhoto.image_url} 
          alt={currentPhoto.title} 
          className="max-h-full max-w-full object-contain rounded-lg shadow-2xl animate-scale-in"
          onClick={e => e.stopPropagation()}
        />

        {/* Кнопки навигации */}
        {currentIndex > 0 && (
          <button
            onClick={(e) => { e.stopPropagation(); onNavigate(currentIndex - 1); }}
            aria-label={t('lightbox.prev')}
            className="absolute left-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/30 text-white flex items-center justify-center transition backdrop-blur-sm"
          >
            <ChevronLeft size={28} />
          </button>
        )}
        {currentIndex < photos.length - 1 && (
          <button
            onClick={(e) => { e.stopPropagation(); onNavigate(currentIndex + 1); }}
            aria-label={t('lightbox.next')}
            className="absolute right-4 top-1/2 -translate-y-1/2 w-12 h-12 rounded-full bg-white/10 hover:bg-white/30 text-white flex items-center justify-center transition backdrop-blur-sm"
          >
            <ChevronRight size={28} />
          </button>
        )}
      </div>

      {/* Описание */}
      <div className="p-6 text-center text-white/80 max-w-2xl mx-auto" onClick={e => e.stopPropagation()}>
        {currentPhoto.description ? (
          <p className="text-sm leading-relaxed">{currentPhoto.description}</p>
        ) : (
          <p className="text-xs text-white/40 italic">{t('album.noDesc')}</p>
        )}
      </div>
    </div>
  );
}