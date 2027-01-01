# ningye.ca

The entrance, desk, project library and correspondence stand share one Three.js scene.
The published site uses exported Blender assets. Edit the project catalogue in `Website/project-data.mjs`.

## Project library

The loader links to `/projects/` if the room fails or stalls. This page is generated from the same catalogue as the bookshelf. All projects are readable with scripting disabled. Use `/projects/?filter=hackathon` to share a filtered view. Run `verifyProjectFallback` in `tests/project-fallback.mjs` with a fresh Playwright page per case against a built site.

Books with an `honor` appear first and in `/?projects=bookshelf&category=awarded`. Use the exact distinction as the label, including finalist or podium placements. The same field drives the gold laurels, search and reader.

For a local demo, add a silent H.264 MP4 with fast start and a WebP poster to `Website/project-assets/demos/`. Give both files the book’s ID as the filename stem. The book’s `demo` field holds the video width, height, rounded seconds and a brief accessible description. Use `context` for a short label when a clip shows a sample, a simulation or a preview. Omit `demo` for a text-only book. The build includes only referenced media. Keep source recordings, sample datasets and working files outside the public directory.

## Preview

Use Node 24 and Git LFS. From the repository root, run

```sh
git lfs pull
npm --prefix Website ci --ignore-scripts
npm --prefix Website run dev
```

Open the root URL printed by the server for the entrance. The library is at `/?projects=bookshelf`, a book at `/?projects=bookshelf&project=guardian-angel`, and the writing desk at `/?contact=1`. The preview server binds to loopback. Local previews use the email draft option and skip visitor counts. Intercept mail links and API writes in browser tests.

## Release

```sh
npm --prefix server ci --ignore-scripts
npm --prefix server run build
npm --prefix server test
npm --prefix server audit
npm --prefix Website test
npm --prefix Website audit
node scripts/build-site.mjs
```

Use a fresh destination for each build. Pass a path relative to the repository root to choose another output directory. The default is `_site`. The builder verifies the vendored modules against the locked packages, bundles the scene with esbuild and generates the page's script policy. Development previews, Blender working files and server code stay outside the Pages artifact.

The local preview loads original exports. Pages uses versioned files produced by `scripts/optimize-models.mjs`. The room omits mesh data for the hidden originals listed in `Website/room-layout.mjs` and keeps the material and transform for the replacement wall. Keep that list in sync with the cabinet installation when changing the scene. The builder checks compressed geometry against the original bytes and lossless WebP against the decoded pixels. A new export with an unfamiliar room layout keeps its full geometry. No mesh simplification or texture resizing is applied by the builder.

Register models and textures in `Website/scene-assets.mjs` and other external data and styles in `scripts/build-site.mjs`. Root the runtime URLs at the page so they work in both the module tree and the bundle. Serve a fresh Pages build over HTTP when checking asset compression or loading performance.

The browser checks in `tests/desk-navigation.mjs`, `tests/project-demos.mjs` and `tests/writing-quill.mjs` each take a fresh Playwright page and a preview URL. The demo check needs an H.264-capable browser such as Chrome. It plays each clip and simulates a failed request to check recovery. The writing check blocks guestbook submissions. The Blender scripts document work on the original local master scenes. Those editable sources and reference studies are separate from the web exports.

GitHub Actions checks the API, applies the schema twice to a disposable PostgreSQL instance and runs the site suite before deploying from `main`. GitHub Pages serves the static site. The Express service deploys separately on Render.

## API

Configure `server/.env` from the example for a local database, or supply environment variables through the hosting platform. Set a random `IP_HASH_KEY`, a separate strong `ADMIN_KEY`, and the exact trusted origins in `CORS_ORIGINS`. Only enable proxy headers behind a trusted ingress that replaces them. Keep database and admin credentials out of the web directory.

On Render use the `server` root, `npm ci --ignore-scripts && npm run build` and `npm start`. The process binds immediately and retries failed migrations with backoff. Use `/live` for liveness. The browser checks `/health` for database and guestbook readiness. A 503 means direct delivery is unavailable. Check the configured database project and its session pooler in the hosting dashboard if migrations keep failing.

The shared Supabase pooler uses `verify-full` with the public CA in `server/certs/prod-ca-2021.crt`. It expires on 26 April 2031. Obtain replacements from [Supabase’s database SSL settings](https://supabase.com/docs/guides/platform/ssl-enforcement) and verify the pooler hostname before deployment. An explicit `sslrootcert` in the connection URI overrides this default.

Send saves a letter in the private PostgreSQL guestbook. A 201 response confirms the insert. Only the readiness check retries automatically. If the connection drops, the editor keeps the draft and the author can choose to open their own email app using the address on the public résumé. Keep the two addresses in sync when replacing the résumé.

The server connects as the table owner. The schema enables row-level security so database browser roles have no policies permitting direct access to letters or visitor records. Page counts use a keyed address hash, timestamp and coarse device class. Browser tracking preferences suppress the counter. Rendering diagnostics stay in the browser. The legacy session API returns an opaque `sessionId` for updates and completion. Older numeric IDs cannot resume a session.
