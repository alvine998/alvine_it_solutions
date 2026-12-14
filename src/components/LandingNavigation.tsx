import { useRef, useState } from "react";
import { ArrowUpRight, Globe, Menu, X } from "lucide-react";
import { useTranslation } from "react-i18next";

const sectionLinks = ["services", "portfolio", "process", "contact"] as const;

function BrandLink({ onClick }: { onClick?: () => void }) {
  return (
    <a className="landing-brand" href="#home" onClick={onClick}>
      <img src="/images/alvine-mark.webp" alt="" width={140} height={108} />
      <span>Alvine<small>IT Solution</small></span>
    </a>
  );
}

export function LandingNavigation() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const currentLanguage = i18n.resolvedLanguage ?? "en";

  return (
    <header className="landing-header" onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    }}>
      <div className="landing-wrap landing-header__inner">
        <BrandLink onClick={() => setOpen(false)} />
        <button
          ref={menuButton}
          className="landing-menu"
          type="button"
          aria-label={t(open ? "landing.nav.closeMenu" : "landing.nav.openMenu")}
          aria-expanded={open}
          aria-controls="landing-navigation"
          onClick={() => setOpen(!open)}
        >
          {open ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
        </button>
        <nav id="landing-navigation" className="landing-nav" data-open={open} aria-label={t("landing.nav.label")}>
          {sectionLinks.map((key) => (
            <a key={key} href={`#${key}`} onClick={() => setOpen(false)}>
              {t(`landing.nav.${key}`)}
            </a>
          ))}
        </nav>
        <div className="landing-header__controls">
          <label className="landing-language">
            <Globe size={15} aria-hidden="true" />
            <span className="sr-only">{t("languageSwitcher.label")}</span>
            <select value={currentLanguage} onChange={(event) => void i18n.changeLanguage(event.target.value)}>
              <option value="en" lang="en">EN</option>
              <option value="id" lang="id">ID</option>
              <option value="zh" lang="zh">中文</option>
            </select>
          </label>
          <a className="landing-button landing-button--small landing-header__cta" href="#contact">
            {t("landing.start")} <ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </div>
      </div>
    </header>
  );
}

export function LandingFooter() {
  const { t } = useTranslation();
  return (
    <footer className="landing-footer">
      <div className="landing-wrap landing-footer__inner">
        <BrandLink />
        <nav className="landing-footer__links" aria-label={t("landing.nav.footer")}>
          {sectionLinks.map((key) => (
            <a key={key} href={`#${key}`}>{t(`landing.nav.${key}`)}</a>
          ))}
        </nav>
        <p>© {new Date().getFullYear()} {t("footer.copyright")}</p>
      </div>
    </footer>
  );
}
