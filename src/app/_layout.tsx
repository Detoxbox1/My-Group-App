import { Stack, router } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { AuthProvider } from '@/auth/AuthProvider';
import { GlassBlurTargetProvider } from '@/components/ui/glass-surface';
import { MotionProvider } from '@/components/ui/motion';
import { LocalizationProvider } from '@/i18n';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { colors, isDark } = useTheme();
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    let subscription: { remove: () => void } | undefined;
    void import('expo-notifications').then(async (Notifications) => {
      if (!active) return;
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
      subscription = Notifications.addNotificationResponseReceivedListener(() => {
        router.push('/(main)/notifications' as never);
      });
      const initial = await Notifications.getLastNotificationResponseAsync();
      if (active && initial) {
        router.push('/(main)/notifications' as never);
        await Notifications.clearLastNotificationResponseAsync();
      }
    }).catch(() => {});
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <GlassBlurTargetProvider>
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: colors.background },
          }}
        />
      </GlassBlurTargetProvider>
    </>
  );
}

export default function RootLayout() {
  const app = (
    <LocalizationProvider>
      <ThemeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </ThemeProvider>
    </LocalizationProvider>
  );

  return <MotionProvider>{app}</MotionProvider>;
}
