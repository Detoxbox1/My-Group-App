import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { IconButton } from '@/components/ui/icon-button';
import { Input } from '@/components/ui/input';
import { Screen } from '@/components/ui/screen';
import { AppText } from '@/components/ui/text';
import { getSupabase } from '@/lib/supabase';
import { pickImage, uploadProfileImage, type MediaKind } from '@/lib/media';
import { colorForId, getMyProfile, initialsOf, updateProfile } from '@/lib/profiles';
import { gradient, radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

export default function EditProfile() {
  const { colors } = useTheme();
  const { demo } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<MediaKind | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const p = await getMyProfile();
        if (p) {
          setFullName(p.full_name);
          setUsername(p.username);
          setBio(p.bio);
          setAvatarUrl(p.avatar_url);
          setCoverUrl(p.cover_url);
        }
        const supabase = getSupabase();
        if (!supabase) return;
        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (user?.email) setEmail(user.email);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load your profile.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function changeImage(kind: MediaKind) {
    setError('');
    setNotice('');
    try {
      const picked = await pickImage();
      if (!picked) return;
      setUploading(kind);
      const url = await uploadProfileImage(kind, picked);
      await updateProfile(kind === 'avatar' ? { avatar_url: url } : { cover_url: url });
      if (kind === 'avatar') setAvatarUrl(url);
      else setCoverUrl(url);
      setNotice(kind === 'avatar' ? 'Avatar updated.' : 'Cover photo updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed. Please try again.');
    } finally {
      setUploading(null);
    }
  }

  async function save() {
    setError('');
    setNotice('');
    const name = fullName.trim();
    const uname = username.trim().toLowerCase();
    if (!name) {
      setError('Please enter your display name.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(uname)) {
      setError('Username must be 3–24 characters: lowercase letters, numbers, underscore.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ full_name: name, username: uname, bio: bio.trim() });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Please try again.');
      setSaving(false);
    }
  }

  return (
    <Screen scroll>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: spacing.lg }}>
        <IconButton icon="arrow-back" onPress={() => router.back()} />
        <AppText variant="heading" style={{ flex: 1, marginLeft: spacing.md }}>
          Edit Profile
        </AppText>
        <Pressable
          onPress={save}
          disabled={saving || loading}
          style={{
            paddingHorizontal: spacing.xl,
            paddingVertical: spacing.sm + 2,
            borderRadius: radii.pill,
            backgroundColor: colors.primary,
            opacity: saving || loading ? 0.6 : 1,
          }}>
          <AppText variant="caption" tone="white">
            {saving ? 'Saving…' : 'Save'}
          </AppText>
        </Pressable>
      </View>

      {/* Cover */}
      <View style={{ borderRadius: radii.lg, overflow: 'hidden', marginTop: spacing.xl, height: 130 }}>
        {coverUrl ? (
          <Image source={{ uri: coverUrl }} style={{ width: '100%', height: 130 }} contentFit="cover" />
        ) : (
          <LinearGradient
            colors={[...gradient.brand]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={{ width: '100%', height: 130 }}
          />
        )}
        <View style={{ position: 'absolute', top: spacing.md, right: spacing.md }}>
          <Pressable
            onPress={() => changeImage('cover')}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: 'rgba(255,255,255,0.22)',
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {uploading === 'cover' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="camera-outline" size={18} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Avatar with camera badge */}
      <View style={{ alignItems: 'center', marginTop: -44 }}>
        <View>
          <View style={{ borderRadius: 999, borderWidth: 4, borderColor: colors.background }}>
            <AvatarWithImage uri={avatarUrl} name={fullName || 'You'} id={demo ? 'demo' : 'me'} size={88} />
          </View>
          <Pressable
            onPress={() => changeImage('avatar')}
            style={{
              position: 'absolute',
              right: -2,
              bottom: -2,
              width: 34,
              height: 34,
              borderRadius: 17,
              backgroundColor: colors.primary,
              borderWidth: 3,
              borderColor: colors.background,
              alignItems: 'center',
              justifyContent: 'center',
            }}>
            {uploading === 'avatar' ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="camera" size={14} color="#FFFFFF" />
            )}
          </Pressable>
        </View>
      </View>

      {/* Fields */}
      <View style={{ marginTop: spacing.xl }}>
        <Input
          label="Display Name"
          icon="person-outline"
          placeholder="Your name"
          value={fullName}
          onChangeText={setFullName}
        />
        <Input
          label="Username"
          icon="at-outline"
          placeholder="username"
          autoCapitalize="none"
          value={username}
          onChangeText={setUsername}
        />
        <Input
          label="Bio"
          icon="reader-outline"
          placeholder="Tell the world about yourself"
          multiline
          value={bio}
          onChangeText={setBio}
        />
        <Input label="Email" icon="mail-outline" value={email} editable={false} placeholder="— " />
        <AppText variant="tiny" tone="secondary" style={{ marginTop: -spacing.sm }}>
          Your email can’t be changed — it’s your login.
        </AppText>
      </View>

      {error ? (
        <AppText variant="caption" tone="danger" style={{ marginTop: spacing.md }}>
          {error}
        </AppText>
      ) : null}
      {notice ? (
        <AppText variant="caption" tone="success" style={{ marginTop: spacing.md }}>
          {notice}
        </AppText>
      ) : null}

      {loading ? (
        <View style={{ marginTop: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
    </Screen>
  );
}

function AvatarWithImage({ uri, name, id, size }: { uri: string | null; name: string; id: string; size: number }) {
  const { Avatar } = require('@/components/ui/avatar') as typeof import('@/components/ui/avatar');
  return <Avatar initials={initialsOf(name)} color={colorForId(id)} uri={uri} size={size} />;
}
