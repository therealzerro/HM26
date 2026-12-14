const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Exclude the HITMASTER5-main subfolder — it has its own package.json and
// node_modules which confuses Metro's module resolver and causes bundle failures.
config.resolver.blockList = [
  new RegExp(`^${path.resolve(__dirname, 'HITMASTER5-main').replace(/\\/g, '\\\\')}[\\/\\\\].*`),
];

// MKT-108 M5 — the member web build (EXPO_PUBLIC_WEB_MEMBER=1) leaves the operator
// routes out of the bundle entirely. The list mirrors MEMBER_BUILD_EXCLUDED_ROUTES in
// lib/webMember.ts (a test holds the two together).
const MEMBER_BUILD_EXCLUDED_ROUTES = [
  'app/(tabs)/admin.tsx', 'app/(tabs)/admin-imports.tsx', 'app/(tabs)/intelligence.tsx', 'app/(tabs)/coverage.tsx', 'app/(tabs)/zk30.tsx',
  'app/brief-capture.tsx', 'app/admin-image-export.tsx', 'app/zk30-import.tsx',
  'app/coming-soon.tsx', 'app/paywall.tsx',
];
if (process.env.EXPO_PUBLIC_WEB_MEMBER === '1') {
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const f of MEMBER_BUILD_EXCLUDED_ROUTES) config.resolver.blockList.push(new RegExp(`^${esc(path.resolve(__dirname, f))}$`));
  // Operator components: any import of components/admin/* resolves to an empty stand-in.
  const adminDir = path.resolve(__dirname, 'components/admin') + path.sep;
  const stub = path.resolve(__dirname, 'components/member/NoAdmin.tsx');
  const prev = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const r = (prev ?? context.resolveRequest)(context, moduleName, platform);
    return r && r.type === 'sourceFile' && r.filePath.startsWith(adminDir) ? { type: 'sourceFile', filePath: stub } : r;
  };
}
module.exports = config;
