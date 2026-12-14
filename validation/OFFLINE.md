# Offline test app

Test-only changes. Netlify production is uploaded separately.

Open `/test/` online and wait for **Klar för offline** in Admin. Import the group's players once online to save an account-scoped group copy. Use **Spela lokalt / offline**, choose a saved group under Admin, then generate and score games normally. Local names are also supported without an account and remain local.

The versioned service worker installs all local app scripts and player/court images atomically. Navigation with query parameters uses the cached shell. It never caches Supabase responses, authentication requests, or viewer tokens. Externally hosted flag images may be unavailable offline. Browser storage eviction/removal removes offline availability and local data; export the JSON backup before clearing it.

Offline games, scores, completed rounds and finish state survive reload and tab closure. Local results use the same result calculator as cloud results; 2-v-1 rankings stay separate. Only completed rounds count. The JSON export includes game data and cached group profiles, without passwords or auth tokens. This release exports backups; it does not yet include a backup import UI.

Finished group games sync on reconnect or login, or using the manual sync button. Fresh cloud authorization and the original account are required. The server still checks access through RLS and the installed group/score functions. No cached role grants cloud access. No new SQL or server key is used.

New offline sessions and rounds use stable UUIDs. Retries read back the same IDs and positions, so a response lost after commit cannot create duplicates. Existing active group games are not automatically closed to make room. Local records are retained after successful sync and on all errors. The final session completion follows position/score/completion writes. Only one browser tab can sync at a time; a stale local tab stops editing when another tab changes its journal.

An existing cloud game can continue offline on its original ID. Saved score baselines and player positions are compared before updates; a detected mismatch stops sync and preserves the local copy. Use a single scoring device for the session. These checks do not provide a database transaction across multiple score writes or a server-side compare-and-swap against simultaneous writers.

Commands (mocked cloud, no real writes):

```sh
node validation/offline.cjs
node validation/offline-timeout.cjs
```

Defaults: local server at `http://127.0.0.1:8030/test/`, Chromium `/usr/bin/chromium`, Playwright `/workspace/onboarding-tools/node_modules/playwright`. Override with `TEST_BASE_URL`, `CHROMIUM_PATH`, `PLAYWRIGHT_MODULE`.

Coverage: actual browser offline mode and service worker, new-tab offline launch with query parameters, cached groups, no offline privilege escalation, 7 players/2 courts ON and OFF, close/reopen with points/completions, guest games, partial finishes, backup without credentials, original-account isolation, lost commit reply, retry after server error without duplicates, existing cloud ID reuse, detected conflicting cloud scores, stale-tab protection and a hung auth endpoint.
