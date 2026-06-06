import http from 'k6/http';
import { check } from 'k6';

const URL = __ENV.URL || 'http://localhost:9999';
export const options = { vus: 1, iterations: 1, summaryTrendStats: ['p(99)'] };

const legit = {"id":"tx-1329056812","transaction":{"amount":41.12,"installments":2,"requested_at":"2026-03-11T18:45:53Z"},"customer":{"avg_amount":82.24,"tx_count_24h":3,"known_merchants":["MERC-003","MERC-016"]},"merchant":{"id":"MERC-016","mcc":"5411","avg_amount":60.25},"terminal":{"is_online":false,"card_present":true,"km_from_home":29.23},"last_transaction":null};
const fraud = {"id":"tx-3330991687","transaction":{"amount":9505.97,"installments":10,"requested_at":"2026-03-14T05:15:12Z"},"customer":{"avg_amount":81.28,"tx_count_24h":20,"known_merchants":["MERC-008","MERC-007","MERC-005"]},"merchant":{"id":"MERC-068","mcc":"7802","avg_amount":54.86},"terminal":{"is_online":false,"card_present":true,"km_from_home":952.27},"last_transaction":null};

export default function () {
  const ready = http.get(`${URL}/ready`);
  check(ready, { '/ready is 2xx': r => r.status >= 200 && r.status < 300 });

  const h = { headers: { 'Content-Type': 'application/json' } };
  const r1 = http.post(`${URL}/fraud-score`, JSON.stringify(legit), h);
  const b1 = r1.status === 200 ? JSON.parse(r1.body) : {};
  check(r1, {
    'legit: 200':            () => r1.status === 200,
    'legit: approved=true':  () => b1.approved === true,
    'legit: fraud_score=0':  () => b1.fraud_score === 0,
  });
  console.log(`legit -> ${r1.body}`);

  const r2 = http.post(`${URL}/fraud-score`, JSON.stringify(fraud), h);
  const b2 = r2.status === 200 ? JSON.parse(r2.body) : {};
  check(r2, {
    'fraud: 200':            () => r2.status === 200,
    'fraud: approved=false': () => b2.approved === false,
    'fraud: fraud_score=1':  () => b2.fraud_score === 1,
  });
  console.log(`fraud -> ${r2.body}`);
}
