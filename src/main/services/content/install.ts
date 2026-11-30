// FILE: src/main/services/content/install.ts
// Forge, NeoForge and Quilt do not ship a ready-to-run server jar. They ship an installer that is run once
// inside the server folder. This file downloads that installer, runs it, and finds out how to start the result.
import { spawn } from 'node:child_process';
import { promises as fsp } from 'node:fs';
import path from 'node:path';
import { AppException } from '../../../shared/types';
import type { ServerSoftware } from '../../../shared/types';
import type { Logger } from '../../../shared/ipc';
import type { ServiceDeps } from '../../../shared/services';
import type { Downloader } from './download';
import type { Versions } from './versions';
import { pathExists } from './util';

export const INSTALLER_SOFTWARE: readonly ServerSoftware[] = ['forge', 'neoforge', 'quilt'];
const INSTALL_TIMEOUT_MS = 20 * 60 * 1000;
const NAMES: Partial<Record<ServerSoftware, string>> = { forge: 'Forge', neoforge: 'NeoForge', quilt: 'Quilt' };

export interface InstallRequest {
  software: ServerSoftware;
  mcVersion: string;
  build: string | null;
  folder: string;
  javaMajor: number;
  taskId: string;
}
export interface InstallResult {
  jarFile: string;
  argsFile: { windows: string; unix: string } | null;
}

export interface ServerInstaller {
  installServer(req: InstallRequest): Promise<InstallResult>;
}

function runJava(javaExe: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    let tail = '';
    const keep = (b: Buffer): void => {
      tail = (tail + b.toString('utf8')).slice(-3000);
    };
    const child = spawn(javaExe, args, { cwd, windowsHide: true });
    const timer = setTimeout(() => child.kill(), INSTALL_TIMEOUT_MS);
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    child.once('error', (e) => {
      clearTimeout(timer);
      reject(new AppException('JAVA_MISSING', e.message));
    });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new AppException('DOWNLOAD_FAILED', `Installer failed (exit code ${code ?? 'none'}). ${tail.trim().split(/\r?\n/).slice(-4).join(' | ')}`));
    });
  });
}

/** Modern Forge / NeoForge write libraries/net/<group>/<artifact>/<version>/{win,unix}_args.txt. */
async function findArgsFile(folder: string, software: 'forge' | 'neoforge'): Promise<{ windows: string; unix: string } | null> {
  const group = software === 'forge' ? 'minecraftforge' : 'neoforged';
  const artifact = software === 'forge' ? 'forge' : 'neoforge';
  const base = path.join(folder, 'libraries', 'net', group, artifact);
  let dirs: string[];
  try {
    dirs = await fsp.readdir(base);
  } catch {
    return null;
  }
  for (const v of dirs) {
    if ((await pathExists(path.join(base, v, 'win_args.txt'))) && (await pathExists(path.join(base, v, 'unix_args.txt')))) {
      const rel = `libraries/net/${group}/${artifact}/${v}`;
      return { windows: `${rel}/win_args.txt`, unix: `${rel}/unix_args.txt` };
    }
  }
  return null;
}

/** Forge 1.12 - 1.16 leave a runnable forge-<mc>-<build>[-universal].jar in the folder. */
async function findLegacyForgeJar(folder: string): Promise<string | null> {
  const files = (await fsp.readdir(folder)).filter((f) => /^forge-.+\.jar$/i.test(f) && !/installer|shim/i.test(f));
  if (files.length === 0) return null;
  return files.sort((a, b) => Number(/universal/i.test(a)) - Number(/universal/i.test(b)) || b.length - a.length)[0] as string;
}

export function createServerInstaller(deps: { downloader: Downloader; versions: Versions; ensureJava(major: number, taskId: string): Promise<string>; emit: ServiceDeps['emit']; log: Logger }): ServerInstaller {
  const { downloader, versions, ensureJava, emit, log } = deps;

  async function installServer(req: InstallRequest): Promise<InstallResult> {
    const { software, mcVersion, build, folder, javaMajor, taskId } = req;
    if (!INSTALLER_SOFTWARE.includes(software)) throw new AppException('INVALID_INPUT', `${software} has no installer`);
    const name = NAMES[software] ?? software;
    const label = `${name} ${mcVersion}`;
    const installerName = `${software}-installer.jar`;
    const installerPath = path.join(folder, installerName);

    const jar = await versions.resolveJar(software, mcVersion, build);
    await downloader.downloadFile({ url: jar.url, destPath: installerPath, taskId, label: `${label} installer`, hash: jar.hash });
    const javaExe = await ensureJava(javaMajor, taskId);

    // The installer downloads libraries and can take a few minutes: show an endless progress bar meanwhile.
    emit('download:progress', { taskId, label: `${label} (installing)`, receivedBytes: 0, totalBytes: null, state: 'running' });
    try {
      const args = software === 'quilt'
        ? ['-jar', installerName, 'install', 'server', mcVersion, '--download-server', `--install-dir=${folder}`]
        : ['-jar', installerName, '--installServer'];
      await runJava(javaExe, args, folder);
      emit('download:progress', { taskId, label: `${label} (installing)`, receivedBytes: 0, totalBytes: null, state: 'done' });
    } catch (e) {
      emit('download:progress', { taskId, label: `${label} (installing)`, receivedBytes: 0, totalBytes: null, state: 'error' });
      throw e;
    }

    let result: InstallResult | null = null;
    if (software === 'quilt') {
      if (await pathExists(path.join(folder, 'quilt-server-launch.jar'))) result = { jarFile: 'quilt-server-launch.jar', argsFile: null };
    } else {
      const argsFile = await findArgsFile(folder, software === 'forge' ? 'forge' : 'neoforge');
      if (argsFile) result = { jarFile: 'server.jar', argsFile };
      else if (software === 'forge') {
        const legacy = await findLegacyForgeJar(folder);
        if (legacy) result = { jarFile: legacy, argsFile: null };
      }
    }
    if (!result) throw new AppException('DOWNLOAD_FAILED', `${name} installer finished but no server was created`);

    // The installer and its log are not needed any more.
    for (const f of [installerName, `${installerName}.log`]) await fsp.rm(path.join(folder, f), { force: true }).catch((err) => log.warn(`Could not remove ${f}:`, err));
    return result;
  }

  return { installServer };
}
