"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import {
  feedbackIssueBody,
  githubNewIssueUrl,
  type FeedbackKind,
} from "@/lib/site";
import { useI18n } from "./I18nProvider";
import { SegmentedControl } from "./hud";
import { CloseIcon, ExternalLinkIcon } from "./icons";

export function FeedbackDialog({
  open,
  onClose,
  weaponName,
}: {
  open: boolean;
  onClose: () => void;
  weaponName?: string;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleInputRef = useRef<HTMLInputElement>(null);
  const closeTimerRef = useRef<number | null>(null);
  const [kind, setKind] = useState<FeedbackKind>("bug");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
      titleInputRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  function handleDialogClick(event: MouseEvent<HTMLDialogElement>) {
    // Only dismiss when clicking directly on the native dialog backdrop area.
    if (event.target === dialogRef.current) {
      const rect = dialogRef.current.getBoundingClientRect();
      const outside =
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom;
      if (outside) onClose();
    }
  }

  const pageUrl =
    open && typeof window !== "undefined" ? window.location.href : undefined;
  const userAgent =
    open && typeof navigator !== "undefined" ? navigator.userAgent : undefined;

  const href = githubNewIssueUrl(
    kind,
    title,
    feedbackIssueBody({
      details,
      pageUrl,
      weaponName,
      userAgent,
      copy: {
        heading: kind === "bug" ? t("issueBug") : t("issueIdea"),
        empty: t("issueEmpty"),
        context: t("issueContext"),
        page: t("issuePage"),
        weapon: t("issueWeapon"),
        browser: t("issueBrowser"),
        unknown: t("issueUnknown"),
        none: t("issueNone"),
      },
    }),
    kind === "bug" ? t("issueTitleBug") : t("issueTitleIdea"),
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={handleDialogClick}
      className="feedback-dialog"
    >
      <div className="flex flex-col">
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-3">
          <h2 id={titleId} className="text-base font-semibold text-ink-primary">
            {t("feedbackTitle")}
          </h2>
          <button
            type="button"
            aria-label={t("close")}
            onClick={onClose}
            className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-md text-ink-muted transition-colors hover:bg-surface-raised hover:text-ink-primary"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </header>

        <div className="flex flex-col gap-4 p-5">
          <SegmentedControl
            ariaLabel={t("feedbackTitle")}
            segments={[
              { id: "bug", label: t("bug"), hint: t("bugHint") },
              { id: "suggestion", label: t("idea"), hint: t("ideaHint") },
            ]}
            value={kind}
            onChange={(id) => setKind(id as FeedbackKind)}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-secondary">
              {t("fieldTitle")}
            </span>
            <input
              ref={titleInputRef}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              maxLength={120}
              placeholder={
                kind === "bug"
                  ? t("titlePlaceholderBug")
                  : t("titlePlaceholderIdea")
              }
              className="rounded-md border border-border bg-recessed px-3 py-2 text-base text-ink-primary transition-colors outline-none placeholder:text-ink-muted focus:border-brass sm:text-sm"
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-semibold text-ink-secondary">
              {t("fieldDetails")}
            </span>
            <textarea
              value={details}
              onChange={(event) => setDetails(event.target.value)}
              rows={5}
              maxLength={4000}
              placeholder={t("detailsPlaceholder")}
              className="resize-y rounded-md border border-border bg-recessed px-3 py-2 text-base leading-6 text-ink-primary transition-colors outline-none placeholder:text-ink-muted focus:border-brass sm:text-sm"
            />
          </label>

          <p className="text-xs leading-5 text-ink-muted">{t("feedbackHelp")}</p>

          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-brass px-4 py-2.5 text-sm font-semibold text-brass-ink transition-colors hover:bg-brass-hover"
            onClick={() => {
              if (closeTimerRef.current !== null) {
                window.clearTimeout(closeTimerRef.current);
              }
              closeTimerRef.current = window.setTimeout(onClose, 200);
            }}
          >
            <span>{t("openGithub")}</span>
            <ExternalLinkIcon className="h-4 w-4" />
          </a>
        </div>
      </div>
    </dialog>
  );
}
