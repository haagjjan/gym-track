#!/usr/bin/env python3
"""Writes grafana/dashboards/start.json, the plain-language start page. Edit here, then run it."""

import json
from pathlib import Path

G = "gym_progress_tracker_"
SOURCE = {"type": "prometheus", "uid": "gpt-prometheus"}
GREEN, YELLOW, RED, BLUE = "green", "yellow", "red", "blue"
HOUR = 3600
panels = []


def steps(*pairs):
    return {"mode": "absolute", "steps": [{"color": c, "value": v} for v, c in pairs]}


def add(kind, title, text, x, y, w, h, targets, defaults, options, **extra):
    if isinstance(targets, str):
        targets = [(targets, title)]
    panels.append({
        "id": len(panels) + 1, "type": kind, "title": title, "description": text,
        "gridPos": {"x": x, "y": y, "w": w, "h": h}, "datasource": SOURCE,
        "targets": [{"refId": chr(65 + i), "datasource": SOURCE, "expr": e, "legendFormat": n,
                     "instant": kind != "timeseries", "range": kind == "timeseries", **extra.get("target", {})}
                    for i, (e, n) in enumerate(targets)],
        "fieldConfig": {"defaults": defaults, "overrides": []}, "options": options,
    })


def row(title, y):
    panels.append({"id": len(panels) + 1, "type": "row", "title": title, "collapsed": False,
                   "gridPos": {"x": 0, "y": y, "w": 24, "h": 1}, "panels": []})


def tile(title, text, x, y, w, expr, thresholds, unit="none", mappings=(), decimals=None, plain=False):
    defaults = {"unit": unit, "thresholds": thresholds, "mappings": list(mappings), "noValue": "No data",
                "color": {"mode": "thresholds"}}
    if decimals is not None:
        defaults["decimals"] = decimals
    add("stat", title, text, x, y, w, 4, expr, defaults,
        {"colorMode": "value" if plain else "background_solid", "graphMode": "none", "textMode": "value",
         "justifyMode": "center", "reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False}})


def words(**values):
    return [{"type": "value", "options": {
        key[1:]: {"text": text, "color": color, "index": i}
        for i, (key, (text, color)) in enumerate(values.items())}}]


# A missing value shows as its own text, never as a green tile.
def missing(text, color):
    return [{"type": "value", "options": {"-1": {"text": text, "color": color, "index": 0}}}]


def lines(title, text, x, y, w, h, targets, unit="short", bars=False):
    add("timeseries", title, text, x, y, w, h, targets,
        {"unit": unit, "min": 0, "noValue": "No data", "color": {"mode": "palette-classic"},
         "custom": {"drawStyle": "bars" if bars else "line", "fillOpacity": 60 if bars else 10,
                    "lineWidth": 1 if bars else 2, "showPoints": "never", "spanNulls": False}},
        {"legend": {"displayMode": "list", "placement": "bottom", "showLegend": len(targets) > 1},
         "tooltip": {"mode": "multi", "sort": "desc"}}, target={"interval": "1h"} if bars else {})


def requests(method, route, window):
    return (f'sum(increase({G}http_responses_total{{service="api",method="{method}",'
            f'route="{route}",status_class="2xx"}}[{window}])) or vector(0)')


UP = words(_0=("Down", RED), _1=("Working", GREEN))
up = steps((None, RED), (1, GREEN))
info = steps((None, BLUE))

row("Is everything working?", 0)
container = 'container_last_seen{{job="cadvisor",container_label_com_docker_compose_service="{0}"}}'
tile("App", "The website, its API and the web entry point are all running.", 0, 1, 6,
     '(max(up{job="api"}) or vector(0)) * ' + " * ".join(
         f'(clamp_max(count(time() - {container.format(s)} < 120), 1) or vector(0))' for s in ("web", "proxy")),
     up, mappings=UP)
tile("Database", "The place where all workouts are stored can be reached.", 6, 1, 6,
     'min(pg_up{job="postgres"}) or vector(0)', up, mappings=UP)
tile("Open problems", "Alerts that are active now. The list below names them. You also get them on Telegram.",
     12, 1, 6, 'count(ALERTS{alertstate="firing"}) or vector(0)',
     steps((None, GREEN), (1, RED)), mappings=words(_0=("None", GREEN)))
tile("Failed requests today", "Times in the last 24 hours when the server made a mistake. Single ones are not a "
     "problem, many are.", 18, 1, 6,
     f'round(sum(increase({G}http_responses_total{{service="api",status_class="5xx"}}[24h]))) or vector(0)',
     steps((None, GREEN), (1, YELLOW), (20, RED)))

row("Are the backups safe?", 5)
age = 'time() - max({0} > 0) or vector(-1)'
never = missing("None yet", YELLOW)
tile("Main backup", "Time since the last good backup on the second Mac mini. It runs every 6 hours.", 0, 6, 6,
     age.format("gym_backup_last_success_timestamp_seconds"),
     steps((None, GREEN), (13 * HOUR, YELLOW), (30 * HOUR, RED)), "s", mappings=never, decimals=0)
tile("NAS copy", "Time since the last checked copy on the NAS. It runs every night, and this number is updated with "
     "each main backup.", 6, 6, 6, age.format("gym_backup_nas_copy_timestamp_seconds"),
     steps((None, GREEN), (36 * HOUR, YELLOW), (60 * HOUR, RED)), "s", mappings=never, decimals=0)
tile("MacBook copy", "Time since the last extra copy on the MacBook. It only runs while the MacBook is awake, so a "
     "few days are fine.", 12, 6, 6, age.format("gym_backup_macbook_copy_timestamp_seconds"),
     steps((None, GREEN), (7 * 24 * HOUR, YELLOW)), "s", mappings=never, decimals=0)
tile("Last test restore", "Time since a backup was last restored as a test. Repeat it every few months.", 18, 6, 6,
     age.format("gym_backup_restore_test_last_success_timestamp_seconds"),
     steps((None, GREEN), (90 * 24 * HOUR, YELLOW), (180 * 24 * HOUR, RED)), "s", mappings=never, decimals=0)

row("Is it being used?", 10)
SETS, END = "/api/v1/workouts/:workoutId/exercises/:sessionExerciseId/sets", "/api/v1/workouts/:workoutId/end"
tile("Workouts today", "Finished in the last 24 hours. Approximate, because counting restarts with the app.",
     0, 11, 4, f'round({requests("POST", END, "24h")})', info, plain=True)
tile("Sets today", "In the last 24 hours. Approximate, because counting restarts with the app.",
     0, 15, 4, f'round({requests("POST", SETS, "24h")})', info, plain=True)
lines("Sets logged per hour", "Shows when people train.", 4, 11, 20, 8,
      [(requests("POST", SETS, "1h"), "Sets")], bars=True)

row("Is it fast?", 19)
bucket = f'{G}http_request_duration_seconds_bucket{{service="api"}}'
tile("Slow requests", "95 of 100 requests in the last hour were faster than this. Under half a second feels "
     "instant.", 0, 20, 4, f"histogram_quantile(0.95, sum by (le) (rate({bucket}[1h]))) >= 0 or vector(-1)",
     steps((None, GREEN), (0.5, YELLOW), (2, RED)), "s", mappings=missing("Quiet", BLUE), decimals=0)
panels[-1]["gridPos"]["h"] = 7
lines("Response time", "How long the app takes to answer.", 4, 20, 20, 7,
      [(f"histogram_quantile(0.5, sum by (le) (rate({bucket}[15m]))) >= 0", "Typical request"),
       (f"histogram_quantile(0.95, sum by (le) (rate({bucket}[15m]))) >= 0", "Slow request")], "s")

row("Does the server have room?", 27)
node = 'node_filesystem_{0}_bytes{{job="node",mountpoint="/"}}'
for i, (title, text, expr, warn, bad) in enumerate((
    ("Disk used", "Above 85% you get an alert.",
     f'100 * (1 - max({node.format("avail")}) / max({node.format("size")}))', 70, 85),
    ("Memory used", "High values are only a problem if the app is slow at the same time.",
     '100 * (1 - max(node_memory_MemAvailable_bytes{job="node"}) / max(node_memory_MemTotal_bytes{job="node"}))',
     80, 90),
    ("Processor used", "Average of the last 5 minutes. Short peaks are normal.",
     '100 * (1 - avg(rate(node_cpu_seconds_total{job="node",mode="idle"}[5m])))', 70, 90))):
    add("gauge", title, text, i * 8, 28, 8, 5, expr,
        {"unit": "percent", "min": 0, "max": 100, "decimals": 0, "noValue": "No data",
         "color": {"mode": "thresholds"}, "thresholds": steps((None, GREEN), (warn, YELLOW), (bad, RED))},
        {"reduceOptions": {"calcs": ["lastNotNull"], "fields": "", "values": False},
         "showThresholdLabels": False, "showThresholdMarkers": True})

row("Open problems", 33)
add("table", "Active alerts", "Empty means that nothing is wrong. The Telegram message says what to do first.",
    0, 34, 24, 6, 'ALERTS{alertstate="firing"}', {"noValue": "No open problems"}, {"showHeader": True},
    target={"format": "table"})
panels[-1]["transformations"] = [{"id": "organize", "options": {
    "excludeByName": {n: True for n in ("Time", "Value", "__name__", "alertstate", "job", "instance")},
    "renameByName": {"alertname": "Alert", "component": "Area", "severity": "Severity"}}}]

dashboard = {
    "uid": "gpt-start", "title": "Start: is GymTrack OK?", "tags": ["gymtrack"], "schemaVersion": 42, "version": 1,
    "description": "Everything green means nothing to do. Hover over the i of a tile for an explanation.",
    "editable": False, "graphTooltip": 1, "refresh": "1m", "timezone": "browser",
    "time": {"from": "now-24h", "to": "now"}, "templating": {"list": []}, "annotations": {"list": []},
    "links": [{"type": "link", "title": title, "url": f"/d/{uid}", "icon": "dashboard", "targetBlank": False}
              for title, uid in (("Details: app", "gpt-service-overview"), ("Details: server", "gpt-host-containers"),
                                 ("Details: database", "gpt-postgresql"))],
    "panels": panels,
}
target = Path(__file__).parent / "grafana" / "dashboards" / "start.json"
target.write_text(json.dumps(dashboard, indent=2, ensure_ascii=False) + "\n")
