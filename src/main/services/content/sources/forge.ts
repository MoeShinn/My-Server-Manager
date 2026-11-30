// FILE: src/main/services/content/sources/forge.ts
import { AppException } from '../../../../shared/types';
import type { VersionEntry } from '../../../../shared/types';
import { compareMcVersion, groupOf } from '../compare';
import { enc } from '../util';
import { compareBuild } from './types';
import type { ServerSource, SourceCtx } from './types';
import { mavenVersions } from './xml';

const MAVEN = 'https://maven.minecraftforge.net/net/minecraftforge/forge';
// Older Forge versions use another installer layout; 1.12.2 is the oldest we support.
const OLDEST = '1.12.2';
const ID_RE = /^(\d+\.\d+(?:\.\d+)?)-(\d+(?:\.\d+)+)$/;

interface ForgeBuild { mc: string; forge: string; }

async function fetchBuilds(ctx: SourceCtx): Promise<ForgeBuild[]> {
  const out: ForgeBuild[] = [];
  for (const id of mavenVersions(await ctx.http.getText(`${MAVEN}/maven-metadata.xml`))) {
    const m = ID_RE.exec(id);
    if (!m || compareMcVersion(m[1] as string, OLDEST) < 0) continue;
    out.push({ mc: m[1] as string, forge: m[2] as string });
  }
  return out;
}

export const forgeSource: ServerSource = {
  async list(ctx) {
    const entries: VersionEntry[] = (await fetchBuilds(ctx)).map((b) => ({ mcVersion: b.mc, build: b.forge, group: groupOf(b.mc), stable: true }));
    return entries;
  },

  async resolve(ctx, mcVersion, build) {
    const forMc = (await fetchBuilds(ctx)).filter((b) => b.mc === mcVersion);
    if (forMc.length === 0) throw new AppException('NOT_FOUND', `No Forge build for Minecraft ${mcVersion}`);
    const pick = build !== null ? forMc.find((b) => b.forge === build) : forMc.reduce((a, b) => (compareBuild(b.forge, a.forge) > 0 ? b : a));
    if (!pick) throw new AppException('NOT_FOUND', `Forge build ${build} not found`);
    const id = `${pick.mc}-${pick.forge}`;
    // This is the installer: the app runs it once to make the server.
    return { url: `${MAVEN}/${enc(id)}/forge-${enc(id)}-installer.jar` };
  }
};
