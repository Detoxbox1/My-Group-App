import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { AppText } from '@/components/ui/text';
import { getUnreadNotificationCount, subscribeNotifications } from '@/lib/notifications';
import { useTheme } from '@/theme/ThemeProvider';

export function NotificationBell() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const [unread, setUnread] = useState(0);
  const userId = session?.user.id;

  useFocusEffect(useCallback(() => {
    if (!userId) { setUnread(0); return; }
    let active = true;
    const refresh = () => {
      void getUnreadNotificationCount().then((count) => { if (active) setUnread(count); }).catch(() => {});
    };
    refresh();
    const unsubscribe = subscribeNotifications(userId, refresh);
    return () => { active = false; unsubscribe(); };
  }, [userId]));

  return (
    <Pressable
      onPress={() => router.push('/(main)/notifications' as never)}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={unread ? `Notifications, ${unread} unread` : 'Notifications'}
      testID="notification-bell"
      style={{ width: 28, height: 32, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="notifications-outline" size={22} color={colors.text} />
      {unread > 0 ? (
        <View style={{ position: 'absolute', top: 0, right: -5, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.background }}>
          <AppText style={{ color: '#fff', fontSize: 9, fontWeight: '700', lineHeight: 11 }}>{unread > 99 ? '99+' : unread}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}
