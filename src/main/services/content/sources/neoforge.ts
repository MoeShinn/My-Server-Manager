// FILE: src/main/services/content/sources/neoforge.ts
import { AppException } from '../../../../shared/types';
import type { VersionEntry } from '../../../../shared/types';
import { compareMcVersion, groupOf } from '../compare';
import { enc } from '../util';
import { compareBuild } from './types';
import type { ServerSource, SourceCtx } from './types';
import { mavenVersions } from './xml';

const MAVEN = 'https://maven.neoforged.net/releases/net/neoforged/neoforge';
// NeoForge only exists for Minecraft 1.20.2 and newer.
const OLDEST = '1.20.2';

interface NeoBuild { mc: string; version: string; stable: boolean; }

/**
 * NeoForge numbers follow the game: 21.4.100 -> Minecraft 1.21.4, 21.0.5 -> 1.21, 20.4.237 -> 1.20.4.
 * Minecraft 26.x and newer: 26.1.0.5 -> 26.1.
 */
export function neoForgeToMc(version: string): string | null {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:\.\d+)?(-.+)?$/.exec(version);
  if (!m) return null;
  const major = Number(m[1]);
  const minor = Number(m[2]);
  const patch = Number(m[3]);
  if (major >= 26) return patch > 0 ? `${major}.${minor}.${patch}` : `${major}.${minor}`;
  if (major < 20) return null;
  return minor === 0 ? `1.${major}` : `1.${major}.${minor}`;
}

async function fetchBuilds(ctx: SourceCtx): Promise<NeoBuild[]> {
  const out: NeoBuild[] = [];
  for (const version of mavenVersions(await ctx.http.getText(`${MAVEN}/maven-metadata.xml`))) {
    const mc = neoForgeToMc(version);
    if (!mc || compareMcVersion(mc, OLDEST) < 0) continue;
    out.push({ mc, version, stable: !/-(alpha|beta|rc|snapshot)/i.test(version) });
  }
  return out;
}

export const neoForgeSource: ServerSource = {
  async list(ctx) {
    const entries: VersionEntry[] = (await fetchBuilds(ctx)).map((b) => ({ mcVersion: b.mc, build: b.version, group: groupOf(b.mc), stable: b.stable }));
    return entries;
  },

  async resolve(ctx, mcVersion, build) {
    const forMc = (await fetchBuilds(ctx)).filter((b) => b.mc === mcVersion);
    if (forMc.length === 0) throw new AppException('NOT_FOUND', `No NeoForge build for Minecraft ${mcVersion}`);
    let pick = forMc.find((b) => b.version === build);
    if (build === null) {
      const stable = forMc.filter((b) => b.stable);
      const pool = stable.length > 0 ? stable : forMc;
      pick = pool.reduce((a, b) => (compareBuild(b.version, a.version) > 0 ? b : a));
    }
    if (!pick) throw new AppException('NOT_FOUND', `NeoForge build ${build} not found`);
    return { url: `${MAVEN}/${enc(pick.version)}/neoforge-${enc(pick.version)}-installer.jar` };
  }
};
