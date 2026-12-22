function normalizeOrigin(value: string | undefined): string | null {
  const trimmed = value?.trim().replace(/\/+$/, "");
  return trimmed ? trimmed : null;
}

const DEFAULT_SITE_ORIGIN = "https://tarkov-optibuild.vercel.app";

export const SITE_ORIGIN =
  normalizeOrigin(process.env.NEXT_PUBLIC_SITE_URL) ??
  (normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL)
    ? `https://${normalizeOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL)!.replace(/^https?:\/\//, "")}`
    : DEFAULT_SITE_ORIGIN);

export const SITE_HOST = (() => {
  try {
    return new URL(SITE_ORIGIN).host;
  } catch {
    return new URL(DEFAULT_SITE_ORIGIN).host;
  }
})();

export const GITHUB_REPO =
  process.env.NEXT_PUBLIC_GITHUB_REPO?.trim() || "Mbappinho/tarkov-optibuild";

export const KOFI_URL =
  process.env.NEXT_PUBLIC_KOFI_URL?.trim() || "https://ko-fi.com/T1P023QR7T";

export const GITHUB_ISSUES_URL = `https://github.com/${GITHUB_REPO}/issues`;

export const JSON_TARKOV_DEV = "https://json.tarkov.dev";
export const TARKOV_DEV = "https://tarkov.dev";

export const USER_AGENT = `tarkov-optibuild/0.1 (+https://github.com/${GITHUB_REPO})`;

export type FeedbackKind = "bug" | "suggestion";

const BODY_MAX = 1500;

export function githubNewIssueUrl(
  kind: FeedbackKind,
  title: string,
  body: string,
  fallbackTitle: string,
): string {
  const labels = kind === "bug" ? "bug" : "enhancement";
  const template = kind === "bug" ? "bug.md" : "suggestion.md";
  const params = new URLSearchParams({
    template,
    title: title.trim() || fallbackTitle,
    labels,
    body: body.slice(0, BODY_MAX),
  });
  return `https://github.com/${GITHUB_REPO}/issues/new?${params.toString()}`;
}

export function feedbackIssueBody(input: {
  details: string;
  pageUrl?: string;
  weaponName?: string;
  userAgent?: string;
  copy: {
    heading: string;
    empty: string;
    context: string;
    page: string;
    weapon: string;
    browser: string;
    unknown: string;
    none: string;
  };
}): string {
  const ua = (input.userAgent ?? "").slice(0, 180);
  return [
    `## ${input.copy.heading}`,
    "",
    input.details.trim() || `_${input.copy.empty}_`,
    "",
    `## ${input.copy.context}`,
    "",
    `- ${input.copy.page} : ${input.pageUrl || input.copy.unknown}`,
    `- ${input.copy.weapon} : ${input.weaponName || input.copy.none}`,
    `- ${input.copy.browser} : ${ua || input.copy.unknown}`,
  ].join("\n");
}
