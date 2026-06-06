# k6 load test — Rinha 2026 Fluxa backend

Mirrors the official grader (`ramping-arrival-rate` → 900 req/s over 120s on
`POST /fraud-score`) and prints **p99** plus the same score formula.

## Run it (containerized — no install)

From `main/`:

```bash
docker compose build                                          # 1) build
docker compose --profile test up --abort-on-container-exit    # 2) stack + k6
```

The `k6` service (image `grafana/k6`) mounts this folder at `/scripts`, waits for
`http://lb:9999/ready`, runs `loadtest.js`, prints p99 + score, then everything
stops.

- Tune load: `RATE=300 DURATION=20s docker compose --profile test up --abort-on-container-exit`
- Correctness only (2 spec examples): `docker compose --profile test run --rm k6 run /scripts/smoke.js`
- Full detection score: drop the official labeled `test-data.json` here and run
  `docker compose --profile test run --rm -e TESTDATA=/scripts/test-data.json k6 run /scripts/loadtest.js`

## Files

| file | purpose |
|---|---|
| `loadtest.js` | the load test: ramps to 900 rps, reports p99 + score |
| `smoke.js` | quick correctness: `/ready` + the 2 labeled spec examples |
| `payloads.json` | 50 realistic request objects (from the challenge examples) |

## Run on the host (if you have k6 installed)

```bash
k6 run smoke.js
k6 run loadtest.js
URL=http://localhost:9999 RATE=300 DURATION=20s k6 run loadtest.js
```
