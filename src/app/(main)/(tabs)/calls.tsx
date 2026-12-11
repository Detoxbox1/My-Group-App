/**
 * Calls tab — 1:1 voice & video calls land in batch B5 (mockup D).
 * This stub keeps the 5-tab bar from the approved mockups.
 */
import { Ionicons } from '@expo/vector-icons';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';
import { Card } from '@/components/ui/card';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
export default function Calls() {
  const { colors } = useTheme();
  return (
    <Screen scroll edges={['top']}>
      <AppText variant="title" style={{ marginBottom: spacing.lg }}>
        Calls
      </AppText>
      <Card style={{ alignItems: 'center', paddingVertical: spacing.xxxl }}>
        <Ionicons name="call-outline" size={44} color={colors.textSecondary} />
        <AppText variant="subtitle" style={{ marginTop: spacing.md }}>
          Calls are coming soon
        </AppText>
        <AppText variant="caption" tone="secondary" center style={{ marginTop: spacing.sm }}>
          Voice and video calls with your friends arrive in a later batch.
        </AppText>
      </Card>
    </Screen>
  );
}
