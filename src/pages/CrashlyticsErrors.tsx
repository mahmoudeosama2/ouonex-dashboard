import { Bug, PlugZap, ExternalLink } from 'lucide-react';
import { PageHeader } from '@/components/Layout';
import { EmptyState } from '@/components/EmptyState';
import { useLocale } from '@/context/LocaleContext';

/**
 * INT-16: there is no Crashlytics integration on the backend yet (no /admin/crashlytics
 * endpoints). Previously this page rendered hard-coded seed errors that looked real.
 * It now shows an honest "not connected" state until a real data source exists.
 */
export function CrashlyticsErrors() {
  const { t } = useLocale();

  return (
    <div>
      <PageHeader
        title={t('sys.cr_title')}
        description={t('sys.cr_desc')}
        icon={<Bug className="w-5 h-5" />}
      />
      <div className="card">
        <EmptyState
          icon={<PlugZap className="w-5 h-5" />}
          title={t('sys.cr_not_connected')}
          message={t('sys.cr_not_connected_msg')}
          action={
            <a
              href="https://console.firebase.google.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center gap-2 text-xs"
            >
              {t('sys.cr_open_console')}
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          }
        />
      </div>
    </div>
  );
}
