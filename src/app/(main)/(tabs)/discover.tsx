/**
 * Discover tab — group discovery lands in batch B4 (mockup F).
 * This stub keeps the 5-tab bar from the approved mockups.
 */
import { Ionicons } from '@expo/vector-icons';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
export default function Discover() {
  const { colors } = useTheme();
  return (
    <Screen scroll edges={['top']}>
      <AppText variant="title" style={{ marginBottom: spacing.lg }}>
        Discover
      </AppText>
      <Card style={{ alignItems: 'center', paddingVertical: spacing.xxxl }}>
        <Ionicons name="compass-outline" size={44} color={colors.textSecondary} />
        <AppText variant="subtitle" style={{ marginTop: spacing.md }}>
          Group discovery is coming soon
        </AppText>
        <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm }}>
          Search public groups, browse categories and join communities in the
          next batch.
        </AppText>
      </Card>
    </Screen>
  );
}
