import { useEffect, useState } from "react";
import { AppWindow, ArrowUpRight, Smartphone } from "lucide-react";
import { useTranslation } from "react-i18next";

type Locale = "en" | "id" | "zh";
type LocalizedText = Partial<Record<Locale, string>>;

interface PortfolioApp {
  _id: string;
  title: LocalizedText;
  category: LocalizedText;
  description: LocalizedText;
  problem?: LocalizedText;
  solution?: LocalizedText;
  timeline?: LocalizedText;
  results?: Partial<Record<Locale, string[]>>;
  tech?: string[];
  image?: string;
  liveUrl?: string;
}

const featured = [
  { id: "stokinventory", mobile: false, href: "https://stokinventory.com" },
  { id: "kasirinApp", mobile: true, href: "https://play.google.com/store/apps/details?id=com.kasirinku.app&hl=id" },
] as const;

function localized(value: LocalizedText | undefined, locale: Locale) {
  return value?.[locale]?.trim() || value?.en?.trim() || "";
}

function ProjectCard({ title, category, description, href, image, mobile, children }: {
  title: string;
  category: string;
  description: string;
  href?: string;
  image?: string;
  mobile?: boolean;
  children?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [failedImage, setFailedImage] = useState<string>();
  const Icon = mobile ? Smartphone : AppWindow;
  const projectUrl = href && /^https?:\/\//i.test(href) ? href : undefined;

  return (
    <article className="landing-project">
      <div className="landing-project__visual" aria-hidden="true">
        <Icon strokeWidth={1.25} />
        {image && image !== failedImage && (
          <img src={image} alt="" width={800} height={450} loading="lazy" decoding="async" onError={() => setFailedImage(image)} />
        )}
      </div>
      <div className="landing-project__body">
        {category && <span className="landing-project__category">{category}</span>}
        <h3>{title}</h3>
        <p>{description}</p>
        {children}
        {projectUrl && (
          <div className="landing-project__actions">
            <a className="landing-link" href={projectUrl} target="_blank" rel="noreferrer" aria-label={t("landing.work.visitProject", { title })}>
              {t("landing.work.visit")} <ArrowUpRight size={15} aria-hidden="true" />
            </a>
          </div>
        )}
      </div>
    </article>
  );
}

function LiveProject({ app, locale }: { app: PortfolioApp; locale: Locale }) {
  const { t } = useTranslation();
  const results = app.results?.[locale]?.length ? app.results[locale] : app.results?.en ?? [];
  const details = [
    { label: "portfolio.problemLabel", value: localized(app.problem, locale) },
    { label: "portfolio.solutionLabel", value: localized(app.solution, locale) },
    { label: "portfolio.timelineLabel", value: localized(app.timeline, locale) },
    { label: "landing.work.technologies", value: app.tech?.join(", ") },
  ].filter(({ value }) => value);

  return (
    <ProjectCard
      title={localized(app.title, locale)}
      category={localized(app.category, locale)}
      description={localized(app.description, locale)}
      href={app.liveUrl}
      image={app.image}
      mobile={/mobile/i.test(app.category?.en ?? "")}
    >
      {(details.length > 0 || results.length > 0) && (
        <details>
          <summary>{t("landing.work.details")}</summary>
          <dl>
            {details.map(({ label, value }) => <div key={label}><dt>{t(label)}</dt><dd>{value}</dd></div>)}
            {results.length > 0 && (
              <div>
                <dt>{t("portfolio.outcomeLabel")}</dt>
                <dd><ul>{results.map((result) => <li key={result}>{result}</li>)}</ul></dd>
              </div>
            )}
          </dl>
        </details>
      )}
    </ProjectCard>
  );
}

export function LandingWork() {
  const { t, i18n } = useTranslation();
  const [apps, setApps] = useState<PortfolioApp[] | null | undefined>(undefined);
  const [showAll, setShowAll] = useState(false);
  const locale: Locale = i18n.resolvedLanguage === "id" ? "id" : i18n.resolvedLanguage === "zh" ? "zh" : "en";

  useEffect(() => {
    const request = new AbortController();
    fetch("/api/portfolio-apps", { signal: request.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Portfolio request failed");
        const data: { apps?: PortfolioApp[] } = await response.json();
        if (!Array.isArray(data.apps)) throw new Error("Invalid portfolio response");
        setApps(data.apps);
      })
      .catch(() => {
        if (!request.signal.aborted) setApps(null);
      });
    return () => request.abort();
  }, []);

  return (
    <section className="landing-section" id="portfolio" aria-labelledby="portfolio-heading">
      <div className="landing-wrap">
        <header className="landing-section__header">
          <div>
            <p className="landing-kicker">{t("landing.nav.portfolio")}</p>
            <h2 id="portfolio-heading">{t("landing.work.title")}</h2>
          </div>
          {apps?.length !== 0 && (
            <div className="landing-work__intro">
              <p>{t("landing.work.description")}</p>
              {apps && apps.length > 2 && (
                <button
                  className="landing-button landing-button--secondary landing-button--small"
                  type="button"
                  aria-expanded={showAll}
                  aria-controls="landing-work-list"
                  onClick={() => setShowAll(!showAll)}
                >
                  {t(showAll ? "landing.work.showLess" : "landing.work.showAll")}
                </button>
              )}
            </div>
          )}
        </header>
        {apps === undefined && <p role="status">{t("portfolio.loading")}</p>}
        {apps?.length === 0 && <p>{t("portfolio.empty")}</p>}
        <div className="landing-work" id="landing-work-list">
          {apps === null && featured.map(({ id, mobile, href }) => (
            <ProjectCard
              key={id}
              title={t(`portfolio.projects.${id}.title`)}
              category={t(`portfolio.projects.${id}.category`)}
              description={t(`landing.work.${id}`)}
              href={href}
              mobile={mobile}
            />
          ))}
          {apps?.slice(0, showAll ? apps.length : 2).map((app) => <LiveProject key={app._id} app={app} locale={locale} />)}
        </div>
      </div>
    </section>
  );
}
