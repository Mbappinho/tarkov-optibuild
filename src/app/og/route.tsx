import { ImageResponse } from "next/og";
import { translate } from "@/lib/i18n/translate";
import { buildEmbed } from "@/lib/share/embed";
import { SITE_HOST } from "@/lib/site";
import { findWeaponForEmbed } from "@/lib/tarkov/catalog";

export const runtime = "nodejs";

const OG_SIZE = { width: 1200, height: 630 };
const ICON_TIMEOUT_MS = 4000;

async function iconDataUrl(url: string | null): Promise<string | null> {
  if (!url || !url.startsWith("https://")) return null;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(ICON_TIMEOUT_MS),
    });
    if (!response.ok) return null;
    const bytes = await response.arrayBuffer();
    const type = response.headers.get("content-type") ?? "image/png";
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const weapon = await findWeaponForEmbed(
    params.get("w"),
    params.get("lang") ?? "en",
  );
  const embed = buildEmbed(
    params,
    weapon
      ? {
          name: weapon.name,
          shortName: weapon.shortName,
          iconLink: await iconDataUrl(weapon.iconLink),
        }
      : null,
  );
  const locale = embed.locale;

  const image = new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#0b0c0d",
          color: "#eceae4",
          padding: "56px 64px",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <span
            style={{
              fontSize: 32,
              fontWeight: 700,
              letterSpacing: "-0.02em",
              color: "#eceae4",
            }}
          >
            {translate(locale, "ogSite")}
          </span>
          <span
            style={{
              color: "#86b36c",
              fontSize: 18,
            }}
          >
            tarkov.dev
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center" }}>
          {embed.iconLink ? (
            <div
              style={{
                width: 210,
                height: 170,
                marginRight: 44,
                borderRadius: 8,
                background: "#22262b",
                border: "1px solid #32373e",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 20,
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={embed.iconLink}
                width={170}
                height={130}
                alt=""
                style={{
                  width: 170,
                  height: 130,
                  objectFit: "contain",
                }}
              />
            </div>
          ) : (
            <div
              style={{
                width: 170,
                height: 170,
                marginRight: 44,
                borderRadius: 8,
                background: "#111315",
                border: "1px solid #25282c",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#8a8882",
                fontSize: 20,
              }}
            >
              EFT
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 800 }}>
            <div
              style={{
                fontSize: embed.weaponShortName ? 68 : 56,
                fontWeight: 700,
                lineHeight: 1.05,
                letterSpacing: "-0.02em",
                color: "#d49a45",
              }}
            >
              {embed.weaponShortName || translate(locale, "ogSite")}
            </div>
            <div
              style={{
                marginTop: 14,
                fontSize: 26,
                color: "#a8a6a0",
              }}
            >
              {embed.weaponName && embed.weaponName !== embed.weaponShortName
                ? embed.weaponName
                : embed.weaponShortName
                  ? translate(locale, "ogSite")
                  : translate(locale, "ogSiteDescription")}
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            borderTop: "1px solid #25282c",
            paddingTop: 24,
          }}
        >
          <div style={{ display: "flex" }}>
            {embed.weaponShortName
              ? embed.tags.map((tag) => (
                  <span
                    key={tag}
                    style={{
                      marginRight: 12,
                      background: "#171a1d",
                      border: "1px solid #25282c",
                      borderRadius: 4,
                      color: "#eceae4",
                      fontSize: 20,
                      padding: "8px 14px",
                    }}
                  >
                    {tag}
                  </span>
                ))
              : null}
          </div>
          <span style={{ color: "#8a8882", fontSize: 20 }}>{SITE_HOST}</span>
        </div>
      </div>
    ),
    { ...OG_SIZE },
  );
  image.headers.set(
    "Cache-Control",
    "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
  );
  return image;
}
