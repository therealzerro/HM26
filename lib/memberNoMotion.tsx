/**
 * P0.3 (APPROVED, Ledger 2026-12-15 4:49 PM): the member WEB build only. metro.config.js maps the animation and
 * gesture packages here, which takes about a third off the script. Every sheet, tab and screen change works by tap;
 * lost motion is a short fade, off under reduced motion. It stands in for react-native-gesture-handler
 * (the app only uses its root view), react-native-reanimated and react-native-worklets.
 */
import { View } from 'react-native';
export const GestureHandlerRootView = View;
export default {};
