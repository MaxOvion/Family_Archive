import type { LucideIcon } from 'lucide-react';

interface Props {
  icon: LucideIcon;
  title: string;
  description?: string;
}

export default function EmptyState({ icon: Icon, title, description }: Props) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center animate-fade-in">
      <div className="w-20 h-20 rounded-full bg-sage/10 flex items-center justify-center mb-5">
        <Icon size={36} className="text-sage" />
      </div>
      <h3 className="font-serif text-2xl text-bark mb-2">{title}</h3>
      {description && <p className="text-bark/60 max-w-sm">{description}</p>}
    </div>
  );
}