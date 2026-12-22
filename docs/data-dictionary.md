# Research export: data dictionary

Each finished ride can be downloaded from its report page, or directly from the API:

- `GET /sessions/{id}/export.csv`: a CSV file (opens in Excel, R, pandas)
- `GET /sessions/{id}/export.json`: the same rows as a JSON list

There is **one row per event**, oldest first. No video or audio is ever recorded,
and the rider's first name is **not** in the export: only the pseudonym.

## Columns

| Column | Type | Meaning |
|---|---|---|
| `session_id` | integer | The ride's number in the database. |
| `rider` | text | The rider's pseudonym, e.g. `R-0042`. Empty if staff didn't pick a rider. |
| `timestamp` | ISO 8601, UTC | When the event happened, e.g. `2026-12-20T10:03:00+00:00`. |
| `minutes_from_start` | number (0.1 min) | Minutes since the ride started. Easier to plot than timestamps. |
| `type` | text | The kind of event (see below). |
| `value` | JSON object | The event's details. In the CSV it is JSON text, in the JSON export an object. |

## Event types and their `value`

| `type` | How often | `value` fields |
|---|---|---|
| `cadence` | every 10 s during the ride | `rpm` (integer, 0 to 200): pedal turns per minute. 0 = not pedaling. `simulated`: `true` if it came from the simulator slider, not a sensor (**exclude these rows from analysis**). |
| `hr` | every 10 s while a heart-rate sensor is on | `bpm` (integer, 30 to 230). **Supporting information only**: unreliable for riders on beta-blockers. `simulated`: as for `cadence`. |
| `exertion` | every 3 min (check-in), or when staff ask | `level`: 1 Very easy, 2 Easy, 3 Moderate, 4 Hard, 5 Very hard; `null` = no answer within 30 s (never a penalty). |
| `connection` | every 10 s per phone | `role` (`companion` or `rider`), `quality` (`good`, `weak`, `poor`), `video` (`full`, `low`, `off`), `round_trip_ms`, `loss_percent`, `rejoins` (times the phone lost the link and came back), `simulated` (`true` while staff were simulating a bad connection: **exclude these rows from analysis**). |
| `alert` | when staff press "Noted" on a soft-limit alert | `key`, `kind` (`check`: the rider missed a check-in, `rest` or `time-up`), `message`, `noted` (`true`). |
| `stop` | once, at the end | `reason` (`finished`, `chest-pain`, `dizziness`, `breathlessness`, `pallor-sweating`, `confusion`, `rider-asked`), `early` (`true` for a red-flag stop). |

## Ride-level fields (in the report, not in the event rows)

Mood before and after (1 Very sad … 5 Very happy), the soft limits staff set
(`max_duration_min`, `exertion_ceiling`), and the start and end times are on
the ride itself: `GET /sessions/{id}/report`.

## Example (Python)

```python
import pandas as pd, json
events = pd.read_csv("ride-1-events.csv")
cadence = events[events.type == "cadence"]
cadence["rpm"] = cadence.value.map(lambda v: json.loads(v)["rpm"])
cadence.plot(x="minutes_from_start", y="rpm")
```
