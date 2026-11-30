<p align="center"><img src="resources/icon.png" width="128" height="128" alt="DBCatz"></p>

<h1 align="center">DBCatz</h1>
<p align="center"><em>Curiosity won't kill this cat.</em></p>
<p align="center">
  <a href="https://catzoid.com/dbcatz">Website</a> ·
  <a href="https://catzoid.com/dbcatz/download">Download</a> ·
  <a href="https://catzoid.com/docs">Docs</a> ·
  <a href="https://catzoid.com/community">Community</a>
</p>
<p align="center">If DBCatz helps you, a ⭐ on GitHub helps others find it.</p>

A database client for developers on macOS (Apple silicon and Intel), Windows 10 / 11 and Linux: MySQL, MariaDB, PostgreSQL, SQLite, Redis, Valkey, MongoDB and Elasticsearch in one window, a tab per connection — local servers, through SSH, on AWS with IAM, or with credentials from Vault. Production mode asks before every write, read-only stays read-only, big tables stay light, and an optional AI writes the query while you press Run.

Part of [Catzoid](https://catzoid.com) — free, open-source developer tools with nine lives. All cats, no catch: no
account, no Pro tier, nothing locked behind a payment.

## What it does

- **Connect** by hand, over SSH, with AWS IAM or Vault — or paste a URL (`postgres://…`, a whole `DATABASE_URL=` line works too). Passwords stay in the macOS Keychain, encrypted for your account on Windows, and on Linux encrypted with a key your desktop keyring keeps.
- **Browse and edit** — data grid with filters, structure, indexes, export and import (pg_dump archives restore through pg_restore), a query editor with history.
- **Big tables** — a query keeps its first 1,000 rows and leaves the rest on the server (Load more, up to 50,000); a large table opens with the server's row estimate and **Count exactly** when you want the real number.
- **Production safety** — Production and Read-only modes per connection, typed confirmations for risky statements.
- **AI, optional** — Ask DBCatz, and Ask AI in Query and Logs, with your own provider (Claude, OpenAI, Gemini, Ollama …). Only structure is sent, never your rows unless you allow samples.
- **MCatzP** — 46 tools for AI assistants through [MCatzP](https://github.com/catzoidhub/MCatzP), the Catzoid MCP server; every change waits for your confirmation in the app.
- **The family** — databases [DevCatz](https://github.com/catzoidhub/DevCatz) and [DoCatz](https://github.com/catzoidhub/DoCatz) run show up by themselves; [DialCatz](https://github.com/catzoidhub/DialCatz) opens the table a request touched (Check in DBCatz).
- **Light and current** — on macOS, closing the window frees its memory and brings your tabs back when you open it again; What's New shows each version's notes, and you can rate DBCatz from Settings → About.

## Install

Download the DMG from [catzoid.com/dbcatz/download](https://catzoid.com/dbcatz/download) — it picks the right
build for your Mac (Apple silicon or Intel, macOS 13 or later). Or with Homebrew — it asks you to trust a tap
that is not its own the first time:

```bash
brew tap catzoidhub/catz && brew trust catzoidhub/catz
brew install --cask dbcatz
```

The macOS app is signed and notarized by Apple and updates itself (Settings → About → Check for Updates).

Windows 10 / 11 (x64): `DBCatz-Setup-<version>.exe` from the same page or the
[latest release](https://github.com/catzoidhub/DBCatz/releases/latest). It installs for your account only, no
administrator rights needed, and it updates itself. It is not code-signed yet (see Code signing below).

Linux (x64 and ARM64): `DBCatz-<version>-x64.AppImage` / `-arm64.AppImage` or `DBCatz-<version>-amd64.deb` /
`-arm64.deb` from the same page or the
[latest release](https://github.com/catzoidhub/DBCatz/releases/latest). The AppImage offers to install itself into
`~/Applications` with a menu entry on its first run; the `.deb` suits Ubuntu and Debian. Neither is signed yet; both update themselves.

## Build from source

```bash
bun install
bun run dev          # run it in development
bun run typecheck
bun run package      # a signed DMG in dist/ (notarized when a notarytool profile is set up)
```

Found a bug? Use **Help → Report a Bug…** in the app, or [open an issue](https://github.com/catzoidhub/DBCatz/issues).

## Code signing

macOS builds are signed with a Developer ID and notarized by Apple. **The Windows installer is not code-signed yet**:
the SignPath Foundation, which signs open-source projects for free, asks for a project with more history and public
use than DBCatz has today, and paid certificates are out of reach for now. Windows SmartScreen therefore warns when you
open the installer: choose **More info → Run anyway**. The installer is built by GitHub Actions from this repository,
so what you run is this source. Linux packages are built by GitHub Actions from this repository too, and are not signed either. Stars, issues and pull requests help DBCatz qualify for free signing later. Policy:
[catzoid.com/legal/code-signing](https://catzoid.com/legal/code-signing).

## How it is made

DBCatz is made by one person, with two others helping, and its code is written together with
[Claude by Anthropic](https://www.anthropic.com/claude), an AI assistant. They decide what the cat does, designs
it, tries every feature on a real computer and reviews every change before it ships — Claude writes and explains the
code with them. Every commit Claude helped with says so (`Co-Authored-By: Claude`), so you can read, test or question
any of it. Found something that looks wrong? Open an issue — a person reads every report.

Catzoid is an independent project; it is not made, sponsored or endorsed by Anthropic.

## Licence

DBCatz is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
as published by the Free Software Foundation, version 3. It comes with no warranty. See [`LICENSE`](LICENSE).

The names Catzoid and DBCatz and the Catzoid cat are trademarks and are **not** covered by the licence: a fork must
use its own name and icon. See [`TRADEMARKS.md`](TRADEMARKS.md).

Contributions are welcome — see [`CONTRIBUTING.md`](CONTRIBUTING.md). Before your first pull request is merged you
sign the [contributor licence agreement](CLA.md) through the CLA check on the pull request — you keep the copyright of
your work. Questions and bug reports: [`SUPPORT.md`](SUPPORT.md); security problems, privately: [`SECURITY.md`](SECURITY.md).

Copyright © 2026 Mahryan Rakhmatullah
