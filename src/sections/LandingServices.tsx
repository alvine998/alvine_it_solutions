import { ArrowRight, ArrowUpRight, MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { platforms, type Platform } from "../lib/landingPlatforms";

export function LandingHero() {
  const { t } = useTranslation();
  return (
    <section className="landing-wrap landing-hero" id="home" aria-labelledby="landing-heading">
      <div>
        <p className="landing-kicker">{t("landing.hero.kicker")}</p>
        <h1 id="landing-heading">
          {t("landing.hero.title")}{" "}
          <span className="landing-hero__accent">{t("landing.hero.accent")}</span>
        </h1>
        <p className="landing-hero__description">{t("landing.hero.description")}</p>
        <div className="landing-hero__actions">
          <a className="landing-button" href="#contact">
            {t("landing.start")} <ArrowUpRight size={17} aria-hidden="true" />
          </a>
          <a className="landing-button landing-button--secondary" href="#portfolio">
            {t("landing.hero.work")} <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
        <p className="landing-hero__location">
          <MapPin size={15} aria-hidden="true" /> {t("landing.hero.location")}
        </p>
      </div>
      <figure className="landing-visual">
        <img
          src="/images/software-platforms.webp"
          alt=""
          width={1100}
          height={924}
          fetchPriority="high"
        />
        <figcaption>
          {platforms.map(({ id, icon: Icon }) => (
            <a key={id} href={`#service-${id}`}>
              <Icon size={16} aria-hidden="true" /> {t(`landing.services.${id}.short`)}
            </a>
          ))}
        </figcaption>
      </figure>
    </section>
  );
}

export function LandingServices({ onSelect }: { onSelect: (value: Platform) => void }) {
  const { t } = useTranslation();
  return (
    <section className="landing-section landing-section--tinted" id="services" aria-labelledby="services-heading">
      <div className="landing-wrap">
        <header className="landing-section__header">
          <div>
            <p className="landing-kicker">{t("landing.nav.services")}</p>
            <h2 id="services-heading">{t("landing.services.title")}</h2>
          </div>
          <p>{t("landing.services.description")}</p>
        </header>
        <div className="landing-services">
          {platforms.map(({ id, icon: Icon }) => (
            <section key={id} className="landing-service" id={`service-${id}`} aria-labelledby={`service-${id}-heading`}>
              <span className="landing-service__mark"><Icon size={24} aria-hidden="true" /></span>
              <h3 id={`service-${id}-heading`}>{t(`landing.services.${id}.name`)}</h3>
              <p>{t(`landing.services.${id}.description`)}</p>
              <ul>
                {[0, 1, 2].map((index) => <li key={index}>{t(`landing.services.${id}.examples.${index}`)}</li>)}
              </ul>
              <a className="landing-link" href="#contact" onClick={() => onSelect(id)}>
                {t(`landing.services.${id}.action`)} <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </section>
          ))}
        </div>
      </div>
    </section>
  );
}

export function LandingProcess() {
  const { t } = useTranslation();
  return (
    <section className="landing-section landing-section--blue" id="process" aria-labelledby="process-heading">
      <div className="landing-wrap">
        <header className="landing-section__header">
          <div>
            <p className="landing-kicker">{t("landing.nav.process")}</p>
            <h2 id="process-heading">{t("landing.process.title")}</h2>
          </div>
          <p>{t("landing.process.description")}</p>
        </header>
        <ol className="landing-steps">
          {["scope", "design", "build", "launch"].map((step, index) => (
            <li className="landing-step" key={step}>
              <span className="landing-step__number" aria-hidden="true">0{index + 1}</span>
              <h3>{t(`landing.process.${step}.title`)}</h3>
              <p>{t(`landing.process.${step}.description`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
