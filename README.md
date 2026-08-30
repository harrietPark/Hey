<div align="center">

# Hey :)

### Say it without saying it.

**A spatial messaging experience for Specs and the web.**
Send a gesture. Let it wait in space. Reveal the message by returning it.

[![Open Companion Web](https://img.shields.io/badge/Open_Companion_Web-hey--topaz--delta.vercel.app-242220?style=for-the-badge)](https://hey-topaz-delta.vercel.app/)

`Specs` · `Spatial Messaging` · `Gesture Recognition` · `Voice Notes`

</div>

## What it does

A sender enters the invite code shown on Specs, performs a High Five, Finger Heart, Peace sign, or Thumbs Up in the browser, and attaches text, an emoji, or a short voice note. The gesture waits in the wearer’s room with its message hidden. Returning the physical gesture reveals it and updates the sender’s conversation.

```text
send → wait in space → return the gesture → reveal → remember → reply
```

![Voice-note reply card in the Specs experience](./docs/media/voice-reply-card.png)

## Architecture

```text
Browser ──same-origin──► Next.js API ──server secret──► Supabase
   │                                                    ▲
   │ local webcam recognition                           │ receiver capability
   └──────────────────────────────────────────────── Specs
```

- Webcam frames and hand landmarks stay in the browser.
- Browser and device-registration database functions are server-only.
- The Specs runtime can call only the narrow functions that require its private receiver capability.
- Voice objects are private. Playback uses sender/receiver-validated URLs that expire after five minutes.
- Invite, refresh, Presence, Relay, and voice endpoints use persistent server-side rate limits.

The `HighFive_Web` directory and `highfive_*` database identifiers are historical compatibility names retained to avoid breaking deployment and migration history. The product name is Hey; High Five is one of four gestures.

## Repository layout

| Path | Purpose |
| --- | --- |
| `Assets/` | Authored Lens scene, scripts, materials, VFX, meshes, and sounds |
| `Packages/` | Runtime Lens packages only |
| `HighFive_Web/` | Next.js companion app, tests, and Supabase migrations |
| `docs/` | Build notes, prompting guide, media, and admin runbooks |

Runtime Asset Library packages:

- Spectacles Interaction Kit package 2.0.0
- Spectacles UIKit package 2.0.0

AI Preview Agent, LEAF, and Bitmoji are development-only and are not included.

## Local development

The Lens requires Lens Studio 5.22 or newer and targets Specs. Open `Week3.esproj`; the authored scene is `Assets/Scene.scene`.

The web app requires Node.js 22:

```bash
cd HighFive_Web
cp .env.example .env.local
npm install
npm run dev
```

Set `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, and a random `RATE_LIMIT_SALT` of at least 32 characters in the ignored `.env.local`. Never expose the secret key in browser code, commits, logs, issues, or chat.

Checks:

```bash
npm run lint
npm test
npm audit --omit=dev
```

## Privacy and retention

Names, messages, gestures, Presence choices, and voice notes are uploaded for delivery. Voice notes are stored privately. Data remains until an operator manually deletes it; there is no automatic expiry. See the live [privacy notice](https://hey-topaz-delta.vercel.app/privacy) and [admin cleanup runbook](./docs/ADMIN_DATA_CLEANUP.md).

## Built with CLAD

Hey was created for Week 3: Connect of the CLAD Summer Hackathon. CLAD helped with Lens Studio interactions, gesture recognition, web and backend work, shaders, VFX, debugging, and testing.

- [Edited build story](./docs/BUILT_WITH_CLAD.md)
- [Reusable prompt guide](./docs/CLAD_PROMPT_GUIDE.md)
- [Product brief](./docs/PRODUCT_BRIEF.md)
- [Relay contract](./docs/RELAY_CONTRACT.md)
- [Companion web notes](./HighFive_Web/README.md)
- [Third-party notices](./THIRD_PARTY_NOTICES.md)

No repository-wide license is granted for the authored code, media, or documentation.
