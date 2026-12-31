# Yozora Watch Runtime Distribution Worker

This is a separate static distribution service for immutable Watch Runtime releases. It is not the HLS Proxy Worker and performs no provider extraction, stream proxying, or media delivery.

## Environments

- Staging: `yozora-watch-runtime-staging`
- Production: `yozora-watch-runtime` (Wrangler `--env production`)

Both environments use the same static asset layout but have independent deployments and channel pointers. Staging uses `wrangler.toml`; production uses `wrangler.production.toml`. Do not bind this Worker to the HLS Proxy Worker or reuse its routes.

## Build locally

From the repository root:

```sh
sh scripts/fetch-yozora-watch-runtime-vendor.sh
node scripts/build-yozora-watch-runtime-release.js --version 0.1.0
node scripts/promote-yozora-watch-runtime-channel.js --channel staging --version 0.1.0
```

The vendor versions are pinned in the fetch script. The build refuses a release version that differs from `RUNTIME_VERSION`, computes SHA-384 SRI from final asset bytes, and includes vendor license files.

## Deploying

Deployment is intentionally not automated on ordinary pushes. After review, use Wrangler with a Cloudflare API token that can deploy the dedicated distribution Worker:

```sh
npx wrangler deploy --config workers/runtime-distribution/wrangler.toml
npx wrangler deploy --config workers/runtime-distribution/wrangler.production.toml
```

The account ID is explicitly set to the same account used by the existing Yozora staging Proxy Worker. The manual workflow requires the `CLOUDFLARE_API_TOKEN` secret. Do not run these commands until the user explicitly approves the Cloudflare account deployment and the environment has been inspected. The repository's CI validates build artifacts and Worker behavior without deploying.

## URL layout

- `/bootstrap/yozora-watch-loader.js`: stable host bootstrap; pin its generated SRI in the host once.
- `/bootstrap/loader-integrity.json`: generated bootstrap SRI metadata.
- `/channels/staging.json`, `/channels/stable.json`: short-cache channel pointers.
- `/releases/<version>/manifest.json`: immutable release manifest.
- `/releases/<version>/assets/*`: immutable versioned scripts and styles.
- `/releases/<version>/licenses/*`: pinned vendor license texts.

Channel promotion and rollback update only the relevant pointer JSON. Keep every referenced active and fallback release in the deployed static asset set.
