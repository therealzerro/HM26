/**
 * Member web build only: page-level CSS a React Native style cannot express.
 *
 * 1.7 (Ledger 2026-12-15 4:26 PM) — every control takes a tap on at least 44 x 44 px. Most controls are the classic
 *     app's own parts, drawn smaller than that (a 21 px chip, a 32 px back arrow). Their drawn size stays as the
 *     app's; the area that takes the tap is widened to 44 px by an unseen box centred on the control. The box sits
 *     BEHIND the control's own content, so a button inside a tappable card still takes its own tap.
 *     Typed fields cannot carry such a box, so they are given the real height.
 * P0.3 (Ledger 4:49 PM) — with no animation package, nothing here moves for a member who asked for reduced motion.
 */
export const MEMBER_WEB_CSS = `
[role="button"]:not([dir]),[role="tab"]:not([dir]),[role="link"]:not([dir]),[role="radio"]:not([dir]),[role="switch"]:not([dir]),[role="checkbox"]:not([dir]){isolation:isolate}
[role="button"]:not([dir])::after,[role="tab"]:not([dir])::after,[role="link"]:not([dir])::after,[role="radio"]:not([dir])::after,[role="switch"]:not([dir])::after,[role="checkbox"]:not([dir])::after{
  content:"";position:absolute;left:50%;top:50%;width:100%;height:100%;min-width:44px;min-height:44px;transform:translate(-50%,-50%);z-index:-1;
}
input,select,textarea{min-height:44px}
@keyframes hm-bolt{0%,100%{opacity:.35;transform:scale(.92)}50%{opacity:1;transform:scale(1.06)}}
[data-hm="bolt"]{animation:hm-bolt 1.1s ease-in-out infinite}
@keyframes hm-press{0%{opacity:0;transform:scale(1.6)}70%{opacity:1;transform:scale(.94)}100%{opacity:1;transform:scale(1)}}
[data-hm="press"]{animation:hm-press .32s cubic-bezier(.2,.9,.3,1.2) both}
@media (prefers-reduced-motion: reduce){*,*::before,*::after{animation-duration:0.01ms !important;animation-iteration-count:1 !important;transition-duration:0.01ms !important;scroll-behavior:auto !important}}
`;

let done = false;
/** Adds the rules once. Does nothing outside a browser. */
export function installMemberWebCss(): void {
  if (done || typeof document === 'undefined') return;
  done = true;
  const el = document.createElement('style');
  el.setAttribute('data-member', 'css');
  el.textContent = MEMBER_WEB_CSS;
  document.head.appendChild(el);
}
