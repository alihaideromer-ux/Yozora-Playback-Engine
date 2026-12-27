# Yozora Proxy Worker

Canonical Cloudflare Worker source for provider title identity, MegaPlay/Xanime/AnimeDunya/AnimeGG/AniZone/AnimeParadise resolution, with AniNeko retained as an opt-in legacy route, HLS playlist rewriting, media proxying, CORS and upstream request policy.

This checked-in Wrangler configuration targets the **staging** Worker only. Production deployment remains a separate, explicitly approved operation.

Commands: `npm test`, `npm run test:integration`, `npx wrangler deploy --config wrangler.toml`.
