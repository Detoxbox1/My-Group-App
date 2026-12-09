import { View } from 'react-native';

import { AppText } from './text';

export function Badge({ count, tone = 'primary' }: { count: number; tone?: 'primary' | 'danger' }) {
  if (count <= 0) return null;
  return (
    <View
      style={{
        minWidth: 20,
        height: 20,
        borderRadius: 10,
        paddingHorizontal: 5,
        backgroundColor: tone === 'danger' ? '#FF4757' : '#086BFA',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
      <AppText variant="tiny" tone="white" style={{ fontWeight: '700' }}>
        {count > 99 ? '99+' : String(count)}
      </AppText>
    </View>
  );
}
