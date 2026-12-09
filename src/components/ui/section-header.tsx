import { Pressable, View } from 'react-native';

import { spacing } from '@/theme';

import { AppText } from './text';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  badge?: string;
}

export function SectionHeader({ title, actionLabel, onAction, badge }: SectionHeaderProps) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: spacing.xl,
        marginBottom: spacing.md,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <AppText variant="heading">{title}</AppText>
        {badge ? (
          <View
            style={{
              marginLeft: spacing.sm,
              paddingHorizontal: spacing.sm,
              paddingVertical: 2,
              borderRadius: 999,
              backgroundColor: 'rgba(116,43,235,0.18)',
            }}>
            <AppText variant="tiny" tone="accent">
              {badge}
            </AppText>
          </View>
        ) : null}
      </View>
      {actionLabel ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <AppText variant="bodyBold" tone="primary">
            {actionLabel}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}
