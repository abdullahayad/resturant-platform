import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import type { ThemeColors } from '../theme/colors';

interface TimeFieldProps {
  label: string;
  value: string; // 'HH:mm', or '' when unset
  onChange: (value: string) => void;
  placeholder?: string;
}

function toDate(value: string): Date {
  const d = new Date();
  if (value) {
    const [h, m] = value.split(':').map(Number);
    d.setHours(h, m, 0, 0);
  }
  return d;
}

function toTimeString(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

// '20:30' -> '8:30 PM' (Arabic: '8:30 م'). Times are saved as 'HH:mm';
// this is only how they're shown.
export function formatTime12(value: string, ar = false): string {
  if (!/^\d{1,2}:\d{2}$/.test(value)) return value;
  const [h, m] = value.split(':').map(Number);
  const suffix = h < 12 ? (ar ? 'ص' : 'AM') : ar ? 'م' : 'PM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function TimeField({ label, value, onChange, placeholder }: TimeFieldProps) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [show, setShow] = useState(false);
  const { i18n } = useTranslation();
  const ar = i18n.language === 'ar';

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          value={toDate(value)}
          mode="time"
          display="compact"
          locale={ar ? 'ar' : 'en_US'}
          onChange={(_event, date) => date && onChange(toTimeString(date))}
          style={styles.iosCompact}
        />
      ) : (
        <>
          <Pressable style={styles.input} onPress={() => setShow(true)} accessibilityLabel={label}>
            <Text style={value ? styles.valueText : styles.placeholderText}>{value ? formatTime12(value, ar) : placeholder}</Text>
          </Pressable>
          {show && (
            <DateTimePicker
              value={toDate(value)}
              mode="time"
              display="default"
              is24Hour={false}
              onChange={(event, date) => {
                setShow(false);
                if (event.type === 'set' && date) onChange(toTimeString(date));
              }}
            />
          )}
        </>
      )}
    </View>
  );
}

const createStyles = (colors: ThemeColors) => StyleSheet.create({
  container: { gap: 6 },
  label: { fontSize: 13, color: colors.mutedForeground },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.secondary,
  },
  valueText: { color: colors.foreground, fontSize: 14 },
  placeholderText: { color: colors.mutedForeground, fontSize: 14 },
  iosCompact: { alignSelf: 'flex-start' },
});
