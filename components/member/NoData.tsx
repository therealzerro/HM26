/**
 * MKT-108 M5 — stands in for the app's shared data loaders in the member web build.
 * metro.config.js resolves hooks/useSnapshot, hooks/useCoverage and
 * hooks/useDataIngestion to this file when EXPO_PUBLIC_WEB_MEMBER=1, so the
 * member build has no code that reads the board, record or result tables
 * directly: member screens read through lib/memberData.ts only.
 */
import React from 'react';
const Pass = ({ children }: { children: React.ReactNode }) => <>{children}</>;
export const SnapshotProvider = Pass, CoverageProvider = Pass, DataIngestionProvider = Pass;
const none = (name: string) => (): never => { throw new Error(`${name} is not available in the member build`); };
export const useSnapshot = none('useSnapshot'), useCoverage = none('useCoverage'), useDataIngestion = none('useDataIngestion');
