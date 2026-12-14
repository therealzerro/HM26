// Single icons imported by file, so the member web build carries only the icons it draws
// (the package's main entry pulls in every icon: about 1.9 MB of script).
declare module 'lucide-react-native/dist/esm/icons/*' {
  import type { ComponentType } from 'react';
  const Icon: ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
  export default Icon;
}
