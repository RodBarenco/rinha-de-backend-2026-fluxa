// k6 load test for the Rinha 2026 Fluxa backend.
// Runs containerized via docker compose (profile "test") against http://lb:9999,
// or on the host from this folder (k6 run loadtest.js).
//
// Mirrors the official profile (ramping-arrival-rate -> 900 req/s over 120s) and
// prints p99 + the same score the grader computes.

import http from 'k6/http';
import { check, sleep } from 'k6';
import { SharedArray } from 'k6/data';
import { Counter } from 'k6/metrics';
import exec from 'k6/execution';

const URL      = __ENV.URL      || 'http://localhost:9999';
const FILE     = __ENV.TESTDATA || 'payloads.json';
const RATE     = parseInt(__ENV.RATE || '900', 10);
const DURATION = __ENV.DURATION || '120s';

const data = new SharedArray('data', function () {
  const raw = JSON.parse(open(FILE.charAt(0) === '/' ? FILE : './' + FILE));
  if (Array.isArray(raw)) return raw.map(r => ({ req: r, exp: null }));
  return raw.entries.map(e => ({ req: e.request, exp: e.expected_approved }));
});

const tp = new Counter('tp_count');
const tn = new Counter('tn_count');
const fp = new Counter('fp_count');
const fn = new Counter('fn_count');
const errs = new Counter('error_count');

export const options = {
  summaryTrendStats: ['p(95)', 'p(99)', 'avg', 'max'],
  systemTags: ['status', 'method'],
  scenarios: {
    default: {
      executor: 'ramping-arrival-rate',
      startRate: 1,
      timeUnit: '1s',
      preAllocatedVUs: 100,
      maxVUs: 300,
      gracefulStop: '10s',
      stages: [{ duration: DURATION, target: RATE }],
    },
  },
};

// Wait until the API answers /ready before generating load.
export function setup() {
  for (let i = 0; i < 60; i++) {
    const r = http.get(`${URL}/ready`);
    if (r.status >= 200 && r.status < 300) { console.log(`API ready at ${URL}`); return; }
    sleep(2);
  }
  throw new Error(`API not ready at ${URL}`);
}

export default function () {
  const e = data[exec.scenario.iterationInTest % data.length];
  const res = http.post(`${URL}/fraud-score`, JSON.stringify(e.req), {
    headers: { 'Content-Type': 'application/json' },
    timeout: '2001ms',
  });

  let body = null;
  let ok = res.status === 200;
  if (ok) { try { body = JSON.parse(res.body); } catch (_) { ok = false; } }

  check(res, {
    'status is 200': () => res.status === 200,
    'has fraud_score': () => body !== null && body.fraud_score !== undefined,
    'has approved': () => body !== null && typeof body.approved === 'boolean',
  });

  if (!ok) { errs.add(1); return; }
  if (e.exp !== null) {
    if (e.exp === body.approved) { if (body.approved) tn.add(1); else tp.add(1); }
    else { if (body.approved) fn.add(1); else fp.add(1); }
  }
}

export function handleSummary(data) {
  const K = 1000, T_MAX = 1000, P99_MIN = 1, P99_MAX = 2000;
  const EPS_MIN = 0.001, BETA = 300, TX_CUT = 0.15, CUT = -3000;

  const hd = data.metrics.http_req_duration;
  const p99 = hd ? hd.values['p(99)'] : 0;
  const g = (m) => (data.metrics[m] ? data.metrics[m].values.count : 0);
  const tpv = g('tp_count'), tnv = g('tn_count'), fpv = g('fp_count'),
        fnv = g('fn_count'), ev = g('error_count');
  const N = tpv + tnv + fpv + fnv + ev;
  const total = data.metrics.http_reqs ? data.metrics.http_reqs.values.count : N;
  const labeled = (tpv + tnv + fpv + fnv) > 0;

  const E = fpv * 1 + fnv * 3 + ev * 5;
  const failures = fpv + fnv + ev;
  const eps = N > 0 ? E / N : 0;
  const failRate = N > 0 ? failures / N : 0;

  let p99Score;
  if (!p99 || p99 <= 0) p99Score = 0;
  else if (p99 > P99_MAX) p99Score = CUT;
  else p99Score = K * Math.log10(T_MAX / Math.max(p99, P99_MIN));

  let detScore = null;
  if (labeled) {
    if (failRate > TX_CUT) detScore = CUT;
    else detScore = K * Math.log10(1 / Math.max(eps, EPS_MIN)) - BETA * Math.log10(1 + E);
  }

  const L = ['', '────────────────────────────────────────────────'];
  L.push(`  requests:        ${total}`);
  L.push(`  http errors:     ${ev}`);
  L.push(`  p99:             ${p99 ? p99.toFixed(3) : 'n/a'} ms`);
  L.push(`  p99 score:       ${p99Score.toFixed(1)}  (max +3000 at p99<=1ms; -3000 if >2000ms)`);
  if (labeled) {
    L.push('  ── detection ──');
    L.push(`  TP ${tpv}  TN ${tnv}  FP ${fpv}  FN ${fnv}`);
    L.push(`  failure rate:    ${(failRate * 100).toFixed(3)}%  (-3000 if >15%)`);
    L.push(`  weighted E:      ${E}  (FP*1 + FN*3 + Err*5)`);
    L.push(`  detection score: ${detScore.toFixed(1)}`);
    L.push(`  FINAL SCORE:     ${(p99Score + detScore).toFixed(1)}   (range -6000..+6000)`);
  } else {
    L.push('  (payloads sem expected_approved -> latência/throughput/erros apenas.');
    L.push('   Para o score de detecção, use TESTDATA=<test-data.json oficial>.)');
  }
  L.push('────────────────────────────────────────────────', '');
  return { stdout: L.join('\n') };
}
