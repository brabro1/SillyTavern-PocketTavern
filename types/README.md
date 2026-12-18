# Types for checking Pocket Tavern

Only for `npx tsc` (`npm run check`); the build ignores this folder.

SillyTavern's own modules that Pocket Tavern imports by absolute path. The build leaves these imports
alone (`external` in build.mjs), so SillyTavern's real files load at run time. Written by us from how
Pocket Tavern calls them; only what Pocket Tavern uses is listed.

Each file in `st/` stands for the SillyTavern module at the same path (`st/scripts/tags.d.ts` is `/scripts/tags.js`).
`paths` in tsconfig.json points the absolute imports here; TypeScript does not look up declared modules for
names that start with `/`.

`dom.d.ts` and `sillytavern.d.ts` are global: the DOM lookups' default element type and SillyTavern's context.
