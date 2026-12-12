import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

const faqs = [
  { q: 'How do I change my profile?', a: 'Open Profile → Edit Profile to update your display name, username, bio, avatar, or cover photo.' },
  { q: 'Who can see my posts and stories?', a: 'Your post audience is selected when you publish. Story audience and profile visibility are managed in Privacy Settings.' },
  { q: 'How do I change my sign-in email or password?', a: 'Use Account Settings to request an email change. Use Security Settings to verify your current password and set a new one.' },
  { q: 'How do I remove my account?', a: 'Open Profile and choose Delete account at the bottom. Deletion is permanent and removes your account data and shared media.' },
];

export default function HelpSupport() {
  const { colors } = useTheme();
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [error, setError] = useState('');

  async function contactSupport() {
    setError('');
    const url = 'mailto:mygroup.app.contact@gmail.com?subject=My%20Group%20support';
    try {
      await Linking.openURL(url);
    } catch {
      setError('Could not open an email app. Contact mygroup.app.contact@gmail.com.');
    }
  }

  return (
    <Screen scroll>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ marginLeft: spacing.md }}>Help & Support</AppText>
      </View>

      <Card style={{ marginTop: spacing.xl }}>
        <AppText variant="bodyBold">Need a hand?</AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xs, marginBottom: spacing.lg }}>
          Send the My Group team an email. Include the screen you were on and what happened; never send your password.
        </AppText>
        <Button label="Email support" icon="mail-outline" onPress={() => void contactSupport()} testID="support-email" />
      </Card>
      {error ? <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }}>{error}</AppText> : null}

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>COMMON QUESTIONS</AppText>
      <Card padded={false}>
        {faqs.map((item, index) => {
          const expanded = openFaq === index;
          return (
            <Pressable
              key={item.q}
              onPress={() => setOpenFaq(expanded ? null : index)}
              style={{ padding: spacing.lg, borderTopWidth: index ? 1 : 0, borderTopColor: colors.border }}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              testID={`support-faq-${index}`}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <AppText variant="bodyBold" style={{ flex: 1 }}>{item.q}</AppText>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
              </View>
              {expanded ? <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.md, lineHeight: 20 }}>{item.a}</AppText> : null}
            </Pressable>
          );
        })}
      </Card>

      <AppText variant="caption" tone="secondary" style={{ marginTop: spacing.xxl, marginBottom: spacing.sm }}>POLICIES</AppText>
      <Card padded={false}>
        <Pressable onPress={() => router.push('/legal/privacy')} style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg }} testID="support-privacy-policy">
          <AppText variant="body" style={{ flex: 1 }}>Privacy Policy</AppText>
          <Ionicons name="open-outline" size={17} color={colors.textSecondary} />
        </Pressable>
        <View style={{ height: 1, backgroundColor: colors.border, marginLeft: spacing.lg }} />
        <Pressable onPress={() => router.push('/legal/terms')} style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg }} testID="support-terms">
          <AppText variant="body" style={{ flex: 1 }}>Terms of Service</AppText>
          <Ionicons name="open-outline" size={17} color={colors.textSecondary} />
        </Pressable>
      </Card>
      <AppText variant="tiny" tone="secondary" center style={{ marginTop: spacing.xl }}>My Group · Connect. Chat. Belong.</AppText>
    </Screen>
  );
}
