"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n/I18nProvider";
import { locales, localeNames, type Locale } from "@/i18n/messages";
import { useSession } from "@/context/SessionContext";
import { useUsers } from "@/features/feed/hooks";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, locale, setLocale } = useI18n();
  const { userId, setUserId } = useSession();
  const pathname = usePathname();
  const { data: users } = useUsers();

  const currentUser = users?.find((u) => u.id === userId);

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar__brand">{t("app.title")}</div>

        <nav className="topbar__nav">
          <Link
            href="/feed"
            className={pathname === "/feed" ? "navlink navlink--active" : "navlink"}
          >
            {t("nav.feed")}
          </Link>
          <Link
            href="/saved"
            className={
              pathname === "/saved" ? "navlink navlink--active" : "navlink"
            }
          >
            {t("nav.saved")}
          </Link>
        </nav>

        <div className="topbar__controls">
          <label className="control">
            <span className="control__label">{t("auth.viewingAs")}</span>
            <select
              value={userId ?? ""}
              onChange={(e) => setUserId(e.target.value)}
            >
              {users?.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>

          {currentUser ? (
            <span className={`badge badge--${currentUser.role}`}>
              {t(
                currentUser.role === "moderator"
                  ? "auth.role.moderator"
                  : "auth.role.student",
              )}
            </span>
          ) : null}

          <label className="control">
            <span className="control__label">{t("locale.label")}</span>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
            >
              {locales.map((l) => (
                <option key={l} value={l}>
                  {localeNames[l]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <main className="content">{children}</main>
    </div>
  );
}
