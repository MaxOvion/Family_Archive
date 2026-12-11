import { useMemo } from 'react';
import { Sparkles, Calendar } from 'lucide-react';
import { useApp } from '../store';
import { useI18n } from '../i18n';

export default function Memories() {
  const { photos } = useApp();
  const { t } = useI18n();

  // Ищем фотографии, которые были загружены в этот же день в прошлые годы
  const memories = useMemo(() => {
    const today = new Date();
    const todayMonth = today.getMonth();
    const todayDay = today.getDate();
    const todayYear = today.getFullYear();

    return photos.filter(photo => {
      const photoDate = new Date(photo.created_at);
      const photoMonth = photoDate.getMonth();
      const photoDay = photoDate.getDate();
      const photoYear = photoDate.getFullYear();

      // Если год тот же, что и сейчас, не показываем
      if (photoYear === todayYear) return false;

      // Если месяц и день совпадают
      return photoMonth === todayMonth && photoDay === todayDay;
    }).map(photo => ({
      ...photo,
      yearsAgo: todayYear - new Date(photo.created_at).getFullYear()
    })).sort((a, b) => b.yearsAgo - a.yearsAgo); // Сначала самые старые
  }, [photos]);

  // Если нет воспоминаний — не показываем блок вообще
  if (memories.length === 0) return null;

  return (
    <div className="mb-8 animate-rise">
      <div className="flex items-center gap-2 mb-4">
        <div className="w-8 h-8 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center text-amber-600 dark:text-amber-400 animate-breathe">
          <Sparkles size={18} />
        </div>
        <div>
          <h3 className="font-serif text-2xl text-bark dark:text-white">{t('memories.title')}</h3>
          <p className="text-xs text-bark/60 dark:text-white/60">{t('memories.subtitle')}</p>
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-4 snap-x">
        {memories.map((mem) => (
          <div 
            key={mem.id} 
            className="relative shrink-0 w-64 md:w-72 aspect-square rounded-2xl overflow-hidden shadow-lg group cursor-pointer snap-start tap-scale"
          >
            <img 
              src={mem.image_url} 
              alt={mem.title} 
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" 
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
            
            {/* Бейдж "N лет назад" */}
            <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm px-3 py-1 rounded-full text-xs font-bold text-bark flex items-center gap-1.5 shadow-sm">
              <Calendar size={12} className="text-terra" />
              {mem.yearsAgo === 1 ? t('memories.oneYearAgo') : t('memories.yearsAgo', { n: mem.yearsAgo })}
            </div>

            <div className="absolute bottom-0 left-0 right-0 p-4 text-white">
              <h4 className="font-serif text-lg font-bold leading-tight drop-shadow-md line-clamp-2">{mem.title}</h4>
              {mem.description && (
                <p className="text-xs text-white/80 mt-1 line-clamp-1 drop-shadow-sm">{mem.description}</p>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}