import type { Metadata } from "next";
import { Suspense } from "react";
import { HomeFallback } from "@/components/HomeFallback";
import { OptimizerApp } from "@/components/OptimizerApp";
import {
  buildEmbed,
  ogImageQuery,
  searchParamsFromRecord,
} from "@/lib/share/embed";
import { findWeaponForEmbed } from "@/lib/tarkov/catalog";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
  const raw = await searchParams;
  const params = searchParamsFromRecord(raw);
  const weapon = await findWeaponForEmbed(
    params.get("w"),
    params.get("lang") ?? "en",
  );
  const embed = buildEmbed(params, weapon);
  const ogQuery = ogImageQuery(params);
  const image = ogQuery ? `/og?${ogQuery}` : "/og";
  const path = params.toString() ? `/?${params.toString()}` : "/";

  return {
    title: embed.title,
    description: embed.description,
    openGraph: {
      type: "website",
      siteName: "Tarkov Optibuild",
      title: embed.title,
      description: embed.description,
      url: path,
      locale: embed.locale === "fr" ? "fr_FR" : "en_US",
      images: [
        {
          url: image,
          width: 1200,
          height: 630,
          alt: embed.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: embed.title,
      description: embed.description,
      images: [image],
    },
  };
}

export default function Home() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <OptimizerApp />
    </Suspense>
  );
}
