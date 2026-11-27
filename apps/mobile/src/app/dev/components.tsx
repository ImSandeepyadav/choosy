import { Redirect } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import {
  AppText,
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Chip,
  CoinChip,
  Icon,
  iconNames,
  LevelBar,
  Screen,
  Tag,
  TextField,
  type AvatarSize,
  type ButtonSize,
  type ButtonVariant,
} from '@/components';
import { colors, radius, space, typography, type TypographyVariant } from '@/theme';

// Dev-only gallery: every component in every variant, for side-by-side review
// against design/screens/. Sample copy here is placeholder, not product copy.

const sampleUri = Image.resolveAssetSource(require('@/assets/images/icon.png')).uri;
const buttonVariants: ButtonVariant[] = ['primary', 'secondary', 'text', 'danger'];
const buttonSizes: ButtonSize[] = [52, 48, 44];
const avatarSizes: AvatarSize[] = [36, 40, 48, 52, 72];

export default function ComponentGallery() {
  const [chips, setChips] = useState({ music: true, travel: false, food: false });
  const [sheetOpen, setSheetOpen] = useState(false);
  const [name, setName] = useState('');

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <Screen scroll edges={['bottom']} contentStyle={styles.content}>
      <Section title="AppText">
        {(Object.keys(typography) as TypographyVariant[]).map((v) => (
          <AppText key={v} variant={v}>
            {v}: The start of a friendship
          </AppText>
        ))}
        <AppText color="textSecondary">{"body / textSecondary: Today's question"}</AppText>
      </Section>

      {buttonVariants.map((variant) => (
        <Section key={variant} title={`Button: ${variant}`}>
          {buttonSizes.map((size) => (
            <Button key={size} variant={variant} size={size} label={`Continue ${size}`} onPress={() => {}} />
          ))}
          <Button variant={variant} label="Disabled" disabled />
        </Section>
      ))}

      <Section title="Chip">
        <View style={styles.wrapRow}>
          {(Object.keys(chips) as (keyof typeof chips)[]).map((key) => (
            <Chip
              key={key}
              label={key}
              selected={chips[key]}
              onPress={() => setChips((c) => ({ ...c, [key]: !c[key] }))}
            />
          ))}
        </View>
      </Section>

      <Section title="Badge">
        <View style={styles.wrapRow}>
          <Badge variant="bharosemand" label="Trusted" />
          <Badge variant="naya" label="New" />
          <Badge variant="superDost" label="Super friend" />
        </View>
      </Section>

      <Section title="Tag (12 / 13)">
        <View style={styles.wrapRow}>
          <Tag label="Verified" size={12} />
          <Tag label="Respectful" />
          <Tag label="Replies on time" />
        </View>
      </Section>

      <Section title="Avatar: photo / placeholder / locked photo / locked tile">
        {[
          { uri: sampleUri, locked: false },
          { uri: undefined, locked: false },
          { uri: sampleUri, locked: true },
          { uri: undefined, locked: true },
        ].map((row, i) => (
          <View key={i} style={styles.row}>
            {avatarSizes.map((size) => (
              <Avatar key={size} size={size} uri={row.uri} locked={row.locked} />
            ))}
          </View>
        ))}
      </Section>

      <Section title="LevelBar 1–5">
        {[1, 2, 3, 4, 5].map((level) => (
          <LevelBar key={level} level={level} />
        ))}
      </Section>

      <Section title="CoinChip">
        <View style={styles.wrapRow}>
          <CoinChip amount={0} />
          <CoinChip amount={25} />
          <CoinChip amount={1250} />
        </View>
      </Section>

      <Section title="TextField">
        <TextField label="Your name" placeholder="Type your name" value={name} onChangeText={setName} />
      </Section>

      <Section title="Icon">
        <View style={styles.wrapRow}>
          {iconNames.map((n) => (
            <View key={n} style={styles.iconCell}>
              <Icon name={n} color={colors.primary} />
              <AppText variant="small" color="textSecondary">
                {n}
              </AppText>
            </View>
          ))}
        </View>
      </Section>

      <Section title="BottomSheet">
        <Button variant="secondary" size={48} label="Open sheet" onPress={() => setSheetOpen(true)} />
      </Section>

      <BottomSheet visible={sheetOpen} onClose={() => setSheetOpen(false)} title="Are you sure?">
        <AppText color="textSecondary" style={styles.sheetBody}>
          Tap outside or press the button to close the sheet.
        </AppText>
        <Button label="OK" onPress={() => setSheetOpen(false)} />
      </BottomSheet>
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary">
        {title}
      </AppText>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: space.lg, gap: space.xxl },
  section: { gap: space.sm },
  sectionBody: {
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.lg,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  iconCell: { width: 92, alignItems: 'center', gap: space.xs, paddingVertical: space.xs },
  sheetBody: { marginBottom: space.lg },
});
