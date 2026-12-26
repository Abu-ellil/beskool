import { Scale } from 'lucide-react';

interface ScaleLogoProps {
  logoDataUrl: string | null;
  size?: 'sm' | 'md' | 'lg';
}

const ICON_PX: Record<'sm' | 'md' | 'lg', number> = { sm: 16, md: 24, lg: 32 };

export function ScaleLogo({ logoDataUrl, size = 'md' }: ScaleLogoProps) {
  const iconPx = ICON_PX[size];
  const boxPx = iconPx + 12;

  if (logoDataUrl && logoDataUrl.startsWith('data:image/')) {
    return (
      <div
        className="flex items-center justify-center rounded-lg border border-[var(--surface-border)] bg-white"
        style={{ width: boxPx, height: boxPx }}
      >
        <img
          src={logoDataUrl}
          alt="شعار المصنع"
          className="object-contain"
          style={{ width: iconPx, height: iconPx }}
        />
      </div>
    );
  }

  return (
    <div
      className="flex items-center justify-center rounded-lg"
      style={{ width: boxPx, height: boxPx, backgroundColor: 'var(--primary)' }}
    >
      <Scale size={iconPx} className="text-white" strokeWidth={2} />
    </div>
  );
}