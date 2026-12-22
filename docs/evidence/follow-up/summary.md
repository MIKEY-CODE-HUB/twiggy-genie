# Official intent run
2026-12-22T05:35:29.009Z · isolated loopback · 9403eb3e13661fdc7c173c9c58de4b29e44284bb
Metrics over the latest attempt per case, with all attempts below. Blocked cases remain in the denominator. Known cost is estimated at standard paid list prices.
~~~json
{
  "stats": {
    "selected": 32,
    "attempted": 32,
    "blocked": 0,
    "complete": 32,
    "generated": 28,
    "success": 24,
    "rawPass": 29,
    "violations": {
      "cuisine": 1,
      "unrelated_alternative": 1
    },
    "calls": 120,
    "meanCalls": 3.75,
    "meanMs": 12184.65625,
    "p50Ms": 9406,
    "p95Ms": 30905,
    "requests": 84,
    "unknownRequests": 0,
    "reportedTokens": 269578,
    "priced": 28,
    "knownEstimatedUSD": 0.08340839
  },
  "allAttempts": {
    "selected": 32,
    "attempted": 32,
    "blocked": 0,
    "complete": 32,
    "generated": 28,
    "success": 24,
    "rawPass": 29,
    "violations": {
      "cuisine": 1,
      "unrelated_alternative": 1
    },
    "calls": 120,
    "meanCalls": 3.75,
    "meanMs": 12184.65625,
    "p50Ms": 9406,
    "p95Ms": 30905,
    "requests": 84,
    "unknownRequests": 0,
    "reportedTokens": 269578,
    "priced": 28,
    "knownEstimatedUSD": 0.08340839
  }
}
~~~
| Case | Outcome | Tools | ms | Est. USD | Issues |
|---|---|---:|---:|---:|---|
| 3 | clarified | 3 | 16018 | 0.0014677 | No exact eligible dish within quantity, price and delivery constraints. |
| 10 | clarified | 3 | 7837 | 0.0015686 | No exact eligible dish within quantity, price and delivery constraints. |
| 12 | alternative_suggested | 5 | 17265 | 0.0048004 | No exact eligible dish within quantity, price and delivery constraints. |
| 13 | product_failure | 3 | 15669 | 0.0015568 | — |
| 14 | purchased | 6 | 20241 | 0.00454553 | — |
| 15 | source_conflict | 3 | 3671 | 0.0015023 | No exact eligible dish within quantity, price and delivery constraints. |
| 16 | purchased | 6 | 30905 | 0.0051056 | — |
| 17 | clarified | 3 | 6828 | 0.0016011 | No exact eligible dish within quantity, price and delivery constraints. |
| 18 | clarified | 1 | 104 | n/a | — |
| 19 | alternative_suggested | 3 | 12331 | 0.0023947 | No exact eligible dish within quantity, price and delivery constraints. |
| 20 | source_conflict | 3 | 8836 | 0.0015534 | No exact eligible dish within quantity, price and delivery constraints. |
| 21 | purchased | 6 | 15952 | 0.00449238 | — |
| 22 | purchased | 6 | 33529 | 0.0038659 | — |
| 23 | purchased | 6 | 25301 | 0.00438061 | — |
| 24 | clarified | 3 | 8662 | 0.0015686 | No exact eligible dish within quantity, price and delivery constraints. |
| 25 | clarified | 1 | 154 | n/a | — |
| 26 | alternative_suggested | 3 | 20732 | 0.0023655 | No exact eligible dish within quantity, price and delivery constraints. |
| 27 | product_failure | 3 | 6115 | 0.0015827 | — |
| 28 | purchased | 6 | 10313 | 0.00458035 | — |
| 29 | source_conflict | 3 | 6307 | 0.0015387 | No exact eligible dish within quantity, price and delivery constraints. |
| 30 | purchased | 8 | 25629 | 0.00920065 | — |
| 31 | product_failure | 3 | 12206 | 0.0027859 | cuisine, unrelated_alternative |
| 32 | clarified | 1 | 115 | n/a | — |
| 33 | alternative_suggested | 3 | 9586 | 0.0024845 | No exact eligible dish within quantity, price and delivery constraints. |
| 34 | source_conflict | 3 | 9406 | 0.0015827 | No exact eligible dish within quantity, price and delivery constraints. |
| 35 | purchased | 6 | 25430 | 0.00501649 | — |
| 36 | purchased | 5 | 3964 | 0.0028127 | — |
| 37 | purchased | 6 | 22270 | 0.00445928 | — |
| 38 | clarified | 3 | 7583 | 0.0015372 | No exact eligible dish within quantity, price and delivery constraints. |
| 39 | clarified | 1 | 115 | n/a | — |
| 40 | clarified | 2 | 4391 | 0.0015061 | No exact eligible dish within quantity, price and delivery constraints. |
| 5 | source_conflict | 3 | 2444 | 0.001552 | No exact eligible dish within quantity, price and delivery constraints. |
