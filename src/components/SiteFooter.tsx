import Link from "next/link";
import { FEEDBACK_EMAIL } from "@/lib/site";

/**
 * Shared footer nav. One place to change the links, rather than the three
 * slightly different copies the pages had before.
 *
 * The feedback link is a plain `mailto:` with the subject pre-filled, so it
 * needs no backend — which suits a site that is a static export with no
 * serverless functions at all. The address itself lives in `lib/site.ts` so it
 * can be set from the build environment.
 */

// Load-bearing: the inbox has a Gmail filter keyed on this subject that stops
// feedback being junked (a new account with no history sends almost everything
// to Spam at first). Reword it and the filter silently stops matching, so
// update the filter too if this ever changes.
const SUBJECT = encodeURIComponent("CarGrid feedback");
const BODY = encodeURIComponent(
  "What happened (or what you'd like to see):\n\n\n" +
    "If it's a bug, which grid date and which square?\n\n",
);

export default function SiteFooter({
  current,
  compact = false,
}: {
  current?: "today" | "archive" | "credits";
  /**
   * Tightens the vertical spacing for the game board, which has to fit one
   * screen exactly. `mt-10 … pb-8` costs around 6rem, enough on its own to
   * push the board into scrolling. The archive and credits pages scroll by
   * nature — they list 745 dates and 1,121 attributions — so they keep the
   * roomier spacing.
   */
  compact?: boolean;
}) {
  const link = "text-ink-faint transition-colors hover:text-hazard-400";
  const here = "text-hazard-400";

  return (
    <footer className={`w-full shrink-0 ${compact ? "mt-3" : "mt-10"}`}>
      <div className="checker-rule mx-auto max-w-md" />
      <nav
        className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium ${
          compact ? "mt-2 pb-1" : "mt-4 pb-8"
        }`}
      >
        <Link href="/" className={current === "today" ? here : link}>
          Today&apos;s grid
        </Link>
        <Link href="/archive" className={current === "archive" ? here : link}>
          Archive
        </Link>
        <Link href="/credits" className={current === "credits" ? here : link}>
          Image credits
        </Link>
        <a
          href={`mailto:${FEEDBACK_EMAIL}?subject=${SUBJECT}&body=${BODY}`}
          className={link}
        >
          Report a bug / Send feedback
        </a>
      </nav>
    </footer>
  );
}
