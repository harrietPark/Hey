# Hey :) companion web

[Live experience](https://hey-topaz-delta.vercel.app/) · [Privacy](https://hey-topaz-delta.vercel.app/privacy)

`HighFive_Web` is a historical directory name retained for deployment compatibility. The product is Hey; High Five is one supported gesture.

## Development

Requires Node.js 22.x.

```bash
cp .env.example .env.local
npm install
npm run dev
npm run lint
npm test
npm audit --omit=dev
```

The ignored `.env.local` requires:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY` — server-only; never prefix it with `NEXT_PUBLIC_`
- `RATE_LIMIT_SALT` — at least 32 random characters

The Supabase publishable key remains embedded only in the Lens project asset for receiver-capability RPCs. Browser code talks exclusively to same-origin Next.js routes.

## Security boundaries

- Invite lookup: 60 requests/minute/client.
- Conversation refresh: 120/minute/client.
- Presence update: 10/minute/client.
- Relay send: 20/minute/client.
- Voice upload: 5 per 10 minutes/client.
- State-changing browser routes require a matching `Origin` and reject oversized bodies before parsing.
- Voice uploads are private; conversation and Specs playback routes create five-minute signed URLs after validating the sender/invite or receiver/Relay pair.
- A failed voice Relay removes its uploaded object.

The current schema is defined by the ordered files in `supabase/migrations/`. Apply the public-release hardening migration before deploying code that expects private voice storage.

MediaPipe model/runtime files are served locally from `public/mediapipe/`; webcam frames and landmarks are not uploaded. See `../THIRD_PARTY_NOTICES.md`.
