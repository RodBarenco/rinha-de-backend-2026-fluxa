# Rinha de Backend 2026 — Fluxa submission

Fraud scoring by exact 14-d KNN over a 3M-vector reference set.
Topology (required): nginx round-robin LB + 2 API instances, bridge network,
entry on :9999. Resource sum: **1.00 CPU / 340 MB** (api 0.40 + api 0.40 + lb 0.20,
memory 150 + 150 + 40).

## How Fluxa is sourced
The API image clones Fluxa from GitHub at build time — there is no Fluxa source
tree in this kit:

    ARG FLUXA_REPO=https://github.com/RodBarenco/fluxa-lang
    ARG FLUXA_REF=main      # override to pin a tag, e.g. --build-arg FLUXA_REF=v0.20.0

`make` builds the binary; `prep.py` + `build_index.c` (this kit) fetch the
challenge reference set and bake the VKN3 index (`kdtree.bin`) into the image.
To ship a Fluxa change, push it to the repo and rebuild `--no-cache`.

## Build, verify, run
    docker compose build --no-cache
    docker compose logs api1 | grep wserver
    #  -> [wserver] MHD started: thread_pool=3, TCP_NODELAY=on (build OK)
    docker compose --profile test up --abort-on-container-exit

The `wserver` log line self-reports that the built image carries the TCP_NODELAY
fix and the worker count — if it is missing, the image is stale.

## Config that matters
- `src/fluxa.toml` → `[libs.wserver] workers = 3`, `nonblocking = 0`, `direct = 0`.
  Small MHD thread pool: avoids CFS-throttle thrash on a fractional core.
- `nginx.conf` → round-robin (nginx default, no `least_conn`/`ip_hash`/`hash`),
  equal weights, upstream keepalive, `proxy_buffering off`. The LB does NO
  detection logic.
- Do NOT set `FLUXA_KD_BUDGET` → exact VKN3 search, no detection-score risk.

## Performance summary (≤1 CPU, 900 req/s, this topology)
p99 ≈ 1.8 ms, 0 errors. The journey: exact KNN went bimodal (off-manifold
stragglers) → fixed by the VKN3 per-node-AABB index; theresidual  tail was the reverse
proxy CPU-bound at 0.10 core → fixed by rebalancing nginx to 0.20. Compute
(KNN + HTTP) is sub-millisecond; on a sub-core budget P99 is a topology problem.

## Diagnostic composes (NOT submissions — they drop the LB and/or limits)
- `docker-compose.limit-test.yml` — one API with the 0.45 limit, no nginx
  (isolates "CPU limit vs nginx"; gave ~1.5 ms → the limit was never the issue).
- `docker-compose.direct-test.yml` — one API, no nginx, no limit (server-only).

## submission/
`submission/docker-compose.yml` runs the published image
`rodbarenco/rinha-fluxa:latest`. Rebuild + push before submitting:
    docker compose build --no-cache && docker push rodbarenco/rinha-fluxa:latest
