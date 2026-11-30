import { app, net } from "electron";
import type { HeardSource } from "@shared/types";
import { findCatzoidApp, platformId } from "./companion";
import { setSupportHeard, settings } from "./settings";
import { siteBase } from "./shared";
import { installId } from "./updater";

/**
 * "How did you hear about DBCatz?" (Catzoid #101, as DevCatz), one click inside the Support Catzoid card or Settings →
 * About:
 *  · the answers come from `GET <site>/api/heard-from/sources` (one list for the four apps), this bundled copy when the
 *    site cannot be reached;
 *  · an answer goes to `POST <site>/api/dbcatz/heard-from` with the install id (#90: catzoid.com only), the version and
 *    the build; one answer per install, answering again replaces it;
 *  · sent only when an answer is clicked (Other: when Send is pressed); Skip sends nothing;
 *  · no connection / the site busy → kept as `supportHeardQueued` and sent again quietly (launch + every hour), as
 *    ratings are.
 */

const HOUR = 60 * 60 * 1000;
export const HEARD_DETAIL_MAX = 200;

/** The site's list as of 2026-11-30 (Catzoid apps/api/internal/heardfrom), used when it cannot be fetched. */
const BUNDLED: HeardSource[] = [
  { id: "search", label: "Search (Google, Bing …)" },
  { id: "ai", label: "An AI assistant" },
  { id: "github", label: "GitHub" },
  { id: "social", label: "Social media or a community" },
  { id: "blog-video", label: "A blog, newsletter or video" },
  { id: "friend", label: "A friend or colleague" },
  { id: "catzoid-app", label: "Another Catzoid app" },
  { id: "other", label: "Other" },
];

/** The other Catzoid apps, for "Another Catzoid app" (offered only when one is installed). */
const SIBLINGS = [
  { id: "devcatz", name: "DevCatz", bundleId: "com.mrcatz.devcatz" },
  { id: "dialcatz", name: "DialCatz", bundleId: "com.mrcatz.dialcatz" },
  { id: "docatz", name: "DoCatz", bundleId: "com.mrcatz.docatz" },
] as const;

export class HeardFrom {
  /** The settings changed here (the window shows them again). */
  onChange: () => void = () => undefined;
  private timer: ReturnType<typeof setInterval> | null = null;
  private list: { at: number; sources: HeardSource[] } | null = null;

  /** Sends a queued answer a minute after launch, then every hour while one waits. */
  start(): void {
    if (this.timer) return;
    setTimeout(() => void this.flush(), 60_000);
    this.timer = setInterval(() => void this.flush(), HOUR);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** The answers to offer, from the site (kept an hour), else the bundled copy. */
  async sources(): Promise<HeardSource[]> {
    if (this.list && Date.now() - this.list.at < HOUR) return this.list.sources;
    try {
      const res = await net.fetch(`${siteBase()}/api/heard-from/sources`, {
        signal: AbortSignal.timeout(8_000),
      });
      const body = (await res.json().catch(() => null)) as {
        sources?: HeardSource[];
      } | null;
      const got = (body?.sources ?? []).filter(
        (s) =>
          typeof s?.id === "string" &&
          typeof s?.label === "string" &&
          /^[a-z-]{1,40}$/.test(s.id),
      );
      if (res.ok && got.some((s) => s.id === "other")) {
        this.list = {
          at: Date.now(),
          sources: got.map((s) => ({ id: s.id, label: s.label.slice(0, 80) })),
        };
        return this.list.sources;
      }
    } catch {
      /* offline: the bundled list */
    }
    return BUNDLED;
  }

  /** The other Catzoid apps installed here (their ids and names). */
  async siblings(): Promise<{ id: string; name: string }[]> {
    const found = await Promise.all(
      SIBLINGS.map(
        async (s) =>
          (await findCatzoidApp(s.name, s.id, s.bundleId).catch(() => null)) !==
          null,
      ),
    );
    return SIBLINGS.filter((_, i) => found[i]).map((s) => ({
      id: s.id,
      name: s.name,
    }));
  }

  /** Exactly what an answer sends (Preview what is sent). */
  body(source: string, detail: string | null): Record<string, unknown> {
    return {
      installId: installId(),
      source,
      detail,
      version: app.getVersion(),
      platform: platformId() ?? `${process.platform}-${process.arch}`,
      os: process.platform,
      arch: process.arch,
    };
  }

  /** Sends the answer and keeps it as "your answer". `queued`: no connection, it goes later by itself. */
  async send(
    source: string,
    detail: string | null,
  ): Promise<{ sent: boolean; queued: boolean }> {
    const id = String(source ?? "").trim();
    if (!/^[a-z-]{1,40}$/.test(id)) throw new Error("Pick one of the answers");
    const d =
      id === "other" || id === "catzoid-app"
        ? (detail ?? "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, HEARD_DETAIL_MAX) || null
        : null;
    const r = await this.post(id, d);
    if (r === "retry") {
      setSupportHeard({
        supportHeard: { source: id, detail: d, at: Date.now() },
        supportHeardQueued: { source: id, detail: d, at: Date.now() },
      });
      this.onChange();
      return { sent: false, queued: true };
    }
    if (typeof r === "string") throw new Error(r);
    return { sent: true, queued: false };
  }

  private async flush(): Promise<void> {
    const q = settings().supportHeardQueued;
    if (!q) return;
    const r = await this.post(q.source, q.detail);
    // Refused for good (e.g. the text): drop it rather than retry forever; About offers to answer again.
    if (r !== "retry" && typeof r === "string") {
      setSupportHeard({
        supportHeardQueued: undefined,
        supportHeard: undefined,
      });
      this.onChange();
    }
  }

  /** True when stored, 'retry' (no connection, busy, the site down) or the site's reason in plain words. */
  private async post(
    source: string,
    detail: string | null,
  ): Promise<"retry" | string | true> {
    try {
      const res = await net.fetch(`${siteBase()}/api/dbcatz/heard-from`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(this.body(source, detail)),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        issues?: string[];
      } | null;
      if (res.ok && body?.ok) {
        setSupportHeard({
          supportHeardQueued: undefined,
          supportHeard: { source, detail, at: Date.now() },
        });
        this.onChange();
        return true;
      }
      // The site down or busy, or an older site without this yet (a 404 that is not "unknown app"): later.
      if (
        res.status >= 500 ||
        (res.status === 429 && /right now/.test(body?.error ?? "")) ||
        (res.status === 404 && body?.error !== "unknown app")
      )
        return "retry";
      if (res.status === 429)
        return "You answered a few times already: try again in an hour.";
      const issues = (body?.issues ?? []).map((i) =>
        i.replace(/^detail: /, "Your answer: "),
      );
      return (
        [body?.error === "invalid answer" ? "" : body?.error, ...issues]
          .filter(Boolean)
          .join("; ") || `The site answered HTTP ${res.status}`
      );
    } catch {
      return "retry";
    }
  }
}
