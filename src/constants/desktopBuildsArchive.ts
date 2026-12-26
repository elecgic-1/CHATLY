export interface HistoricalDesktopBuild {
  formatCode: string;
  version: string;
  publishedAtMs: number;
}

// Verified historical Chatly Desktop builds from GitHub Releases, commit history,
// and legacy update records so every version group restores intact after migration.
export const HISTORICAL_DESKTOP_BUILDS: ReadonlyArray<HistoricalDesktopBuild> = [
  // v26.12.3
  { formatCode: '26120.34385', version: '26.12.3', publishedAtMs: Date.parse('2026-12-24T14:01:03Z') },

  // v26.12.2
  { formatCode: '26120.98377', version: '26.12.2', publishedAtMs: Date.parse('2026-12-24T08:35:16Z') },
  { formatCode: '26120.24114', version: '26.12.2', publishedAtMs: Date.parse('2026-12-23T11:06:20Z') },
  { formatCode: '26120.70030', version: '26.12.2', publishedAtMs: Date.parse('2026-12-23T04:03:04Z') },
  { formatCode: '26120.37460', version: '26.12.2', publishedAtMs: Date.parse('2026-12-23T00:34:35Z') },
  { formatCode: '26120.48239', version: '26.12.2', publishedAtMs: Date.parse('2026-12-23T00:22:24Z') },
  { formatCode: '26120.71425', version: '26.12.2', publishedAtMs: Date.parse('2026-12-23T00:19:56Z') },
  { formatCode: '26120.74161', version: '26.12.2', publishedAtMs: Date.parse('2026-12-22T11:06:28Z') },
  { formatCode: '26120.77204', version: '26.12.2', publishedAtMs: Date.parse('2026-12-22T11:02:06Z') },
  { formatCode: '26120.85318', version: '26.12.2', publishedAtMs: Date.parse('2026-12-22T04:22:00Z') },
  { formatCode: '26120.97788', version: '26.12.2', publishedAtMs: Date.parse('2026-12-22T04:12:31Z') },

  // v26.12.1
  { formatCode: '26120.96564', version: '26.12.1', publishedAtMs: Date.parse('2026-12-22T03:40:45Z') },
  { formatCode: '26120.70558', version: '26.12.1', publishedAtMs: Date.parse('2026-12-22T02:22:05Z') },
  { formatCode: '26120.53088', version: '26.12.1', publishedAtMs: Date.parse('2026-12-22T02:13:56Z') },
  { formatCode: 'CHLY-26121-70CD232B', version: '26.12.1', publishedAtMs: Date.parse('2026-12-21T11:43:34Z') },
  { formatCode: 'CHLY-26121-45741A25', version: '26.12.1', publishedAtMs: Date.parse('2026-12-21T11:30:00Z') },
  { formatCode: 'CHLY-26121-318A1243', version: '26.12.1', publishedAtMs: Date.parse('2026-12-21T11:00:00Z') },

  // v1.0.6
  { formatCode: 'CHLY-106-5BAEC499', version: '1.0.6', publishedAtMs: Date.parse('2026-12-20T13:04:32Z') },
  { formatCode: 'CHLY-106-1682296B', version: '1.0.6', publishedAtMs: Date.parse('2026-12-20T11:30:00Z') },
  { formatCode: 'CHLY-106-E74D5649', version: '1.0.6', publishedAtMs: Date.parse('2026-12-20T10:43:53Z') },
];

const ARCHIVE_BY_CODE = new Map<string, HistoricalDesktopBuild>(
  HISTORICAL_DESKTOP_BUILDS.map((item) => [item.formatCode.toLowerCase(), item])
);

export function inferVersionFromBuildCode(rawCode: string): string {
  const clean = String(rawCode || '').trim();
  if (!clean) return '';

  const exact = ARCHIVE_BY_CODE.get(clean.toLowerCase());
  if (exact) return exact.version;

  // CHLY-v26.12.1-XXXX or CHLY-26.12.1-XXXX
  const dottedChly = clean.match(/^CHLY-v?(\d+\.\d+\.\d+)-/i);
  if (dottedChly?.[1]) return dottedChly[1];

  // CHLY-26121-XXXX -> 26.12.1 (YY + MM + patch)
  const calverChly = clean.match(/^CHLY-(2\d)(0[1-9]|1[0-2])(\d+)-/i);
  if (calverChly) {
    return `${Number(calverChly[1])}.${Number(calverChly[2])}.${Number(calverChly[3])}`;
  }

  // CHLY-106-XXXX -> 1.0.6
  const semver3Chly = clean.match(/^CHLY-(\d)(\d)(\d)-/i);
  if (semver3Chly) {
    return `${Number(semver3Chly[1])}.${Number(semver3Chly[2])}.${Number(semver3Chly[3])}`;
  }

  return '';
}

export function getHistoricalTimestampMs(rawCode: string): number {
  const clean = String(rawCode || '').trim().toLowerCase();
  return ARCHIVE_BY_CODE.get(clean)?.publishedAtMs || 0;
}
