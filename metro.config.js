const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Exclude the HITMASTER5-main subfolder — it has its own package.json and
// node_modules which confuses Metro's module resolver and causes bundle failures.
config.resolver.blockList = [
  new RegExp(`^${path.resolve(__dirname, 'HITMASTER5-main').replace(/\\/g, '\\\\')}[\\/\\\\].*`),
];

// MKT-108 M5 — the member web build (EXPO_PUBLIC_WEB_MEMBER=1).
// Left out of it: every operator route, and every classic app screen (they read the
// tables directly and carry the old lock). The member screens live in app/(member)/,
// which is left out of every OTHER build. A path ending in "/" is a whole folder.
// The lists mirror lib/webMember.ts (a test holds the two together).
const MEMBER_BUILD_EXCLUDED_ROUTES = [
  'app/(tabs)/',
  'app/brief-capture.tsx', 'app/admin-image-export.tsx', 'app/zk30-import.tsx',
  'app/coming-soon.tsx', 'app/paywall.tsx',
  'app/track-record.tsx', 'app/replay.tsx', 'app/pattern-explorer.tsx', 'app/my-account.tsx',
];
const MEMBER_ONLY_ROUTES = ['app/(member)/'];
// Shared loaders that read tables directly: resolved to an empty stand-in in the member build.
const MEMBER_BUILD_STUBBED = ['hooks/useSnapshot.tsx', 'hooks/useCoverage.tsx', 'hooks/useDataIngestion.tsx'];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const block = f => config.resolver.blockList.push(new RegExp(`^${esc(path.resolve(__dirname, f))}${f.endsWith('/') ? '[\\/\\\\].*' : ''}$`));
if (process.env.EXPO_PUBLIC_WEB_MEMBER !== '1') {
  MEMBER_ONLY_ROUTES.forEach(block);
} else {
  MEMBER_BUILD_EXCLUDED_ROUTES.forEach(block);
  const adminDir = path.resolve(__dirname, 'components/admin') + path.sep;
  const noAdmin = path.resolve(__dirname, 'components/member/NoAdmin.tsx');
  const noData = path.resolve(__dirname, 'components/member/NoData.tsx');
  const stubbed = new Set(MEMBER_BUILD_STUBBED.map(f => path.resolve(__dirname, f)));
  const prev = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    const r = (prev ?? context.resolveRequest)(context, moduleName, platform);
    if (!r || r.type !== 'sourceFile') return r;
    if (r.filePath.startsWith(adminDir)) return { type: 'sourceFile', filePath: noAdmin };
    if (stubbed.has(r.filePath)) return { type: 'sourceFile', filePath: noData };
    return r;
  };
}
module.exports = config;
