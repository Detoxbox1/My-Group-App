/**
 * PollCard — shared poll component (mockup C2), used in feed posts and
 * later in chat messages. Tap an option to vote; bars are live percentages;
 * the voter's choices get the purple fill + ✓.
 */
import { Pressable, View } from 'react-native';

import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

import { AppText } from '@/components/ui/text';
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
    <View
      testID="poll-card"
      style={{
        backgroundColor: colors.surfaceAlt,
        borderRadius: radii.lg,
        borderWidth: 1,
        borderColor: colors.border,
        padding: spacing.lg,
      }}>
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
            style={{
              position: 'relative',
              overflow: 'hidden',
              flexDirection: 'row',
              alignItems: 'center',
              borderRadius: radii.md,
              borderWidth: 1,
              borderColor: mine ? colors.accent : colors.border,
              backgroundColor: colors.surface,
              paddingVertical: spacing.md,
              paddingHorizontal: spacing.md,
              marginBottom: spacing.sm,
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
    </View>
  );
}
