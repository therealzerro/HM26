/**
 * TRIAL ONLY (P0.3, Ledger 2026-12-15 4:26 PM: "Propose; do not remove on your own").
 * Used only when a member build is made with MEMBER_TRIAL_NO_MOTION=1, to MEASURE what the animation and
 * gesture packages cost. No published build sets that flag. It stands in for react-native-gesture-handler
 * (the app only uses its root view), react-native-reanimated and react-native-worklets.
 */
import { View } from 'react-native';
export const GestureHandlerRootView = View;
export default {};
