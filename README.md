# Rinha de Backend 2026 — Detecção de fraude em Fluxa

Backend de **detecção de fraude por busca vetorial** para a
[Rinha de Backend 2026](https://github.com/zanfranceschi/rinha-de-backend-2026),
escrito em **[fluxa-lang](https://github.com/RodBarenco/fluxa-lang)**.

A cada `POST /fraud-score`, a transação é transformada num vetor de 14 dimensões;
o backend encontra os 5 vetores de referência mais próximos e decide aprovar ou
negar (`fraud_score = nº de fraudes entre os 5 / 5`, aprova se `< 0.6`).

## fluxa-lang

[Fluxa](https://github.com/RodBarenco/fluxa-lang) é uma linguagem de script
estaticamente tipada escrita em C99, voltada para IoT/embarcados (RP2040, ESP32):
VM de bytecode, modelo de *ownership* único (sem estado global mutável) e uma
biblioteca-padrão de módulos nativos em C. Aqui o Fluxa cuida do HTTP e da
orquestração das requisições, e o módulo `std.libv` faz a busca de vizinhos (KNN)
sobre os vetores de referência.

## Arquitetura

```
            :9999
cliente ──▶ nginx (round-robin) ──▶ api1 (Fluxa)  ─┐
                                 ──▶ api2 (Fluxa)  ─┴─ cada uma mmapeia o índice (read-only)
```

- **Sem banco de dados** — os 3.000.000 de vetores de referência são estáticos e
  ficam em memória; nada de estado compartilhado.
- **KNN em C (`std.libv`), lógica em Fluxa** — o Fluxa parseia o JSON
  (`std.json2`), normaliza as 14 dimensões e chama `libv.kd_count(vec, 5, 0)`.
- **Índice KD-tree em `int16` (~89 MB), distância inteira exata** — as referências
  têm 4 casas decimais, então ×10000 cabe exatamente em int16; a distância
  euclidiana² é calculada em int64, sem erro de ponto flutuante. A busca é
  **exata** (sem aproximação).
- **Aquecimento no startup** — o índice é mmapeado e pré-tocado antes de o
  `/ready` responder 200, evitando pico de latência nas primeiras requisições.
- **Recursos** — 1 CPU / 340 MB no total (2 instâncias Fluxa + nginx).

Medições locais (1 core): 5-NN exato em **~0,23 ms/query**, com **100%** de
concordância com a busca exaustiva (brute-force).

## Endpoints (porta 9999)

- `GET /ready` → `200` quando o backend está pronto.
- `POST /fraud-score`
  ```jsonc
  // request
  { "id": "tx-1",
    "transaction": { "amount": 41.12, "installments": 2, "requested_at": "2026-03-11T18:45:53Z" },
    "customer":    { "avg_amount": 82.24, "tx_count_24h": 3, "known_merchants": ["MERC-016"] },
    "merchant":    { "id": "MERC-016", "mcc": "5411", "avg_amount": 60.25 },
    "terminal":    { "is_online": false, "card_present": true, "km_from_home": 29.23 },
    "last_transaction": null }
  // response
  { "approved": true, "fraud_score": 0.0 }
  ```

## Como rodar

Pré-requisitos: Docker + Docker Compose. O `references.json.gz` é baixado
automaticamente do [repositório do desafio](https://github.com/zanfranceschi/rinha-de-backend-2026)
durante o build e embutido na imagem como índice.

```bash
cd main
docker compose up --build      # clona o Fluxa, compila e gera o índice; sobe nginx + 2 instâncias
curl localhost:9999/ready      # -> 200
```

## Testar a carga (k6, em container)

Não precisa instalar o k6 — ele roda via Docker. **Dois comandos:**

```bash
docker compose build                                          # 1) build das imagens
docker compose --profile test up --abort-on-container-exit    # 2) sobe a stack + roda o k6
```

O serviço `k6` espera o `/ready`, dispara a carga (ramping até 900 req/s em 120s) e
imprime **p99 + score**; ao terminar, `--abort-on-container-exit` derruba tudo.

Ajustar a carga: `RATE=300 DURATION=20s docker compose --profile test up --abort-on-container-exit`.
Correção rápida (2 exemplos da spec): `docker compose --profile test run --rm k6 run /scripts/smoke.js`.


## Estrutura do repositório

- branch **`main`** — código-fonte (`src/`, `Dockerfile`, `nginx.conf`, testes k6).
- branch **`submission`** — apenas o necessário para rodar (`docker-compose.yml` +
  imagem pública), sem código-fonte.

## Licença

MIT.
