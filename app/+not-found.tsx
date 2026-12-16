import { Link, Stack } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { WEB_MEMBER } from "@/lib/webMember";
import { EmptyAnchor } from "@/components/member/Brand";
import { HOME_COPY as C } from "@/constants/memberHomeCopy";

export default function NotFoundScreen() {
  // P3 3.2 (Ledger 2026-12-15 4:26 PM): the member web build shows the anchor and a way home.
  if (WEB_MEMBER) {
    return (
      <>
        <Stack.Screen options={{ title: C.notFoundTitle, headerShown: false }} />
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: '#0A0A0F' }}>
          <EmptyAnchor title={C.notFoundTitle} line={C.notFoundLine}>
            <Link href="/home" style={{ marginTop: 10, minHeight: 44, paddingVertical: 12, paddingHorizontal: 20, borderRadius: 12, backgroundColor: '#FBBF24' }}>
              <Text style={{ fontSize: 15, fontWeight: '800', color: '#15132E' }}>{C.notFoundHome}</Text>
            </Link>
          </EmptyAnchor>
        </View>
      </>
    );
  }
  return (
    <>
      <Stack.Screen options={{ title: "Oops!" }} />
      <View style={styles.container}>
        <Text style={styles.title}>This screen doesn&apos;t exist.</Text>

        <Link href="/" style={styles.link}>
          <Text style={styles.linkText}>Go to home screen!</Text>
        </Link>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
  linkText: {
    fontSize: 14,
    color: "#2e78b7",
  },
});
