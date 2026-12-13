import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { StyleSheet } from 'react-native';

import { GlassSurface } from '@/components/ui/glass-surface';
import { useLocalization } from '@/i18n';
import { useTheme } from '@/theme/ThemeProvider';

function GlassTabBarBackground() {
  return <GlassSurface material="clear" style={StyleSheet.absoluteFill} borderRadius={26} blur={28} />;
}

/** v1.5 tab bar (mockup A1): Feed / Chats / Discover / Calls / Profile. */
export default function TabsLayout() {
  const { colors } = useTheme();
  const { t } = useLocalization();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarBackground: () => <GlassTabBarBackground />,
        tabBarStyle: {
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          shadowOpacity: 0,
          height: 72,
          paddingTop: 7,
          paddingBottom: 8,
          marginHorizontal: 12,
          marginBottom: 8,
          borderRadius: 26,
          overflow: 'hidden',
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        tabBarBadgeStyle: { backgroundColor: '#086BFA', fontSize: 10 },
      }}>
      <Tabs.Screen
        name="home"
        options={{
          title: t('Feed'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="chats"
        options={{
          title: t('Chats'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'chatbubbles' : 'chatbubbles-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: t('Discover'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'compass' : 'compass-outline'} size={23} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="calls"
        options={{
          title: t('Calls'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'call' : 'call-outline'} size={22} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('Profile'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={23} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
