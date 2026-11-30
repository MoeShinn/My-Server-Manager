// FILE: src/main/services/content/sources/pocketmine.ts
import { AppException } from '../../../../shared/types';
import type { VersionEntry } from '../../../../shared/types';
import { groupOf } from '../compare';
import { asArray, asRecord, asString } from '../json';
import type { ServerSource, SourceCtx } from './types';
import { compareBuild } from './types';

const RELEASES = 'https://api.github.com/repos/pmmp/PocketMine-MP/releases?per_page=100';

interface PmRelease { version: string; url: string; sha256: string | null; stable: boolean; }

async function fetchReleases(ctx: SourceCtx): Promise<PmRelease[]> {
  const out: PmRelease[] = [];
  for (const item of asArray(await ctx.http.getJson(RELEASES))) {
    const rec = asRecord(item);
    if (rec.draft === true) continue;
    const version = (asString(rec.tag_name) ?? '').replace(/^v/i, '');
    if (!/^\d+(\.\d+)+$/.test(version)) continue;
    const asset = asArray(rec.assets).map(asRecord).find((a) => asString(a.name) === 'PocketMine-MP.phar');
    const url = asset ? asString(asset.browser_download_url) : null;
    if (!url) continue;
    const digest = asset ? asString(asset.digest) : null;
    out.push({ version, url, sha256: digest && digest.startsWith('sha256:') ? digest.slice(7) : null, stable: rec.prerelease !== true });
  }
  return out;
}

/** PocketMine-MP (Bedrock). The "version" here is the PocketMine-MP release, not a Minecraft Java version. */
export const pocketMineSource: ServerSource = {
  async list(ctx) {
    const entries: VersionEntry[] = (await fetchReleases(ctx)).map((r) => ({ mcVersion: r.version, build: null, group: groupOf(r.version), stable: r.stable }));
    return entries;
  },

  async resolve(ctx, mcVersion) {
    const all = await fetchReleases(ctx);
    const pick = all.find((r) => r.version === mcVersion) ?? (mcVersion === '' ? all.filter((r) => r.stable).sort((a, b) => compareBuild(b.version, a.version))[0] : undefined);
    if (!pick) throw new AppException('NOT_FOUND', `PocketMine-MP ${mcVersion} not found`);
    return { url: pick.url, hash: pick.sha256 ? { algo: 'sha256', value: pick.sha256 } : undefined };
  }
};
