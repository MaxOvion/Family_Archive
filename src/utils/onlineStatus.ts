type TFn = (key: string, params?: Record<string, string | number>) => string;

/**
 * «Был(а) в сети N мин назад». Строки берутся из словаря, чтобы статус не
 * оставался русским в английской версии интерфейса.
 */
export function formatLastSeen(lastSeen?: string, t?: TFn): string {
  const offline = t ? t('common.offline') : 'Не в сети';
  if (!lastSeen) return offline;

  const date = new Date(lastSeen);
  if (Number.isNaN(date.getTime())) return offline;

  const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (minutes < 1) return t ? t('common.justNow') : 'Только что';
  if (minutes < 60) return t ? t('common.minAgo', { n: minutes }) : `${minutes} мин назад`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t ? t('common.hoursAgo', { n: hours }) : `${hours} ч назад`;

  const days = Math.floor(hours / 24);
  if (days < 7) return t ? t('common.daysAgo', { n: days }) : `${days} дн назад`;

  return date.toLocaleDateString();
}
