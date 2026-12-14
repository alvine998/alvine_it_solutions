import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { LandingFooter, LandingNavigation } from "./components/LandingNavigation";
import Seo from "./components/Seo";
import { useLenis } from "./hooks/useLenis";
import { usePageMeta } from "./hooks/usePageMeta";
import type { Platform } from "./lib/landingPlatforms";
import { LandingContact } from "./sections/LandingContact";
import { LandingHero, LandingProcess, LandingServices } from "./sections/LandingServices";
import { LandingWork } from "./sections/LandingWork";
import "./styles/landing.css";

export default function App() {
  const { t, i18n } = useTranslation();
  const [platform, setPlatform] = useState<Platform | "">("");
  const language = i18n.resolvedLanguage ?? "en";
  usePageMeta("home");
  useLenis();

  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = language;
    return () => { document.documentElement.lang = previous; };
  }, [language]);

  return (
    <div className="landing">
      <Seo />
      <a href="#main-content" className="landing-button landing-skip">{t("landing.nav.skip")}</a>
      <LandingNavigation />
      <main id="main-content" tabIndex={-1}>
        <LandingHero />
        <LandingServices onSelect={setPlatform} />
        <LandingWork />
        <LandingProcess />
        <LandingContact platform={platform} onPlatformChange={setPlatform} />
      </main>
      <LandingFooter />
    </div>
  );
}
