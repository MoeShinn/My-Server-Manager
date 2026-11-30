// FILE: src/main/services/content/sources/quilt.ts
import { AppException } from '../../../../shared/types';
import type { VersionEntry } from '../../../../shared/types';
import { compareMcVersion, groupOf, isReleaseVersion } from '../compare';
import { asArray, asRecord, asString } from '../json';
import { enc } from '../util';
import type { ServerSource } from './types';
import { mavenRelease } from './xml';

const META = 'https://meta.quiltmc.org/v3/versions/game';
const INSTALLER_META = 'https://maven.quiltmc.org/repository/release/org/quiltmc/quilt-installer';
const OLDEST = '1.14';

export const quiltSource: ServerSource = {
  async list(ctx) {
    const entries: VersionEntry[] = [];
    for (const item of asArray(await ctx.http.getJson(META))) {
      const rec = asRecord(item);
      const version = asString(rec.version);
      if (!version || !isReleaseVersion(version) || compareMcVersion(version, OLDEST) < 0) continue;
      entries.push({ mcVersion: version, build: null, group: groupOf(version), stable: rec.stable === true });
    }
    return entries;
  },

  async resolve(ctx) {
    const installer = mavenRelease(await ctx.http.getText(`${INSTALLER_META}/maven-metadata.xml`));
    if (!installer) throw new AppException('NOT_FOUND', 'Quilt installer version not found');
    // The installer builds the server (quilt-server-launch.jar) for the chosen Minecraft version.
    return { url: `${INSTALLER_META}/${enc(installer)}/quilt-installer-${enc(installer)}.jar` };
  }
};
