> **Meteon 3.0.0 — Legacy application source**
>
> This repository preserves the historical Meteon 3.0.0 codebase, releases, tags, and commit history.
> Active development of the native Rust Android application lives in [Mirapakaya/Meteon](https://github.com/Mirapakaya/Meteon) on branch `android-rust-rewrite`.

---

<div align="center">

<img src="build/icon.png" alt="" width="96">

# Meteon

**A calm, local first workspace for notes, databases and ideas.**

Free and open source. Every page is a Markdown file in a folder you choose.<br>
No account, no cloud, no telemetry.

[**Download**](https://github.com/Mirapakaya/Meteon/releases/latest) · [Screenshots](#screenshots) · [Features](#features) · [Plugins](PLUGINS.md) · [Contributing](CONTRIBUTING.md)

</div>


## Screenshots

All views below are captured in **dark mode**.

### Desktop

| Home | Page Editor |
|---|---|
| ![Desktop Home](docs/screenshots/desktop-home.png) | ![Desktop Page](docs/screenshots/desktop-page.png) |

| Tasks | Journal |
|---|---|
| ![Desktop Tasks](docs/screenshots/desktop-tasks.png) | ![Desktop Journal](docs/screenshots/desktop-journal.png) |

| Inbox | Search |
|---|---|
| ![Desktop Inbox](docs/screenshots/desktop-inbox.png) | ![Desktop Search](docs/screenshots/desktop-search.png) |

| Assistant | Settings |
|---|---|
| ![Desktop Assistant](docs/screenshots/desktop-assistant.png) | ![Desktop Settings](docs/screenshots/desktop-settings.png) |

| Templates | Tags |
|---|---|
| ![Desktop Templates](docs/screenshots/desktop-templates.png) | ![Desktop Tags](docs/screenshots/desktop-tags.png) |

| Graph | Files |
|---|---|
| ![Desktop Graph](docs/screenshots/desktop-graph.png) | ![Desktop Files](docs/screenshots/desktop-files.png) |


#### Profile, Privacy & Tablet (Dark Mode)

| Profile | Privacy & Security | Tablet Home |
| :---: | :---: | :---: |
| ![Profile](docs/screenshots/desktop-settings-profile.png) | ![Privacy and security](docs/screenshots/desktop-settings-privacy.png) | ![Tablet Home](docs/screenshots/tablet-home.png) |

| Phone Templates | Phone Profile |
| :---: | :---: |
| ![Phone Templates](docs/screenshots/phone-templates.png) | ![Phone Profile](docs/screenshots/phone-settings-profile.png) |

### Databases

| Table | Board |
|---|---|
| ![Database Table](docs/screenshots/database-table.png) | ![Database Board](docs/screenshots/database-board.png) |

| Feed | Map |
|---|---|
| ![Database Feed](docs/screenshots/database-feed.png) | ![Database Map](docs/screenshots/database-map.png) |

### Tablet

| Tablet Workspace |
|---|
| ![Tablet Page](docs/screenshots/tablet-page.png) |

### Phone

| Home | Vaults Sheet | Tasks |
|---|---|---|
| <img src="docs/screenshots/phone-home.png" width="240" alt="Phone Home" /> | <img src="docs/screenshots/phone-vault-sheet.png" width="240" alt="Phone Vaults Sheet" /> | <img src="docs/screenshots/phone-tasks.png" width="240" alt="Phone Tasks" /> |

| Journal | Inbox | Search |
|---|---|---|
| <img src="docs/screenshots/phone-journal.png" width="240" alt="Phone Journal" /> | <img src="docs/screenshots/phone-inbox.png" width="240" alt="Phone Inbox" /> | <img src="docs/screenshots/phone-search.png" width="240" alt="Phone Search" /> |

| Assistant | Settings | Appearance |
|---|---|---|
| <img src="docs/screenshots/phone-assistant.png" width="240" alt="Phone Assistant" /> | <img src="docs/screenshots/phone-settings.png" width="240" alt="Phone Settings" /> | <img src="docs/screenshots/phone-settings-appearance.png" width="240" alt="Phone Appearance Settings" /> |


## Why Meteon

- **Yours.** Your notes are plain files. Open them in any app, sync them how you like, keep them forever.
- **Works with what you have.** Opens an Obsidian vault as it is, and imports Notion in one step.
- **Everything built in.** Databases, canvases, graph, sync, encryption and flashcards, with nothing to set up.
- **Safe.** Saved as you type, with a history of every page.
- **AI free unless you want it.** The assistant is off until you turn it on and add your own key.

## Features

|                   |                                                                                          |
| ----------------- | ---------------------------------------------------------------------------------------- |
| **Write**         | Headings, toggles, callouts, columns, tables, maths, code, diagrams, media and comments  |
| **Organise**      | Folders, tags, templates, daily notes, tasks, tabs and split panes                       |
| **Connect**       | `[[links]]`, backlinks, embedded pages and a graph                                       |
| **Databases**     | Table, board, calendar, timeline, list, gallery, charts, map, feed, formulas, relations and rollups |
| **Draw**          | Canvases, mind maps and handwriting                                                      |
| **Remember**      | Flashcards with spaced repetition, and reminders                                         |
| **Sync**          | Straight between your computers, encrypted, or through any cloud folder                  |
| **Protect**       | Lock any page with a password, AES-256 on disk                                           |
| **Share**         | Export to PDF, Word, HTML and Markdown, or publish a website                             |
| **Make it yours** | Themes, custom CSS, plugins, and English, Spanish, Portuguese and Russian                |

<details>
<summary><b>More of what it does</b></summary>

- **Quick capture** from any app with Ctrl/Cmd + Alt + M, straight into today's note
- **Date mentions**: type `@today`, `@friday` or any day
- **Block links** with `[[Page#^id]]` and embeds with `![[Page]]`, the way Obsidian writes them
- **Obsidian Bases**: a `base` code block shows a live table, cards or list
- **Search** with `"exact phrases"`, `-word` and `#tag`
- **PDFs** with highlights, sticky notes and drawing
- **Open any `.md` file** with Meteon from its folder, without making a vault
- **An optional assistant** with Claude, ChatGPT, Gemini, OpenRouter, Groq, Ollama or LM Studio. Every
  change is shown for approval, and locked pages are never sent
- **An MCP server**, so other AI apps can work with your pages when you turn it on
- **Keyboard first**: press Ctrl/Cmd + / to see every shortcut

</details>

## Download

Version **3.0.0**, on the [release page](https://github.com/Mirapakaya/Meteon/releases/latest):

| Your computer or phone                | File ending in      |
| ------------------------------------- | ------------------- |
| Mac with Apple silicon (M1 and later) | `_aarch64.dmg`      |
| Mac with an Intel processor           | `_x64.dmg`          |
| Windows                               | `_x64-setup.exe`    |
| Windows on ARM                        | `_arm64-setup.exe`  |
| Linux                                 | `.AppImage`, `.deb` |
| Android                               | `_android.apk`      |

The Android app is newer than the others and is not on Google Play, so Android asks once before installing it.

## Moving in

- **From Obsidian**: choose **Open a folder** and pick your vault. Nothing in `.obsidian` is touched, and files
  you don't edit are never rewritten.
- **From Notion**: export as **Markdown & CSV** with subpages, then choose **Import** and pick the zip. Pages
  keep their nesting, and databases stay databases.

<details>
<summary><b>Where your data lives</b></summary>

One Markdown file per page, with subpages in a folder named after it, canvases as `.canvas` files, and pictures
and files in `attachments/`. Database values are readable frontmatter. A small `.meteon` folder in the vault
keeps the page order, favourites and history; deleting it never touches a page.

Settings and automatic backups are kept in `%APPDATA%\Meteon` on Windows, `~/Library/Application Support/Meteon`
on macOS and `~/.config/Meteon` on Linux. API keys are encrypted by your system's keychain.

</details>

## Contributing

Bug reports, ideas and code are all welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and
[ARCHITECTURE.md](ARCHITECTURE.md) is a map of the code. Meteon is built with [Tauri](https://tauri.app), React
and Rust.

## How Meteon was made

Meteon is built with the **help** of AI coding tools. I laid the foundation and did most of the frontend, while
AI helped research features, wrote most of the backend, built larger features and handled most debugging. I
decide what goes into Meteon and test every change myself.

Big thanks to all the contributors, and reporters, your insights made this app how it is today.

_**Also, a SUPER DUPER big thanks to Gleyce Cruz, for testing my app, the insane amount of bugs reported single handedly by her, and also for the fabulous suggestions and insights.**_

## Licence

Meteon is licensed under the [Apache License 2.0](LICENSE). The licences of the
open source packages it bundles are written to `THIRD_PARTY_LICENSES.txt` in
every build. The Linux AppImage includes software based in part on the work of
the FreeType Team; its notice is bundled at
`/usr/share/doc/libfreetype6/copyright`.
