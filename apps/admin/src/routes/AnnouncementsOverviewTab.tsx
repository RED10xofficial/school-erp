import {
  ArrowRight,
  Bus,
  CalendarDays,
  ChevronRight,
  GraduationCap,
  Megaphone,
  Shirt,
  UserRound,
  Users,
  UsersRound,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '../components/Badge';
import { Button } from '../components/Button';
import { PageEmpty, PageSurface } from '../components/PageLayout';
import type { AdminAnnouncementSummary } from '../lib/announcements-api';
import {
  audienceScopeLabel,
  formatAnnouncementWhen,
  type AnnounceComposePreset,
  type AnnouncementDashboardStats,
} from '../lib/announcements-display';
import { cn } from '@/lib/utils';
import type { ClassWithDivisions, StudentAdmin, Teacher } from '../lib/roster-api';

type AnnouncementsOverviewTabProps = {
  loading: boolean;
  stats: AnnouncementDashboardStats;
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  teachers: Teacher[];
  onCompose: (preset?: AnnounceComposePreset) => void;
  onViewHistory: () => void;
};

type QuickSendItem = {
  id: string;
  icon: LucideIcon;
  titleKey: string;
  descKey: string;
  preset: AnnounceComposePreset;
};

type TemplateItem = {
  id: string;
  icon: LucideIcon;
  titleKey: string;
  preset: TemplatePreset;
};

type TemplatePreset = AnnounceComposePreset & {
  titleKey?: string;
  bodyKey?: string;
};

const QUICK_SEND: QuickSendItem[] = [
  {
    id: 'school',
    icon: Megaphone,
    titleKey: 'admin.announce.dashboard.quickSend.school',
    descKey: 'admin.announce.dashboard.quickSend.schoolDesc',
    preset: { audience: 'school' },
  },
  {
    id: 'class',
    icon: GraduationCap,
    titleKey: 'admin.announce.dashboard.quickSend.class',
    descKey: 'admin.announce.dashboard.quickSend.classDesc',
    preset: { audience: 'class' },
  },
  {
    id: 'student',
    icon: UserRound,
    titleKey: 'admin.announce.dashboard.quickSend.student',
    descKey: 'admin.announce.dashboard.quickSend.studentDesc',
    preset: { audience: 'student' },
  },
  {
    id: 'teachers',
    icon: UsersRound,
    titleKey: 'admin.announce.dashboard.quickSend.teachers',
    descKey: 'admin.announce.dashboard.quickSend.teachersDesc',
    preset: { audience: 'all_teachers' },
  },
];

const TEMPLATES: TemplateItem[] = [
  {
    id: 'holiday',
    icon: CalendarDays,
    titleKey: 'admin.announce.dashboard.templates.holiday',
    preset: {
      audience: 'school',
      titleKey: 'admin.announce.dashboard.templates.holidayTitle',
      bodyKey: 'admin.announce.dashboard.templates.holidayBody',
    },
  },
  {
    id: 'pta',
    icon: Users,
    titleKey: 'admin.announce.dashboard.templates.pta',
    preset: {
      audience: 'school',
      titleKey: 'admin.announce.dashboard.templates.ptaTitle',
      bodyKey: 'admin.announce.dashboard.templates.ptaBody',
    },
  },
  {
    id: 'exam',
    icon: GraduationCap,
    titleKey: 'admin.announce.dashboard.templates.exam',
    preset: {
      audience: 'class',
      titleKey: 'admin.announce.dashboard.templates.examTitle',
      bodyKey: 'admin.announce.dashboard.templates.examBody',
    },
  },
  {
    id: 'uniform',
    icon: Shirt,
    titleKey: 'admin.announce.dashboard.templates.uniform',
    preset: {
      audience: 'school',
      titleKey: 'admin.announce.dashboard.templates.uniformTitle',
      bodyKey: 'admin.announce.dashboard.templates.uniformBody',
    },
  },
  {
    id: 'transport',
    icon: Bus,
    titleKey: 'admin.announce.dashboard.templates.transport',
    preset: {
      audience: 'school',
      titleKey: 'admin.announce.dashboard.templates.transportTitle',
      bodyKey: 'admin.announce.dashboard.templates.transportBody',
    },
  },
];

const STAT_KEYS = [
  'admin.announce.dashboard.stats.total',
  'admin.announce.dashboard.stats.thisMonth',
  'admin.announce.dashboard.stats.schoolWide',
  'admin.announce.dashboard.stats.targeted',
] as const;

function presetFromTemplate(
  template: TemplatePreset,
  t: (key: string) => string,
): AnnounceComposePreset {
  return {
    audience: template.audience,
    title: template.titleKey ? t(template.titleKey) : template.title,
    body: template.bodyKey ? t(template.bodyKey) : template.body,
  };
}

const actionRowClass =
  'group flex w-full items-center gap-4 px-4 py-3.5 text-left transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out-quart)] hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset motion-reduce:transition-none';

export function AnnouncementsOverviewTab({
  loading,
  stats,
  classes,
  students,
  teachers,
  onCompose,
  onViewHistory,
}: AnnouncementsOverviewTabProps) {
  const { t } = useTranslation();
  const statValues = [stats.total, stats.thisMonth, stats.schoolWide, stats.targeted];

  return (
    <div className="flex flex-col gap-8">
      <PageSurface className="overflow-hidden">
        <dl className="grid grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-border">
          {STAT_KEYS.map((key, index) => (
            <div key={key} className="border-b border-border px-5 py-4 last:border-b-0 odd:border-r lg:border-b-0 lg:odd:border-r-0">
              <dt className="text-sm text-muted-foreground">{t(key)}</dt>
              <dd className="mt-1 text-2xl font-semibold tabular-nums text-text">
                {loading ? '—' : statValues[index]}
              </dd>
            </div>
          ))}
        </dl>
      </PageSurface>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-text text-balance">
              {t('admin.announce.dashboard.quickSend.title')}
            </h2>
            <p className="max-w-prose text-sm text-muted-foreground">{t('admin.announce.dashboard.quickSend.hint')}</p>
          </div>
          <PageSurface className="divide-y divide-border">
            {QUICK_SEND.map((item) => (
              <ActionRow
                key={item.id}
                icon={item.icon}
                title={t(item.titleKey)}
                description={t(item.descKey)}
                onClick={() => onCompose(item.preset)}
              />
            ))}
          </PageSurface>
        </section>

        <section className="flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-text text-balance">
              {t('admin.announce.dashboard.templates.title')}
            </h2>
            <p className="max-w-prose text-sm text-muted-foreground">{t('admin.announce.dashboard.templates.hint')}</p>
          </div>
          <PageSurface className="divide-y divide-border">
            {TEMPLATES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onCompose(presetFromTemplate(item.preset, t))}
                  className={actionRowClass}
                >
                  <Icon className="size-[1.125rem] shrink-0 text-primary" aria-hidden />
                  <span className="min-w-0 flex-1 text-sm font-medium text-text">{t(item.titleKey)}</span>
                  <ArrowRight
                    className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-[var(--duration-fast)] group-hover:opacity-100 motion-reduce:opacity-100"
                    aria-hidden
                  />
                </button>
              );
            })}
          </PageSurface>
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className="text-lg font-semibold text-text">{t('admin.announce.dashboard.recent.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('admin.announce.dashboard.recent.hint')}</p>
          </div>
          {stats.total > 0 ? (
            <Button variant="ghost" size="sm" className="gap-1" onClick={onViewHistory}>
              {t('admin.announce.dashboard.recent.viewAll')}
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          ) : null}
        </div>

        {loading ? (
          <PageSurface className="px-5 py-10 text-center text-sm text-muted-foreground">
            {t('roster.loading')}
          </PageSurface>
        ) : stats.recent.length === 0 ? (
          <PageEmpty
            message={t('admin.announce.dashboard.empty.body')}
            actionLabel={t('admin.announce.compose')}
            onAction={() => onCompose({ audience: 'school' })}
          />
        ) : (
          <PageSurface className="divide-y divide-border">
            {stats.recent.map((row) => (
              <RecentRow
                key={row.id}
                row={row}
                classes={classes}
                students={students}
                teachers={teachers}
                t={t}
              />
            ))}
          </PageSurface>
        )}
      </section>
    </div>
  );
}

function ActionRow({
  icon: Icon,
  title,
  description,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button type="button" onClick={onClick} className={actionRowClass}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary-muted text-primary">
        <Icon className="size-[1.125rem]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-text">{title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground">{description}</span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-[var(--duration-fast)] ease-[var(--ease-out-quart)] group-hover:translate-x-0.5 motion-reduce:transform-none"
        aria-hidden
      />
    </button>
  );
}

function RecentRow({
  row,
  classes,
  students,
  teachers,
  t,
}: {
  row: AdminAnnouncementSummary;
  classes: ClassWithDivisions[];
  students: StudentAdmin[];
  teachers: Teacher[];
  t: (key: string, opts?: Record<string, string>) => string;
}) {
  const { i18n } = useTranslation();
  const audience = audienceScopeLabel(row, classes, students, teachers, t);

  return (
    <div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-medium text-text">{row.title}</p>
          {row.in_reply_to ? <Badge tone="muted">{t('admin.announce.correction')}</Badge> : null}
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{row.body}</p>
      </div>
      <div className={cn('flex shrink-0 flex-col gap-0.5 text-right text-xs text-muted-foreground sm:min-w-[9rem]')}>
        <span className="font-medium text-text">{audience}</span>
        <time dateTime={row.published_at}>{formatAnnouncementWhen(row.published_at, i18n.language)}</time>
      </div>
    </div>
  );
}
