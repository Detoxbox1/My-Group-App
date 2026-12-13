/**
 * PollCard — shared poll component (mockup C2), used in feed posts and
 * later in chat messages. Tap an option to vote; bars are live percentages;
 * the voter's choices get the purple fill + ✓.
 */
import { Pressable, View } from 'react-native';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from '@/components/ui/text';
import { GlassSurface } from '@/components/ui/glass-surface';
import { timeLeft, type FeedPoll } from '@/lib/feed';

interface PollCardProps {
  poll: FeedPoll;
  onVote?: (optionIndex: number) => void;
  onEnd?: () => void;
  isAuthor?: boolean;
}

export function PollCard({ poll, onVote, onEnd, isAuthor }: PollCardProps) {
  const { colors } = useTheme();
  const total = poll.vote_counts.reduce((s, v) => s + v.count, 0);
  const countFor = (i: number) => poll.vote_counts.find((v) => v.option_index === i)?.count ?? 0;

  return (
    <GlassSurface testID="poll-card" material="frosted" style={{ borderRadius: radii.lg, padding: spacing.lg }}>
      <AppText variant="subtitle" style={{ marginBottom: spacing.md }}>
        {poll.question}
      </AppText>

      {poll.options.map((opt, i) => {
        const mine = poll.my_votes.includes(i);
        const pct = total ? Math.round((countFor(i) / total) * 100) : 0;
        return (
          <Pressable
            key={i}
            testID={`poll-option-${i}`}
            disabled={!poll.open || !onVote}
            onPress={() => onVote?.(i)}
            style={{ marginBottom: spacing.sm }}>
            <GlassSurface
              material={mine ? 'tinted' : 'clear'}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                borderRadius: radii.md,
                borderColor: mine ? colors.accent : colors.border,
                paddingVertical: spacing.md,
                paddingHorizontal: spacing.md,
              }}>
              <View
                style={{
                  position: 'absolute',
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: `${pct}%`,
                  backgroundColor: mine ? colors.accent + '55' : colors.primary + '33',
                }}
              />
              <AppText variant="body" style={{ flex: 1 }} numberOfLines={1}>
                {opt}
              </AppText>
              <AppText variant="bodyBold" tone={mine ? 'accent' : 'secondary'}>
                {countFor(i)}
                {mine ? ' ✓' : ''}
              </AppText>
            </GlassSurface>
          </Pressable>
        );
      })}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.xs }}>
        <AppText variant="caption" tone="secondary">
          {total} vote{total === 1 ? '' : 's'}
          {poll.my_votes.length ? ' · you voted' : ''}
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          {isAuthor && poll.open && onEnd ? (
            <Pressable testID="poll-end" onPress={onEnd}>
              <AppText variant="caption" tone="danger">
                End poll
              </AppText>
            </Pressable>
          ) : null}
          <AppText variant="caption" tone={poll.open ? 'secondary' : 'danger'}>
            {poll.open ? timeLeft(poll.ends_at) : 'ended'}
          </AppText>
        </View>
      </View>
    </GlassSurface>
  );
}
