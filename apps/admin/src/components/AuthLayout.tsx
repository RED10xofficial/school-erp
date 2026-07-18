import { useTranslation } from 'react-i18next';
import authHero from '../assets/auth-hero.jpg';
import { Button } from './Button';
import { setLocale } from '../i18n';

type AuthLayoutProps = {
  title: string;
  description?: string;
  children: React.ReactNode;
};

export function AuthLayout({ title, description, children }: AuthLayoutProps) {
  const { t, i18n } = useTranslation();
  const blurb = description ?? t('auth.form.description');

  return (
    <div className="flex min-h-screen flex-col bg-surface lg:flex-row">
      {/* Left — wider hero (school imagery + tagline) */}
      <section
        className="relative min-h-56 min-w-0 flex-[3] overflow-hidden sm:min-h-72 lg:min-h-screen"
      >
        <img
          src={authHero}
          alt=""
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-primary/75" />
        <div className="absolute inset-0 bg-gradient-to-t from-primary/95 via-primary/65 to-primary/35" />
        <div className="relative z-10 flex h-full flex-col justify-end px-6 pb-10 sm:px-8 sm:pb-12 lg:p-section lg:pb-16">
          <div className="max-w-lg">
            <p className="text-2xl font-semibold tracking-tight text-primary-foreground lg:text-3xl">
              {t('app.name')}
            </p>
            <div className="mt-6 border-l-2 border-primary-foreground/40 pl-6 sm:mt-8 sm:pl-8">
              <h2 className="text-balance text-2xl font-semibold leading-tight text-primary-foreground sm:text-3xl lg:text-4xl">
                {t('auth.hero.title')}
              </h2>
              <p className="mt-4 text-pretty text-base leading-relaxed text-primary-foreground/90 sm:text-lg">
                {t('auth.hero.subtitle')}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Right — form panel overlapping hero on desktop */}
      <section className="relative z-10 -mt-6 flex w-full min-w-0 shrink-0 flex-col justify-center rounded-t-[var(--radius-auth-panel)] bg-surface-elevated px-6 py-8 shadow-lg sm:-mt-8 sm:px-8 lg:mt-0 lg:min-h-screen lg:w-[28rem] lg:max-w-none lg:flex-none lg:-ml-10 lg:rounded-tl-[var(--radius-auth-panel)] lg:rounded-tr-none lg:rounded-bl-[var(--radius-auth-panel)] lg:rounded-br-none lg:px-12 lg:py-12">
        <div className="mx-auto flex w-full max-w-sm min-w-0 flex-col">
          <div className="flex justify-end">
            <div className="flex shrink-0 gap-1 rounded-md bg-surface p-1" role="group" aria-label="Language">
              <Button
                type="button"
                variant={i18n.language === 'en' ? 'primary' : 'ghost'}
                className="min-h-0 px-3 py-1.5 text-xs font-semibold shadow-sm"
                onClick={() => setLocale('en')}
              >
                EN
              </Button>
              <Button
                type="button"
                variant={i18n.language === 'ml' ? 'primary' : 'ghost'}
                className="min-h-0 px-3 py-1.5 text-xs font-semibold shadow-sm"
                onClick={() => setLocale('ml')}
              >
                ML
              </Button>
            </div>
          </div>

          <header className="mt-10">
            <h1 className="text-3xl font-semibold tracking-tight text-text">{title}</h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">{blurb}</p>
          </header>

          <div className="mt-10 flex w-full min-w-0 flex-col gap-5">{children}</div>
        </div>
      </section>
    </div>
  );
}
