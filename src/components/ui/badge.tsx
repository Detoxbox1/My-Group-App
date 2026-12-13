import { GlassSurface } from '@/components/ui/glass-surface';

import { AppText } from './text';

export function Badge({ count, tone = 'primary' }: { count: number; tone?: 'primary' | 'danger' }) {
  if (count <= 0) return null;
  return (
    <GlassSurface
      material={tone === 'danger' ? 'danger' : 'tinted'}
      style={{
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        paddingHorizontal: 5,
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText variant="tiny" tone="white" style={{ fontWeight: '700' }}>
        {count > 99 ? '99+' : String(count)}
      </AppText>
    </GlassSurface>
  );
}
