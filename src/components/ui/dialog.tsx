import { Ionicons } from '@expo/vector-icons';
import { Modal, Pressable, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { AppText } from '@/components/ui/text';
import { radii, spacing } from '@/theme';
import { useTheme } from '@/theme/ThemeProvider';

interface DialogProps {
  visible: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  title: string;
  message: string;
  onClose: () => void;
  /** When set, shows Cancel + this confirm button instead of "Got it". */
  confirmLabel?: string;
  onConfirm?: () => void;
  danger?: boolean;
}

/** Small centered modal for honest roadmap notes ("this ships in v1.5"). */
export function Dialog({ visible, icon = 'time-outline', title, message, onClose, confirmLabel, onConfirm, danger }: DialogProps) {
  const { colors } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.55)',
          alignItems: 'center',
          justifyContent: 'center',
          padding: spacing.xl,
        }}
        onPress={onClose}>
        <Pressable onPress={() => {}}>
          <View
            style={{
              width: 320,
              backgroundColor: colors.surface,
              borderRadius: radii.xl,
              borderWidth: 1,
              borderColor: colors.border,
              padding: spacing.xl,
              alignItems: 'center',
            }}>
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 26,
                backgroundColor: colors.inputBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: spacing.md,
              }}>
              <Ionicons name={icon} size={24} color={colors.primary} />
            </View>
            <AppText variant="bodyBold" style={{ textAlign: 'center', marginBottom: spacing.sm }}>
              {title}
            </AppText>
            <AppText variant="caption" tone="secondary" style={{ textAlign: 'center', marginBottom: spacing.xl }}>
              {message}
            </AppText>
            {confirmLabel && onConfirm ? (
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Button label="Cancel" small variant="ghost" onPress={onClose} />
                <Button
                  label={confirmLabel}
                  small
                  variant={danger ? 'danger' : 'primary'}
                  onPress={() => {
                    onConfirm();
                  }}
                />
              </View>
            ) : (
              <Button label="Got it" small onPress={onClose} />
            )}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
