# Checkpoint 0.3.1 performance measurements

Windows x64 GNU build, December 2026. All measurements used generated data and temporary directories. No personal files, profiles or workspace windows were enumerated. Tests ran alongside development tasks. Times are observations from individual runs, with no statistical confidence interval. The reference EliteBook was not independently benchmarked.

## Protected library

Run `cargo test --locked --bin checkpoint -- --ignored --nocapture measure_scale benchmark_library --test-threads=1` in src-tauri. These are **debug** measurements. The scale fixture writes ten manual records per project with one synthetic resource each, then requests Home, a normalized text search and an exact tag. Each query returns IDs and revisions. Page time includes reading at most 40 summaries for the text search. It excludes WebView rendering. Each scale extends the preceding library, so earlier rows can remain cached.

| Checkpoints | Home query | Text query | Exact tag after search | First text page |
| ---: | ---: | ---: | ---: | ---: |
| 10 | 2.54 ms | 8.53 ms | 3.33 ms | 1.32 ms |
| 100 | 7.54 ms | 58.22 ms | 17.26 ms | 23.97 ms |
| 1,000 | 47.46 ms | 578.57 ms | 141.44 ms | 39.97 ms |
| 5,000 | 169.51 ms | 2.80 s | 737.64 ms | 41.33 ms |
| 10,000 | 481.11 ms | 5.45 s | 1.68 s | 51.64 ms |

The largest text query returned 3,439 results. Its tag filter matched exactly 1,000. In an earlier run with the 4,096-row cache, the 10,000-record tag scan took 3.15 s. Repeating a forward scan evicted previously cached rows before revisiting them. The revised cache evicts progressively above 12,288 entries or 12 MiB of protected input. The byte limit is a proxy for cache size. It excludes decrypted structure overhead. Privacy mode bypasses it. The runs differed in machine load. Avoid treating this as proof of a fixed speedup.

A second fixture had 100 projects, 1,000 saves, 11,000 references and 8 KiB of synthetic thumbnail text per save. Eager reading took 6.899 s and produced 10,956,101 JSON bytes. The initial library request took 122.20 ms and produced 273,921 bytes. The request includes 40 summaries. The selected detail loads separately. A protected single-result search took 635.40 ms initially and 146.82 ms warm. The benchmark preceded the final addition of per-project count and last capture fields.

## SQLite journal experiment

| Journal | 100 independent small protected commits | Online copy |
| --- | ---: | ---: |
| DELETE | 1.330 s | 26.02 ms |
| WAL | 461.91 ms | 27.27 ms |

Both temporary copies passed integrity and value checks. A separate run saw 1.032 s and 297 ms respectively for 100 writes. These small synthetic commits favor WAL. Production keeps its current journal behavior. A change would need testing with the browser host, editor host, power interruption, checkpoint starvation and rollback copies including sidecars. A write-heavy fixture alone cannot establish a safe default.

## Desktop startup

The isolated desktop harness started each binary twice under a fresh LOCALAPPDATA and WebView2 profile. The first round included the onboarding Skip action. The second reused only that disposable profile. Elapsed time includes enabling UI Automation, polling at 750 ms intervals and locating Continue working. The samples are upper-level workflow timings, with no separate time-to-interactive instrumentation.

| Windows build | First Home | Repeat Home | Native host working sets | Host CPU over 4 s |
| --- | ---: | ---: | --- | --- |
| Debug with custom protocol | 8,875 ms | 2,548 ms | 34.3 / 33.9 MiB | 0.00% / 0.00% |
| Release before the final receipt cleanup patch | 5,326 ms | 2,534 ms | 26.9 / 26.6 MiB | 0.00% / 0.00% |
| Final release after receipt cleanup | 3,096 ms | 1,769 ms | 27.0 / 26.6 MiB | 0.00% / 0.00% |

CPU percentages refer to one core over a short sample rounded to two decimals. WebView2 children are excluded from CPU and working sets. This evidence cannot establish a sub-two-second startup or a total application memory budget.

## Native restore fixture

The opt-in Windows test reused two distinct windows in 1.818 s combined under concurrent build load. Positioning was disabled for this reuse scenario. A separate fixture exercises placement and thumbnail capture on its own window. The headless launch remained unconfirmed and cancellation was observed.

## Rendering and remaining measurements

Headless Chrome used the production assets with a synthetic IPC adapter. The 30-frame scrolling sample measured about 500 ms with glass and 1,000 ms with Solid Dark during the first successful expanded matrix. These timings are host-load sensitive. They do not measure GPU cost on a user's desktop.

The measurements do not isolate real workspace capture, app launch, real restore preview, memory pressure from many full images, sustained CPU on reference hardware or input-to-paint latency. Large cold searches remain an optimization priority. Keep bounded pages and avoid using a decoded full library as initial UI state. Future runs should separate concurrent compilation, repeat each workload and report median and high-percentile times.
