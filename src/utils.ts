export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function birthYear(iso: string | null | undefined): string {
  if (!iso) return '';
  const y = new Date(iso).getFullYear();
  return Number.isNaN(y) ? '' : String(y);
}

export function initialsAvatar(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const initials = (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '');
  const text = (initials || '?').toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#8ba888"/><stop offset="100%" stop-color="#c1785a"/>
    </linearGradient></defs>
    <rect width="200" height="200" fill="url(#g)"/>
    <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle"
      font-family="Georgia, serif" font-size="88" fill="#fff">${text}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}