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

export default function PrivacyPolicyScreen() {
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
          Privacy Policy
        </AppText>
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl * 2 }}>
        <AppText variant="caption" tone="secondary">
          Last updated: December 2026 · Applies to the My Group mobile app
        </AppText>

        <H>What we collect</H>
        <P>
          Account data: your email address, username, display name, and the profile details you
          choose to add (bio, avatar, cover photo). Messages: the texts, photos, and voice notes you
          send, stored to deliver them to the people you share them with. Usage data: basic
          technical logs (device type, app version, error reports) needed to run and secure the
          service.
        </P>

        <H>What we do NOT collect</H>
        <P>
          We do not collect your precise location, your contacts, your phone number, or any data
          from other apps on your device. We do not sell your personal data or share it with
          advertisers.
        </P>

        <H>How we use your data</H>
        <P>
          To create your account, deliver your messages and media, show your profile to the people
          you connect with, keep the service secure (spam and abuse prevention, rate limits), and
          improve reliability. We only process data to operate My Group — never for unrelated
          purposes.
        </P>

        <H>Who can see your data</H>
        <P>
          Your profile is visible to other My Group users according to your privacy settings. Your
          messages are visible only to the conversation members you sent them to. Group admins can
          see members of their groups. We never expose your data publicly by default.
        </P>

        <H>Storage & security</H>
        <P>
          Data is stored on secure cloud infrastructure (Supabase) with encryption in transit.
          Access to production data is restricted. No system is perfectly secure, but we work to
          protect your information and will notify affected users of any breach as required by law.
        </P>

        <H>Retention & deletion</H>
        <P>
          We keep your data while your account is active. When you delete your account (Profile →
          Delete account), your profile, friendships, and messages are permanently deleted and your
          media files are removed. Deletion cannot be undone.
        </P>

        <H>Children</H>
        <P>
          My Group is for users aged 13 and over. We do not knowingly collect data from children
          under 13. If you believe a child under 13 has created an account, contact us and we will
          delete it.
        </P>

        <H>Your rights</H>
        <P>
          You can access and edit your profile data in the app at any time. You can delete your
          account and data in the app at any time. For any privacy question or request, contact:
          mygroup.app.contact@gmail.com.
        </P>

        <H>Changes</H>
        <P>
          We may update this policy from time to time. Material changes will be announced in the
          app. Continued use after an update means you accept the revised policy.
        </P>
      </ScrollView>
    </View>
  );
}
