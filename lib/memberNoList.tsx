/**
 * SPEED-01 step C — the member WEB build only. metro.config.js points the long-list components of react-native-web here:
 * no member screen uses them (the one table that did shows 220 rows at most and grows as it is scrolled,
 * components/member/MemberFrequency.tsx). Drawing one is a mistake, so it says so instead of showing nothing.
 */
export default function NoList(): never {
  throw new Error('The member web build has no FlatList, SectionList or VirtualizedList. Use a ScrollView.');
}
