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
  'app/track-record.tsx', 'app/number.tsx', 'app/draws.tsx', 'app/replay.tsx', 'app/pattern-explorer.tsx', 'app/my-account.tsx',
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
  // P0.4: operator files. The member bundle must hold none of them, whatever strings they carry.
  // One has a member stand-in (asked for by lib/edgeFnAuth.ts); any other one reaching the bundle FAILS the build.
  const noOperator = path.resolve(__dirname, 'components/member/NoOperator.ts');
  const operatorClient = path.resolve(__dirname, 'lib/subscriberAdminClient.ts');
  // The shared number card's record-table read: the member build reads only through lib/memberData.ts.
  const bandRates = path.resolve(__dirname, 'hooks/useEnergyBandHitRates.tsx');
  const noBandRates = path.resolve(__dirname, 'components/member/NoBandRates.ts');
  const OPERATOR_FILES = ['lib/supabase.ts', 'lib/edgeFnAuth.ts', 'lib/adminOps.ts', 'lib/proAdmin.ts', 'lib/sitePublish.ts', 'lib/reelRun.ts', 'lib/marketingReels.ts', 'lib/hitDetection.ts', 'lib/rebuildTrigger.ts',
    'lib/backfillIntelHits.ts', 'lib/heldResults.ts', 'lib/heldResultsClient.ts', 'lib/engineCore.ts', 'lib/parseLedger.ts'].map(f => path.resolve(__dirname, f));
  const OPERATOR_DIRS = ['lib/social', 'engines', 'scripts', 'supabase', 'console'].map(d => path.resolve(__dirname, d) + path.sep);
  // P0.1: the member bundle takes its six font weights as subset WOFF2 from lib/memberFonts.ts.
  const memberFonts = path.resolve(__dirname, 'lib/memberFonts.ts');
  for (const ext of ['woff2', 'webp']) if (!config.resolver.assetExts.includes(ext)) config.resolver.assetExts.push(ext);
  const prev = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    // P0.3 (APPROVED, Ledger 2026-12-15 4:49 PM): the member WEB build carries no animation or gesture package.
    // The phone apps and the reel rig are other builds and keep them. MEMBER_KEEP_MOTION=1 builds with them, to compare.
    if (process.env.MEMBER_KEEP_MOTION !== '1' && /^(react-native-gesture-handler|react-native-reanimated|react-native-worklets)(\/|$)/.test(moduleName)) return { type: 'sourceFile', filePath: path.resolve(__dirname, 'lib/memberNoMotion.tsx') };
    if (moduleName === '@expo-google-fonts/inter' || moduleName === '@expo-google-fonts/jetbrains-mono') return { type: 'sourceFile', filePath: memberFonts };
    // SPEED-01 step C: the browser draws svg itself, no member screen uses a long list, and only default tints ask for `color`.
    // MEMBER_KEEP_PARTS=1 builds with the full packages, to compare.
    if (process.env.MEMBER_KEEP_PARTS !== '1') {
      if (moduleName === 'react-native-svg') return { type: 'sourceFile', filePath: path.resolve(__dirname, 'lib/memberSvg.tsx') };
      if (moduleName === 'color') return { type: 'sourceFile', filePath: path.resolve(__dirname, 'lib/memberColor.ts') };
    }
    const r = (prev ?? context.resolveRequest)(context, moduleName, platform);
    if (!r || r.type !== 'sourceFile') return r;
    if (r.filePath.startsWith(adminDir)) return { type: 'sourceFile', filePath: noAdmin };
    if (r.filePath === operatorClient) return { type: 'sourceFile', filePath: noOperator };
    if (r.filePath === bandRates) return { type: 'sourceFile', filePath: noBandRates };
    if (OPERATOR_FILES.includes(r.filePath) || OPERATOR_DIRS.some(d => r.filePath.startsWith(d))) {
      throw new Error(`MEMBER BUILD STOPPED: operator file ${path.relative(__dirname, r.filePath)} was imported by ${path.relative(__dirname, context.originModulePath)}. No operator file may reach the member bundle.`);
    }
    if (process.env.MEMBER_KEEP_PARTS !== '1' && /react-native-web\/dist\/vendor\/react-native\/(FlatList|SectionList|VirtualizedList)\/index\.js$/.test(r.filePath)) return { type: 'sourceFile', filePath: path.resolve(__dirname, 'lib/memberNoList.tsx') };
    if (stubbed.has(r.filePath)) return { type: 'sourceFile', filePath: noData };
    return r;
  };
}
module.exports = config;
