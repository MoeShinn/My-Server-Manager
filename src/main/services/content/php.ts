// FILE: src/main/services/content/php.ts
// PocketMine-MP runs on PHP. The official prebuilt PHP for PocketMine is downloaded once and shared by all PocketMine servers.
import { randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, statSync, promises as fsp } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import extractZip from 'extract-zip';
import { AppException } from '../../../shared/types';
import type { AppPaths } from '../../../shared/types';
import type { Logger } from '../../../shared/ipc';
import type { Downloader } from './download';
import type { Http } from './http';
import { asArray, asRecord, asString } from './json';
import { pathExists, rmRetry } from './util';

const execFileAsync = promisify(execFile);
const PHP_EXE = process.platform === 'win32' ? 'php.exe' : 'php';
// "php-8.3-latest" is the release tag that always holds the newest PHP 8.3 build for PocketMine-MP 5.
const PHP_TAG = 'php-8.3-latest';
const RELEASE_API = `https://api.github.com/repos/pmmp/PHP-Binaries/releases/tags/${PHP_TAG}`;

export interface PhpManager {
  getPhpExecutable(): string | null;
  ensurePhp(taskId: string): Promise<string>;
}

/** Looks for the php executable below dir (a few levels deep). */
function findPhpSync(dir: string, depth: number): string | null {
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return null;
  }
  for (const n of names) {
    const p = path.join(dir, n);
    if (n === PHP_EXE) {
      try {
        if (statSync(p).isFile()) return p;
      } catch { /* keep looking */ }
    }
  }
  if (depth <= 0) return null;
  for (const n of names) {
    const p = path.join(dir, n);
    try {
      if (!statSync(p).isDirectory()) continue;
    } catch { continue; }
    const found = findPhpSync(p, depth - 1);
    if (found) return found;
  }
  return null;
}

export function createPhpManager(deps: { paths: AppPaths; http: Http; downloader: Downloader; log: Logger }): PhpManager {
  const { paths, http, downloader, log } = deps;
  const phpDir = path.join(path.dirname(paths.javaDir), 'php');
  let running: Promise<void> | null = null;

  function getPhpExecutable(): string | null {
    if (!existsSync(phpDir)) return null;
    return findPhpSync(phpDir, 4);
  }

  async function doInstall(taskId: string): Promise<void> {
    const release = asRecord(await http.getJson(RELEASE_API));
    const wanted = process.platform === 'win32' ? /Windows-x64-PM5\.zip$/i : process.platform === 'linux' ? /Linux-x86_64-PM5\.tar\.gz$/i : null;
    if (!wanted) throw new AppException('NOT_FOUND', 'PHP for PocketMine-MP is only available on Windows and Linux');
    const asset = asArray(release.assets).map(asRecord).find((a) => wanted.test(asString(a.name) ?? ''));
    const url = asset ? asString(asset.browser_download_url) : null;
    if (!asset || !url) throw new AppException('NOT_FOUND', 'No PHP package for this system');
    const digest = asString(asset.digest);

    const tmpRoot = path.join(paths.cacheDir, `php-${randomBytes(4).toString('hex')}`);
    const archive = path.join(tmpRoot, process.platform === 'win32' ? 'php.zip' : 'php.tar.gz');
    const extractDir = path.join(tmpRoot, 'x');
    try {
      await fsp.mkdir(extractDir, { recursive: true });
      await downloader.downloadFile({ url, destPath: archive, taskId, label: 'PHP (PocketMine-MP)', hash: digest && digest.startsWith('sha256:') ? { algo: 'sha256', value: digest.slice(7) } : undefined });
      try {
        if (process.platform === 'win32') await extractZip(archive, { dir: extractDir });
        else await execFileAsync('tar', ['-xzf', archive, '-C', extractDir], { windowsHide: true });
      } catch (e) {
        log.error('Could not extract PHP:', e);
        throw new AppException('DOWNLOAD_FAILED', 'Could not extract PHP');
      }
      if (!findPhpSync(extractDir, 4)) throw new AppException('DOWNLOAD_FAILED', `The PHP package has no ${PHP_EXE}`);
      await rmRetry(phpDir);
      await fsp.mkdir(path.dirname(phpDir), { recursive: true });
      try {
        await fsp.rename(extractDir, phpDir);
      } catch {
        await fsp.cp(extractDir, phpDir, { recursive: true });
      }
      if (!getPhpExecutable()) throw new AppException('DOWNLOAD_FAILED', 'PHP install is incomplete');
    } finally {
      await rmRetry(tmpRoot).catch(() => log.warn(`Could not clean temp folder ${tmpRoot}`));
    }
  }

  async function ensurePhp(taskId: string): Promise<string> {
    const have = getPhpExecutable();
    if (have) return have;
    if (!running) running = doInstall(taskId).finally(() => { running = null; });
    await running;
    const exe = getPhpExecutable();
    if (!exe || !(await pathExists(exe))) throw new AppException('DOWNLOAD_FAILED', 'PHP install is incomplete');
    return exe;
  }

  return { getPhpExecutable, ensurePhp };
}
