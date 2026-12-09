import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Avatar } from '@/components/ui/avatar';
import { IconButton } from '@/components/ui/icon-button';
import { MessageBubble } from '@/components/ui/message-bubble';
import { AppText } from '@/components/ui/text';
import { chats, messages } from '@/data/mock';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function Conversation() {
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const chat = chats.find((c) => c.id === id) ?? chats[0];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }} edges={['top', 'bottom']}>
      {/* Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}>
        <IconButton icon="arrow-back" size={38} iconSize={19} onPress={() => router.back()} />
        <Avatar initials={chat.user.initials} color={chat.user.color} size={42} online={chat.user.online} style={{ marginLeft: spacing.sm }} />
        <View style={{ flex: 1, marginLeft: spacing.md }}>
          <AppText variant="bodyBold" numberOfLines={1}>
            {chat.user.name}
          </AppText>
          <AppText variant="tiny" tone={chat.typing ? 'primary' : 'secondary'}>
            {chat.typing ? 'typing…' : chat.user.online ? 'Online' : 'Last seen recently'}
          </AppText>
        </View>
        <IconButton icon="call-outline" size={38} iconSize={18} style={{ marginRight: spacing.sm }} />
        <IconButton icon="videocam-outline" size={38} iconSize={19} style={{ marginRight: spacing.sm }} />
        <IconButton icon="information-circle-outline" size={38} iconSize={19} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={8}>
        {/* Messages */}
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ padding: spacing.lg }}
          showsVerticalScrollIndicator={false}>
          <View style={{ alignSelf: 'center', marginBottom: spacing.lg }}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: radii.pill,
                paddingHorizontal: spacing.md,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: colors.border,
              }}>
              <AppText variant="tiny" tone="secondary">
                Today
              </AppText>
            </View>
          </View>
          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}
        </ScrollView>

        {/* Input bar */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            gap: spacing.sm,
          }}>
          <Ionicons name="happy-outline" size={24} color={colors.textSecondary} />
          <View
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.inputBg,
              borderRadius: radii.pill,
              borderWidth: 1,
              borderColor: colors.border,
              paddingHorizontal: spacing.lg,
              height: 46,
            }}>
            <TextInput
              placeholder="Message…"
              placeholderTextColor={colors.textSecondary}
              style={{ flex: 1, color: colors.text, height: '100%' }}
            />
            <Ionicons name="image-outline" size={22} color={colors.textSecondary} style={{ marginLeft: spacing.sm }} />
          </View>
          <Pressable>
            <LinearGradient
              colors={[...gradient.brand]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Ionicons name="paper-plane" size={19} color="#FFFFFF" />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
