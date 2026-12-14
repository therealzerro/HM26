/**
 * MKT-108 M5 — stands in for operator components in the member web build.
 * metro.config.js resolves every import of components/admin/* to this file
 * when EXPO_PUBLIC_WEB_MEMBER=1, so no operator screen code reaches a member.
 * Add a name here only for an operator component a member screen imports.
 */
export const PostingAlertBanner = (): null => null;
