import { Ionicons } from '@expo/vector-icons';
import { View } from 'react-native';

import type { MockMessage } from '@/data/mock';
import { GlassSurface } from '@/components/ui/glass-surface';
import { radii, spacing } from '@/theme';

import { AppText } from './text';

export function MessageBubble({ message }: { message: MockMessage }) {
  const mine = message.mine;

  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'flex-start',
        maxWidth: '82%',
        marginBottom: spacing.md,
        alignItems: mine ? 'flex-end' : 'flex-start',
      }}>
      <GlassSurface
        material={mine ? 'tinted' : 'frosted'}
        style={{
          borderRadius: radii.lg,
          borderBottomRightRadius: mine ? 4 : radii.lg,
          borderBottomLeftRadius: mine ? radii.lg : 4,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
        }}>
        <AppText variant="body" tone={mine ? 'white' : 'text'}>
          {message.text}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2 }}>
          <AppText variant="tiny" tone={mine ? 'white' : 'secondary'} style={{ opacity: 0.75 }}>
            {message.time}
          </AppText>
          {mine && message.status ? (
            <Ionicons
              name={message.status === 'sent' ? 'checkmark' : 'checkmark-done'}
              size={13}
              color={message.status === 'seen' ? '#8FD0FF' : 'rgba(255,255,255,0.75)'}
              style={{ marginLeft: 4 }}
            />
          ) : null}
        </View>
      </GlassSurface>
      {message.reaction ? (
        <GlassSurface
          material="clear"
          style={{
            marginTop: -8,
            marginRight: mine ? 8 : 0,
            marginLeft: mine ? 0 : 8,
            borderRadius: radii.pill,
            paddingHorizontal: spacing.sm,
            paddingVertical: 2,
          }}>
          <AppText variant="tiny">{message.reaction}</AppText>
        </GlassSurface>
      ) : null}
    </View>
  );
}
