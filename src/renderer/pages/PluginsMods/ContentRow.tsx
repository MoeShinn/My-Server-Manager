// FILE: src/renderer/pages/PluginsMods/ContentRow.tsx
import { useEffect, useState } from 'react';
import { Download, Power, PowerOff, Trash2 } from 'lucide-react';
import { Badge, Box, Button, ProgressBar } from '@/components/ui';
import { useT } from '@/i18n';
import type { ContentItem } from '@shared/types';
import { authorColor } from './colors';
import { DEFAULT_CONTENT_ICON } from './defaultIcon';

export const MAX_DESC_CHARS = 120;

export function shortDescription(text: string): string {
  return text.length > MAX_DESC_CHARS ? `${text.slice(0, MAX_DESC_CHARS - 3)}...` : text;
}

interface Props {
  item: ContentItem;
  busy: 'install' | 'remove' | 'toggle' | null;
  /** 0-100, or null when the size is unknown. Only used while installing. */
  progress: number | null;
  onInstall(item: ContentItem): void;
  onRemove(item: ContentItem): void;
  /** Switch the plugin/mod off (x.jar -> x.jar.disable) or back on. */
  onToggle(item: ContentItem): void;
}

export default function ContentRow({ item, busy, progress, onInstall, onRemove, onToggle }: Props) {
  const t = useT();
  const [iconFailed, setIconFailed] = useState(false);
  // A new icon address (for example after the list is refreshed) deserves a new try.
  useEffect(() => setIconFailed(false), [item.iconUrl]);
  const hasOwnIcon = item.iconUrl !== null && item.iconUrl !== '' && !iconFailed;
  const iconSrc = hasOwnIcon ? (item.iconUrl as string) : DEFAULT_CONTENT_ICON;

  return (
    <Box>
      <div className={`flex items-center gap-3 ${item.disabled ? 'opacity-60' : ''}`}>
        <img
          src={iconSrc}
          alt=""
          draggable={false}
          loading="lazy"
          className="h-12 w-12 shrink-0 rounded-lg object-cover"
          onError={() => {
            if (hasOwnIcon) setIconFailed(true);
          }}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate font-semibold text-[var(--text)]">{item.title}</span>
            {item.disabled && <Badge color="warning">{t('plugins.disabled')}</Badge>}
          </div>
          {item.description !== '' && (
            <div className="text-sm text-[var(--muted)]">{shortDescription(item.description)}</div>
          )}
          {item.author !== '' && (
            <div className="truncate text-xs font-medium" style={{ color: authorColor(item.author) }}>
              {item.author}
            </div>
          )}
          {busy === 'install' && (
            <div className="mt-2">
              <ProgressBar value={progress} />
            </div>
          )}
        </div>

        <div className="shrink-0">
          {item.installed ? (
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={busy === 'toggle'}
                disabled={busy !== null || item.installedFile === null}
                icon={item.disabled ? <Power size={16} /> : <PowerOff size={16} />}
                onClick={() => onToggle(item)}
              >
                {item.disabled ? t('plugins.enable') : t('plugins.disable')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                loading={busy === 'remove'}
                disabled={busy !== null || item.installedFile === null}
                icon={<Trash2 size={16} />}
                onClick={() => onRemove(item)}
              >
                {busy === 'remove' ? t('plugins.removing') : t('plugins.remove')}
              </Button>
            </div>
          ) : (
            <Button
              variant="primary"
              size="sm"
              loading={busy === 'install'}
              disabled={busy !== null}
              icon={<Download size={16} />}
              title={busy === 'install' ? t('plugins.installing') : t('plugins.install')}
              aria-label={busy === 'install' ? t('plugins.installing') : t('plugins.install')}
              onClick={() => onInstall(item)}
            />
          )}
        </div>
      </div>
    </Box>
  );
}
