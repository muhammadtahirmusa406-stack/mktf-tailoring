# Alhawariyyun Foundation scaffold

This repository already contains an MKTF Tailoring application. The foundation components and brand tokens are scaffolded separately; existing routes and shared service integrations remain unchanged. The root PWA manifest now identifies Alhawariyyun Foundation, as requested. The foundation components are not yet mounted on a route.

## Foundation assets

- Replace the logo slot at `public/images/logo.png` with the foundation logo.
- Add outreach photos under `public/images/gallery/` and list them in `lib/constants.ts`.
- Replace `public/images/pwa-icon-192.svg` and `public/images/pwa-icon-512.svg` with final PWA icons.

## Environment variables

Create `.env.local` for local development. Keep the Paystack secret server-only; never prefix it with `NEXT_PUBLIC_`.

```env
PAYSTACK_SECRET_KEY=sk_test_replace_me
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
# Or use NEXT_PUBLIC_SUPABASE_ANON_KEY for an existing Supabase project.
```

The existing `lib/paystack.ts` and `lib/supabase/client.ts` are already used by tailoring functionality. `initializeFoundationDonation` is a server-side Paystack initializer for future use; donation processing and form persistence are not wired to the UI by this scaffold. Connect them to foundation-specific server actions and database tables before accepting submissions.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
