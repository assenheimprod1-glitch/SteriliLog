import en from "@/messages/en.json";
import he from "@/messages/he.json";
import ru from "@/messages/ru.json";
import type { Language } from "./domain";

export const messages = { he, en, ru };
export const languageNames: Record<Language, string> = { he: "עברית", en: "English", ru: "Русский" };
export function locale(value: unknown): Language {
  return value === "en" || value === "ru" ? value : "he";
}
export function translate(language: Language) {
  return (key: string, params: Record<string, string | number> = {}) =>
    ((messages[language] as Record<string, string>)[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) => String(params[name] ?? match));
}
export type Translator = ReturnType<typeof translate>;
