import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { AppText } from '@/components/ui/text';
import { spacing } from '@/theme';

function H({ children }: { children: string }) {
  return (
    <AppText variant="heading" style={{ marginTop: spacing.xl, marginBottom: spacing.sm }}>
      {children}
    </AppText>
  );
}

function P({ children }: { children: string }) {
  return (
    <AppText variant="body" tone="secondary" style={{ marginBottom: spacing.md, lineHeight: 22 }}>
      {children}
    </AppText>
  );
}

export default function TermsScreen() {
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingTop: 64, paddingHorizontal: spacing.lg }}>
        <Ionicons
          name="arrow-back"
          size={24}
          onPress={() => router.back()}
          suppressHighlighting
          style={{ padding: spacing.xs }}
        />
        <AppText variant="title" style={{ marginLeft: spacing.md }}>
          Terms of Service
        </AppText>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl * 2 }}>
        <AppText variant="caption" tone="secondary">
          Last updated: December 2026 · Applies to the My Group mobile app
        </AppText>

        <H>1. Agreement</H>
        <P>
          By creating an account or using My Group, you agree to these Terms. If you do not agree,
          do not use the app. We may update these Terms from time to time; continued use after an
          update means you accept the new Terms.
        </P>

        <H>2. Eligibility</H>
        <P>
          You must be at least 13 years old to use My Group. By signing up you confirm that you
          meet this age requirement and that the information you provide is accurate.
        </P>

        <H>3. Your account</H>
        <P>
          You are responsible for activity on your account. Keep your device secure and sign out on
          shared devices. You may delete your account at any time from Profile → Delete account;
          deletion removes your profile, friendships, and messages permanently.
        </P>

        <H>4. Acceptable use</H>
        <P>
          Do not use My Group to harass or harm others, spam, impersonate people, share illegal or
          explicit content, or attempt to break into other accounts or the service. Do not use
          automated tools to access the app without our permission.
        </P>

        <H>5. Your content</H>
        <P>
          You own the messages, photos, and voice notes you share. You grant My Group a limited
          licence to store and deliver that content to the people you share it with. We do not sell
          your content. You can delete your messages at any time; deleting your account removes them
          from your side and tombstones them elsewhere.
        </P>

        <H>6. Moderation & safety</H>
        <P>
          We may remove content or suspend accounts that break these Terms or the law. Group admins
          can remove members and manage their groups. You can block other users to stop all contact.
        </P>

        <H>7. Service availability</H>
        <P>
          My Group is provided &quot;as is&quot;. We work hard to keep it reliable but we do not
          guarantee uninterrupted availability. We are not liable for indirect damages arising from
          use of the app to the extent permitted by law.
        </P>

        <H>8. Termination</H>
        <P>
          You can stop using My Group and delete your account at any time. We may suspend or end
          accounts that seriously or repeatedly violate these Terms.
        </P>

        <H>9. Contact</H>
        <P>
          Questions about these Terms: mygroup.app.contact@gmail.com. These Terms are governed by
          the laws applicable to your country of residence.
        </P>
      </ScrollView>
    </View>
  );
}
