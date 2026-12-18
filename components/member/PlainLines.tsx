/**
 * Ledger 12/16 11:02 PM, Part A4: the two plain lines, in small text UNDER a Pro offer's button (never above it).
 * Words in constants/plainLines.ts. The help link dials the national helpline (HELPLINE-1, constants/helpline.ts).
 */
import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';
import { PLAIN_HELP_BEFORE, PLAIN_HELP_LINK, PLAIN_HELP_URL, PLAIN_PRO_LINE } from '@/constants/plainLines';

export function PlainLines({ line = PLAIN_PRO_LINE }: { line?: string }) {
  const { colors } = useTheme();
  const small = { color: colors.textSecondary, fontSize: 13, lineHeight: 19 } as const;
  const before = PLAIN_HELP_BEFORE, help = `${PLAIN_HELP_LINK}.`;
  return (
    <View style={{ marginTop: 10, gap: 4 }}>
      <Text style={small}>{line}</Text>
      <Text style={small}>{before}{' '}
        <Text accessibilityRole="link" onPress={() => { void Linking.openURL(PLAIN_HELP_URL); }} style={{ textDecorationLine: 'underline', fontWeight: '600', color: colors.textSecondary }}>{help}</Text>
      </Text>
    </View>
  );
}
