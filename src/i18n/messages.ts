export const locales = ["en", "es"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** A message is either a plain (interpolatable) string or a set of plural forms. */
export type PluralForms = { one: string; other: string };
export type Message = string | PluralForms;

export const localeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
};

type Catalog = Record<string, Message>;

const en: Catalog = {
  "app.title": "Community Forum",
  "nav.feed": "Feed",
  "nav.saved": "Saved",
  "auth.viewingAs": "Viewing as",
  "auth.role.student": "student",
  "auth.role.moderator": "moderator",
  "feed.heading": "Course feed",
  "feed.coursePicker": "Course",
  "feed.loading": "Loading posts…",
  "feed.error": "Couldn't load the feed. Is the API running?",
  "feed.empty": "No posts in this course yet.",
  "feed.noCourses": "You aren't enrolled in any courses.",
  "loadMore": "Load more",
  "saved.heading": "Saved posts",
  "saved.loading": "Loading your saved posts…",
  "saved.error": "Couldn't load your saved posts.",
  "saved.empty.title": "Nothing saved yet",
  "saved.empty.body": "Bookmark posts from the feed and they'll show up here.",
  "post.save": "Save",
  "post.saved": "Saved",
  "post.by": "by {author}",
  "post.savesCount": { one: "{count} save", other: "{count} saves" },
  "locale.label": "Language",
};

const es: Catalog = {
  "app.title": "Foro de la Comunidad",
  "nav.feed": "Publicaciones",
  "nav.saved": "Guardados",
  "auth.viewingAs": "Viendo como",
  "auth.role.student": "estudiante",
  "auth.role.moderator": "moderador",
  "feed.heading": "Publicaciones del curso",
  "feed.coursePicker": "Curso",
  "feed.loading": "Cargando publicaciones…",
  "feed.error": "No se pudo cargar el feed. ¿Está funcionando la API?",
  "feed.empty": "Aún no hay publicaciones en este curso.",
  "feed.noCourses": "No estás inscrito en ningún curso.",
  "loadMore": "Cargar más",
  "saved.heading": "Publicaciones guardadas",
  "saved.loading": "Cargando tus publicaciones guardadas…",
  "saved.error": "No se pudieron cargar tus publicaciones guardadas.",
  "saved.empty.title": "Todavía no hay nada guardado",
  "saved.empty.body":
    "Guarda publicaciones del feed y aparecerán aquí.",
  "post.save": "Guardar",
  "post.saved": "Guardado",
  "post.by": "por {author}",
  "post.savesCount": { one: "{count} guardado", other: "{count} guardados" },
  "locale.label": "Idioma",
};

export const catalogs: Record<Locale, Catalog> = { en, es };

export type MessageKey = keyof typeof en;

function interpolate(template: string, params?: Record<string, string | number>) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    key in params ? String(params[key]) : `{${key}}`,
  );
}

/**
 * Pure translation function. Handles interpolation and, when the message is a
 * set of plural forms and a `count` param is present, selects the correct form
 * using the locale's CLDR plural rules.
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  const message = catalogs[locale][key] ?? catalogs[defaultLocale][key] ?? key;

  if (typeof message === "string") {
    return interpolate(message, params);
  }

  const count = typeof params?.count === "number" ? params.count : 0;
  const rule = new Intl.PluralRules(locale).select(count);
  const form = rule === "one" ? message.one : message.other;
  return interpolate(form, params);
}
