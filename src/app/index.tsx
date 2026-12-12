import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function Index() {
  const { session, ready, demo } = useAuth();
  const { colors } = useTheme();

  if (!ready) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.md }}>
          Loading My Group…
        </AppText>
      </View>
    );
  }

  return <Redirect href={session && !demo ? '/home' : '/(auth)/welcome'} />;
}
