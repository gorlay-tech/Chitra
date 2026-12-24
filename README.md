# Chitra

AI video generation and editing for brands, e-commerce products, and social platforms.

## Stack

- Next.js 15 App Router, TypeScript, Tailwind CSS, Shadcn UI
- Remotion player preview plus server-side render and FFmpeg export
- Supabase Auth, Postgres, Storage, and realtime scene updates
- Stripe Checkout and webhooks for subscriptions and credit packs
- OpenRouter director (`google/gemini-2.5-flash-lite`)
- fal.ai / Replicate / RunPod workers for Wan 2.2, LTX-2.5, MMAudio, Kokoro, F5-TTS, and Whisper

## Setup

1. Copy `.env.example` to `.env.local` and fill in the keys.
2. Apply `supabase/schema.sql` in the Supabase SQL editor.
3. Enable Email and Google providers in Supabase Auth. Add `/auth/callback` as a redirect URL.
4. Create Stripe prices and webhook endpoint `/api/stripe/webhook`.
5. Install and run:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The studio layout is available at `/studio/preview` before auth is configured. Live generation, billing, and saved projects require the environment variables in `.env.example`.

## Credits

`deduct_credits(user_uuid, amount, description)` atomically subtracts credits and refuses a negative balance. Video generation charges `CREDITS_PER_VIDEO_SECOND` for each scene second.

## Storage buckets

- `uploads`
- `generated-clips`
- `final-renders`
- `loras`
