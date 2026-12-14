import { useState, type FormEvent } from "react";
import { ArrowUpRight, Mail, MessageCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { submitContact } from "../lib/api";
import { platforms, type Platform } from "../lib/landingPlatforms";
import { SITE } from "../lib/site";

interface LandingContactProps {
  platform: Platform | "";
  onPlatformChange: (value: Platform | "") => void;
}

export function LandingContact({ platform, onPlatformChange }: LandingContactProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error" | "invalid">("idle");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "sending") return;

    const form = event.currentTarget;
    const values = new FormData(form);
    const name = String(values.get("name")).trim();
    const message = String(values.get("message")).trim();

    if (!message) {
      setStatus("invalid");
      form.querySelector("textarea")?.focus();
      return;
    }

    const project = platforms.find(({ id }) => id === platform);
    setStatus("sending");
    try {
      await submitContact({
        name,
        email: String(values.get("email")).trim(),
        phone: String(values.get("phone")).trim(),
        company: String(values.get("company")).trim(),
        budget: String(values.get("budget")).trim(),
        message: project ? `${project.projectLabel}\n\n${message}` : message,
      });
      form.reset();
      onPlatformChange("");
      setStatus("sent");
    } catch {
      setStatus("error");
    }
  }

  return (
    <section className="landing-section" id="contact" aria-labelledby="contact-heading">
      <div className="landing-wrap landing-contact">
        <div className="landing-contact__intro">
          <p className="landing-kicker">{t("landing.nav.contact")}</p>
          <h2 id="contact-heading">{t("landing.contact.title")}</h2>
          <p>{t("landing.contact.description")}</p>
          <div className="landing-contact__links">
            <a className="landing-link" href={`mailto:${SITE.email}`}>
              <Mail size={17} aria-hidden="true" /> {SITE.email}
            </a>
            <a className="landing-link" href={SITE.whatsapp} target="_blank" rel="noreferrer">
              <MessageCircle size={17} aria-hidden="true" /> {t("contact.whatsapp")}
            </a>
          </div>
        </div>
        <form className="landing-form" onSubmit={handleSubmit} aria-label={t("landing.contact.formLabel")} aria-busy={status === "sending"}>
          <div className="landing-form__row">
            <label>
              {t("landing.contact.name")}
              <input name="name" autoComplete="name" placeholder={t("contact.namePlaceholder")} required pattern={String.raw`.*\S.*`} />
            </label>
            <label>
              {t("landing.contact.email")}
              <input name="email" type="email" autoComplete="email" placeholder="you@company.com" required />
            </label>
          </div>
          <div className="landing-form__row">
            <label>
              {t("landing.contact.platform")}
              <select name="platform" value={platform} onChange={(event) => {
                onPlatformChange(platforms.find(({ id }) => id === event.target.value)?.id ?? "");
              }}>
                <option value="">{t("landing.contact.choosePlatform")}</option>
                {platforms.map(({ id }) => <option key={id} value={id}>{t(`landing.services.${id}.name`)}</option>)}
              </select>
            </label>
            <label>
              {t("landing.contact.budget")}
              <input name="budget" placeholder={t("landing.contact.budgetPlaceholder")} />
            </label>
          </div>
          <label>
            {t("landing.contact.message")}
            <textarea
              name="message"
              placeholder={t("landing.contact.messagePlaceholder")}
              required
              aria-invalid={status === "invalid"}
              aria-describedby={status === "invalid" ? "landing-brief-error" : undefined}
              onChange={() => { if (status === "invalid") setStatus("idle"); }}
            />
          </label>
          <details className="landing-form__optional">
            <summary>{t("landing.contact.optional")}</summary>
            <div className="landing-form__row">
              <label>
                {t("landing.contact.company")}
                <input name="company" autoComplete="organization" placeholder={t("landing.contact.companyPlaceholder")} />
              </label>
              <label>
                {t("landing.contact.phone")}
                <input name="phone" type="tel" autoComplete="tel" placeholder={t("contact.phonePlaceholder")} />
              </label>
            </div>
          </details>
          <button className="landing-button" type="submit" disabled={status === "sending"}>
            {t(status === "sending" ? "contact.submitting" : "landing.contact.send")}
            <ArrowUpRight size={17} aria-hidden="true" />
          </button>
          {status === "sent" && <p role="status" className="landing-form__status">{t("landing.contact.sent")}</p>}
          {status === "error" && <p role="alert" className="landing-form__status landing-form__status--error">{t("contact.error")}</p>}
          {status === "invalid" && (
            <p id="landing-brief-error" role="alert" className="landing-form__status landing-form__status--error">
              {t("landing.contact.emptyBrief")}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
