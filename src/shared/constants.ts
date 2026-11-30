// FILE: src/shared/constants.ts
import type { ServerSoftware, ModKind } from './types';
export const DEFAULT_PORT = 25565;
export const BEDROCK_PORT = 19132; // PocketMine-MP default (UDP)
export const DEFAULT_RAM_MB = 2048;
export const DEFAULT_STORAGE_LIMIT_MB = 10240;
export const STOP_TIMEOUT_MS = 60000;
export const CONSOLE_MAX_LINES = 3000;
export const SERVER_META_DIR = '.mcmanager';
export const MOD_KIND_BY_SOFTWARE: Record<ServerSoftware, ModKind> = { vanilla: 'none', paper: 'plugin', purpur: 'plugin', folia: 'plugin', leaf: 'plugin', velocity: 'plugin', fabric: 'mod', forge: 'mod', neoforge: 'mod', quilt: 'mod', pocketmine: 'none', custom: 'plugin' };
// Methods that exist on a *Service object but must NOT be exposed to the renderer.
export const INTERNAL_METHODS = ['getServerFolder', 'stopAllSequential', 'runningServerIds', 'recoverOrphans', 'startAutoStartServers', 'getDataJson', 'getJavaExecutable', 'ensureJava', 'downloadServerJar', 'installServer', 'getPhpExecutable', 'ensurePhp', 'shutdown'] as const;

// Languages shipped inside the installer. Every other language must be downloaded from the language list.
// Keep this in sync with the `language` filter in electron-builder.config.cjs.
export const BUNDLED_LANGUAGES = ['en', 'vi-en'] as const;
