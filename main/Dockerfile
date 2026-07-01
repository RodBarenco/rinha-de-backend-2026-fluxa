# ---------- builder ----------
FROM ubuntu:24.04 AS build
RUN apt-get update && apt-get install -y --no-install-recommends \
        git curl ca-certificates gcc make pkg-config python3 \
        libmicrohttpd-dev libpq-dev libsodium-dev zlib1g-dev libffi-dev \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
# Fluxa is cloned from GitHub at build time — always the latest pushed source
# (std.libv VKN3 KD index + std.wserver TCP_NODELAY). No local source tree needed.
# Override FLUXA_REF to pin a branch/tag, e.g. --build-arg FLUXA_REF=v0.20.0
ARG FLUXA_REPO=https://github.com/RodBarenco/fluxa-lang
ARG FLUXA_REF=main
RUN git clone --depth 1 --branch ${FLUXA_REF} ${FLUXA_REPO} fluxa-src \
    && cd fluxa-src && make && cp fluxa /usr/local/bin/fluxa
COPY prep.py build_index.c ./
# The reference dataset is fetched from the challenge repo at build time
# (no manual file placement needed) and baked into the image as kdtree.bin.
RUN curl -fsSL -o references.json.gz \
        https://raw.githubusercontent.com/zanfranceschi/rinha-de-backend-2026/main/resources/references.json.gz \
    && cp fluxa-src/src/std/libv/vknn.h ./vknn.h \
    && python3 prep.py references.json.gz refs.bin \
    && gcc -O3 -ffast-math -I. -o build_index build_index.c \
    && ./build_index refs.bin kdtree.bin \
    && rm -f refs.bin references.json.gz
# ---------- runtime ----------
FROM ubuntu:24.04
RUN apt-get update && apt-get install -y --no-install-recommends \
        libmicrohttpd12 libpq5 libsodium23 zlib1g libffi8 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /usr/local/bin/fluxa /usr/local/bin/fluxa
COPY --from=build /src/kdtree.bin /app/kdtree.bin
COPY src/main.flx src/fluxa.toml /app/
ENV FLUXA_KD_INDEX=/app/kdtree.bin
EXPOSE 9999
CMD ["fluxa", "run", "main.flx"]
