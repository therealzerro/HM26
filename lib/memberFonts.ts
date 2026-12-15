/**
 * Member web build only (P0.1, Ledger 2026-12-15 4:26 PM). metro.config.js points the two font packages here
 * when EXPO_PUBLIC_WEB_MEMBER=1, so the member bundle carries the six weights in use as subset WOFF2
 * (155 KB in all, was about 1.56 MB of full .ttf files; hinting is KEPT: without it every line draws about 12% wider) and nothing waits for them: the page draws in the
 * system font and swaps. Subset: Basic Latin, Latin-1 and the few arrows and marks the member screens use
 * (see assets/member/). Licences: assets/member/LICENSE-*-OFL.txt. Every other build keeps the full fonts.
 */
const f = (uri: number) => ({ uri, display: 'swap' as const });
export const Inter_400Regular = f(require('@/assets/member/Inter_400Regular.woff2'));
export const Inter_500Medium = f(require('@/assets/member/Inter_500Medium.woff2'));
export const Inter_600SemiBold = f(require('@/assets/member/Inter_600SemiBold.woff2'));
export const Inter_700Bold = f(require('@/assets/member/Inter_700Bold.woff2'));
export const JetBrainsMono_400Regular = f(require('@/assets/member/JetBrainsMono_400Regular.woff2'));
export const JetBrainsMono_700Bold = f(require('@/assets/member/JetBrainsMono_700Bold.woff2'));
