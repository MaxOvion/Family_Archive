import type { PersonMedia } from './types';

export function ageFromBirthdate(birthDate: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthDate);
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const birth = new Date(year, month - 1, day);
  if (
    birth.getFullYear() !== year
    || birth.getMonth() !== month - 1
    || birth.getDate() !== day
    || birth.getTime() > Date.now()
  ) return null;

  const today = new Date();
  let age = today.getFullYear() - year;
  if (today.getMonth() < month - 1 || (today.getMonth() === month - 1 && today.getDate() < day)) age--;
  return age;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function birthYear(iso: string | null | undefined): string {
  if (!iso) return '';
  const year = /^(\d{4})(?:-|$)/.exec(iso.trim());
  if (year) return year[1];
  const y = new Date(iso).getFullYear();
  return Number.isNaN(y) ? '' : String(y);
}

export function mediaTypeForFile(file: File): PersonMedia['type'] {
  const extension = file.name.split('.').pop()?.toLowerCase();
  return file.type.startsWith('video/') || ['mp4', 'webm', 'mov', 'm4v', 'ogv'].includes(extension ?? '')
    ? 'video'
    : 'image';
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

const defaultAvatarSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <rect width="200" height="200" rx="100" fill="#e8efe8"/>
  <circle cx="100" cy="74" r="34" fill="#819889"/>
  <path d="M34 184c5-37 30-58 66-58s61 21 66 58v16H34z" fill="#819889"/>
</svg>`;

export const DEFAULT_AVATAR = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(defaultAvatarSvg)}`;