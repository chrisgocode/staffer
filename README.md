# Welcome to your Convex + Next.js + Convex Auth app

This is a [Convex](https://convex.dev/) project created with [`npm create convex`](https://www.npmjs.com/package/create-convex).

After the initial setup (<2 minutes) you'll have a working full-stack app using:

- Convex as your backend (database, server logic)
- [React](https://react.dev/) as your frontend (web page interactivity)
- [Next.js](https://nextjs.org/) for optimized web hosting and page routing
- [Tailwind](https://tailwindcss.com/) for building great looking accessible UI
- [Convex Auth](https://labs.convex.dev/auth) for authentication

## Get started

If you just cloned this codebase and didn't use `npm create convex`, run:

```
npm install
npm run dev
```

To run the frontend as the Cloudflare Worker it deploys as (built with [OpenNext](https://opennext.js.org/cloudflare) and served by `wrangler dev`), run `bun run preview` with `NEXT_PUBLIC_CONVEX_URL` set, e.g. in `.env.local`. `npm run dev` stays the everyday dev server.

If you're reading this README on GitHub and want to use this template, run:

```
npm create convex@latest -- -t nextjs-convexauth
```

## Learn more

To learn more about developing your project with Convex, check out:

- The [Tour of Convex](https://docs.convex.dev/get-started) for a thorough introduction to Convex principles.
- The rest of [Convex docs](https://docs.convex.dev/) to learn about all Convex features.
- [Stack](https://stack.convex.dev/) for in-depth articles on advanced topics.
- [Convex Auth docs](https://labs.convex.dev/auth) for documentation on the Convex Auth library.

## Configuring other authentication methods

To configure different authentication methods, see [Configuration](https://labs.convex.dev/auth/config) in the Convex Auth docs.

## Join the community

Join thousands of developers building full-stack apps with Convex:

- Join the [Convex Discord community](https://convex.dev/community) to get help in real-time.
- Follow [Convex on GitHub](https://github.com/get-convex/), star and contribute to the open-source implementation of Convex.

# Access control

Access is stored in Convex as access grants. There is no email whitelist in environment variables.

## How it works

- Only @bu.edu emails can sign in.
- An admin approves an email in Settings → People & Access. The grant is "awaiting sign-in" until the person first signs in, which links it to their account.
- A grant is a student, an administrator, or revoked. Only an active student can also be an event manager.
- A student's calendar feed token is created when their grant becomes active and they have signed in, and removed when they are revoked or become an administrator. Regenerating it from Student Settings replaces it.
- People without a grant, and revoked people, are redirected to /unauthorized.
- Previews seed their own access. Set the GitHub repository variables `PREVIEW_ADMIN_EMAILS` and `PREVIEW_STUDENT_EMAILS` (comma-separated emails) and every preview deploy gives those emails an active grant, linked when they sign in. An email holds one grant, so the admin and the student must be different Google accounts. Seeding only creates missing grants: it never overwrites one, so changes made in a preview survive the next push.
- To bootstrap production, or a preview without those variables, insert the first administrator's grant from the Convex dashboard (`accessGrants`: `email`, `status: "ACTIVE"`, `role: "ADMIN"`). They are linked when they sign in.
