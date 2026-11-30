import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

/**
 * "How did you hear about DBCatz?" (Catzoid #101) against a scratch site: the list with its fallback, the body sent,
 * replace, refused answers and the offline queue.
 */
type Req = { method: string; path: string; body: unknown };
const seen: Req[] = [];
let mode: "ok" | "down" | "invalid" | "no-sources" = "ok";
let answered = false;

const server = Bun.serve({
  port: 0,
  async fetch(req) {
    const path = new URL(req.url).pathname;
    const body = req.method === "POST" ? await req.json() : null;
    seen.push({ method: req.method, path, body });
    if (mode === "down") return new Response("{}", { status: 503 });
    if (path === "/api/heard-from/sources") {
      if (mode === "no-sources")
        return Response.json({ error: "not found" }, { status: 404 });
      return Response.json({
        sources: [
          { id: "search", label: "Search (site)" },
          { id: "catzoid-app", label: "Another Catzoid app" },
          { id: "other", label: "Other" },
        ],
      });
    }
    if (path === "/api/dbcatz/heard-from") {
      if (mode === "invalid")
        return Response.json(
          {
            error: "invalid answer",
            issues: ["detail: looks like spam (links)"],
          },
          { status: 422 },
        );
      const created = !answered;
      answered = true;
      return Response.json(
        { ok: true, created, source: (body as { source: string }).source },
        { status: created ? 201 : 200 },
      );
    }
    return Response.json({ error: "not found" }, { status: 404 });
  },
});
afterAll(() => server.stop(true));

const settings: Record<string, unknown> = {};
mock.module("electron", () => ({
  app: { getVersion: () => "9.9.9", isPackaged: false },
  net: { fetch: (u: string, o?: RequestInit) => fetch(u, o) },
}));
mock.module("../src/main/shared", () => ({
  siteBase: () => `http://127.0.0.1:${server.port}`,
}));
mock.module("../src/main/settings", () => ({
  settings: () => settings,
  setSupportHeard: (p: Record<string, unknown>) => Object.assign(settings, p),
}));
mock.module("../src/main/updater", () => ({
  installId: () => "test-install-0001",
}));
mock.module("../src/main/companion", () => ({
  platformId: () => "mac-arm64",
  findCatzoidApp: async (name: string) =>
    name === "DoCatz" ? "/Applications/DoCatz.app" : null,
}));

const { HeardFrom } = await import("../src/main/heardfrom");
const h = new HeardFrom();

beforeEach(() => {
  seen.length = 0;
  mode = "ok";
});

describe("heard from", () => {
  test("the site list, else the bundled one", async () => {
    expect((await h.sources()).map((s) => s.label)).toEqual([
      "Search (site)",
      "Another Catzoid app",
      "Other",
    ]);
    const fresh = new HeardFrom();
    mode = "no-sources";
    const bundled = await fresh.sources();
    expect(bundled.map((s) => s.id)).toEqual([
      "search",
      "ai",
      "github",
      "social",
      "blog-video",
      "friend",
      "catzoid-app",
      "other",
    ]);
  });

  test("sends exactly the preview body, then replaces", async () => {
    expect(await h.send("github", "ignored")).toEqual({
      sent: true,
      queued: false,
    });
    expect(seen[0].body).toEqual({
      ...h.body("github", null),
      installId: "test-install-0001",
      version: "9.9.9",
    });
    expect(settings.supportHeard).toMatchObject({
      source: "github",
      detail: null,
    });
    await h.send("other", "  a  podcast\nabout Laravel ");
    expect((seen[1].body as { detail: string }).detail).toBe(
      "a podcast about Laravel",
    );
    await h.send("catzoid-app", "dbcatz");
    expect((seen[2].body as { detail: string }).detail).toBe("dbcatz");
  });

  test("Another Catzoid app: only the installed ones", async () => {
    expect(await h.siblings()).toEqual([{ id: "docatz", name: "DoCatz" }]);
  });

  test("a refused answer says why and is not kept", async () => {
    mode = "invalid";
    await expect(h.send("other", "http://spam")).rejects.toThrow(
      "Your answer: looks like spam (links)",
    );
  });

  test("offline: queued, kept, sent later", async () => {
    mode = "down";
    expect(await h.send("friend", null)).toEqual({ sent: false, queued: true });
    expect(settings.supportHeardQueued).toMatchObject({ source: "friend" });
    expect(settings.supportHeard).toMatchObject({ source: "friend" });
    mode = "ok";
    await (h as unknown as { flush(): Promise<void> }).flush();
    expect(settings.supportHeardQueued).toBeUndefined();
    expect(seen.at(-1)?.body).toMatchObject({ source: "friend" });
  });
});
