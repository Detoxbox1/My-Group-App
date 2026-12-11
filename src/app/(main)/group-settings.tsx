import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { updateGroupProfile } from '@/lib/chat';
import { updateGroupRules } from '@/lib/groups';
import { pickImage, uploadGroupImage } from '@/lib/media';
import { colorForId, initialsOf } from '@/lib/profiles';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function GroupSettings() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const convId = String(params.id);

  const [title, setTitle] = useState(params.title ? String(params.title) : '');
  const [description, setDescription] = useState(params.description ? String(params.description) : '');
  const [rules, setRules] = useState(params.rules ? String(params.rules) : '');
  const [avatar, setAvatar] = useState<string | null>(params.avatar ? String(params.avatar) : null);
  const [cover, setCover] = useState<string | null>(params.cover ? String(params.cover) : null);
  const [privacy, setPrivacy] = useState<'private' | 'public'>(params.privacy === 'public' ? 'public' : 'private');
  const [category, setCategory] = useState(String(params.category ?? '') || 'Study');
  const [announcements, setAnnouncements] = useState(params.announcements === '1');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  async function pick(kind: 'avatar' | 'cover') {
    try {
      const img = await pickImage();
      if (!img) return;
      setBusy(true);
      const url = await uploadGroupImage(convId, kind, img);
      if (kind === 'avatar') setAvatar(url);
      else setCover(url);
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not upload image.');
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const t = title.trim();
    if (!t) {
      setNote('Group name is required.');
      return;
    }
    setBusy(true);
    setNote('');
    try {
      await updateGroupProfile(convId, {
        title: t,
        description: description.trim() || null,
        avatarUrl: avatar,
        coverUrl: cover,
        privacy,
        category: privacy === 'public' ? category : null,
        announcementsOnly: announcements,
      });
      await updateGroupRules(convId, rules);
      router.back();
    } catch (e) {
      setNote(e instanceof Error ? e.message : 'Could not save. Please try again.');
      setBusy(false);
    }
  }

  return (
    <Screen scroll>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="subtitle" style={{ marginLeft: spacing.sm, flex: 1 }}>
          Group settings
        </AppText>
        <Button label="Save" small disabled={busy} onPress={save} />
      </View>

      {/* Cover + avatar */}
      <Pressable onPress={() => pick('cover')} style={{ marginTop: spacing.xl }}>
        <View
          style={{
            height: 120,
            borderRadius: radii.lg,
            overflow: 'hidden',
            backgroundColor: colors.inputBg,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          {cover ? (
            <Avatar initials="CV" color={colors.primary} uri={cover} size={120} />
          ) : (
            <View style={{ alignItems: 'center' }}>
              <Ionicons name="image-outline" size={26} color={colors.textSecondary} />
              <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.sm }}>
                Cover photo
              </AppText>
            </View>
          )}
        </View>
      </Pressable>
      <Pressable onPress={() => pick('avatar')} style={{ alignSelf: 'center', marginTop: -44 }}>
        <Avatar initials={initialsOf(title || 'G')} color={colorForId(convId)} uri={avatar} size={88} />
        <View
          style={{
            position: 'absolute',
            right: -2,
            bottom: -2,
            width: 28,
            height: 28,
            borderRadius: 14,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 2,
            borderColor: colors.surface,
          }}>
          <Ionicons name="camera" size={13} color="#FFFFFF" />
        </View>
      </Pressable>

      {/* Profile fields */}
      <Card style={{ marginTop: spacing.xl }}>
        <Input label="Group name" value={title} onChangeText={setTitle} placeholder="My Squad" maxLength={80} />
        <View style={{ height: spacing.md }} />
        <Input
          label="Description"
          value={description}
          onChangeText={setDescription}
          placeholder="What is this group about?"
          multiline
        />
        <Input
          label="Group rules"
          value={rules}
          onChangeText={setRules}
          placeholder="Be kind, no spam, respect other members…"
          multiline
          maxLength={1200}
          testID="group-rules-input"
        />
      </Card>

      {/* Privacy */}
      <Card style={{ marginTop: spacing.lg }}>
        <AppText variant="caption" style={{ marginBottom: spacing.md }}>
          Privacy
        </AppText>
        <View style={{ flexDirection: 'row', gap: spacing.md }}>
          {(['private', 'public'] as const).map((p) => (
            <Pressable
              key={p}
              onPress={() => setPrivacy(p)}
              style={{
                flex: 1,
                paddingVertical: spacing.md,
                borderRadius: radii.md,
                borderWidth: 1,
                borderColor: privacy === p ? colors.primary : colors.border,
                backgroundColor: privacy === p ? colors.primary : 'transparent',
                alignItems: 'center',
              }}>
              <AppText variant="caption" tone={privacy === p ? 'white' : 'text'}>
                {p === 'private' ? 'Private' : 'Public'}
              </AppText>
            </Pressable>
          ))}
        </View>
        <AppText variant="tiny" tone="secondary" style={{ marginTop: spacing.sm }}>
          {privacy === 'private'
            ? 'Private groups stay hidden in Discover; members can share an invite link.'
            : 'Public groups appear in Discover and can be joined by anyone.'}
        </AppText>
        {privacy === 'public' ? (
          <>
            <AppText variant="caption" style={{ marginTop: spacing.md, marginBottom: spacing.sm }}>Category</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {['Study', 'Gaming', 'Music', 'Sports', 'Tech'].map((item) => (
                <Pressable key={item} onPress={() => setCategory(item)} style={{ paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radii.pill, backgroundColor: category === item ? colors.primary : colors.inputBg, borderWidth: 1, borderColor: category === item ? colors.primary : colors.border }}>
                  <AppText variant="tiny" tone={category === item ? 'white' : 'text'}>{item}</AppText>
                </Pressable>
              ))}
            </View>
          </>
        ) : null}
      </Card>

      {/* Announcements mode */}
      <Card style={{ marginTop: spacing.lg }}>
        <Pressable
          onPress={() => setAnnouncements(!announcements)}
          style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Ionicons name="megaphone-outline" size={20} color={colors.textSecondary} />
          <View style={{ flex: 1, marginLeft: spacing.md }}>
            <AppText variant="body">Announcements mode</AppText>
            <AppText variant="tiny" tone="secondary" style={{ marginTop: 2 }}>
              Only owners and admins can send messages.
            </AppText>
          </View>
          <View
            style={{
              width: 46,
              height: 26,
              borderRadius: 13,
              backgroundColor: announcements ? colors.primary : colors.inputBg,
              borderWidth: 1,
              borderColor: announcements ? colors.primary : colors.border,
              justifyContent: 'center',
              paddingHorizontal: 3,
              alignItems: announcements ? 'flex-end' : 'flex-start',
            }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' }} />
          </View>
        </Pressable>
      </Card>

      {note ? (
        <AppText variant="tiny" tone="secondary" style={{ textAlign: 'center', marginTop: spacing.lg, marginBottom: spacing.xl }}>
          {note}
        </AppText>
      ) : null}
    </Screen>
  );
}
