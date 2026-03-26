# logspike

Detect error spikes in any log stream and fire alerts — Slack, PagerDuty, or any webhook. No Datadog. No ELK. ~250 lines of Node, zero dependencies.

## How it works

logspike maintains a rolling time window of error hits. Every matching log line is recorded with a timestamp. When the count inside the window crosses your threshold, it fires your alert — then waits a cooldown before firing again.

```
[ERROR] DB timeout      → window: ████░░░░ 4/10
[ERROR] DB timeout      → window: █████░░░ 5/10
[ERROR] Connection fail → window: ██████░░ 6/10
[ERROR] 500 on /api     → window: ███████░ 7/10
[ERROR] DB timeout      → window: ████████ 8/10
[ERROR] DB timeout      → window: █████████ 9/10
[ERROR] 500 on /checkout → SPIKE → fires Slack + PagerDuty
```

## Install

```bash
npm install -g logspike
# or npx:
npx logspike --file /var/log/app.log --threshold 10 --slack $SLACK_URL
```

## Usage

### Tail a file
```bash
logspike --file /var/log/app.log \
  --threshold 10 \
  --window 60 \
  --slack $SLACK_WEBHOOK_URL
```

### Pipe from any process (stdin mode)
```bash
node server.js 2>&1 | logspike --stdin \
  --threshold 5 \
  --window 30 \
  --webhook $WEBHOOK_URL

# Works with any language:
python app.py 2>&1 | logspike --stdin --threshold 10 --slack $SLACK_URL
gunicorn app:app 2>&1 | logspike --stdin --threshold 15 --pagerduty $PD_KEY
```

### Tail a systemd service (journald)
```bash
logspike --journald nginx \
  --threshold 20 \
  --window 60 \
  --slack $SLACK_URL \
  --pagerduty $PD_KEY
```

### Custom error pattern
```bash
# Only 5xx HTTP errors in nginx logs
logspike --file /var/log/nginx/access.log \
  --pattern " 5[0-9]{2} " \
  --threshold 30 \
  --window 60 \
  --webhook $WEBHOOK_URL

# Database-specific errors
logspike --file /var/log/postgres.log \
  --pattern "FATAL|deadlock|connection refused" \
  --threshold 5 \
  --window 30 \
  --slack $SLACK_URL
```

### Multiple outputs
```bash
logspike --file app.log \
  --threshold 10 \
  --slack $SLACK_URL \
  --pagerduty $PD_KEY \
  --webhook https://your-custom-endpoint.com/alert \
  --stdout
```

## All options

| Flag | Description | Default |
|---|---|---|
| `--file <path>` | Tail a log file | — |
| `--stdin` | Read from stdin (pipe mode) | — |
| `--journald <unit>` | Tail a systemd unit | — |
| `--pattern <regex>` | Match lines as errors | `error\|fatal\|exception\|panic` |
| `--window <secs>` | Rolling window size | `60` |
| `--threshold <n>` | Errors to trigger alert | `10` |
| `--cooldown <secs>` | Min gap between alerts | same as window |
| `--sample-lines <n>` | Lines to include in alert | `5` |
| `--slack <url>` | Slack incoming webhook URL | — |
| `--webhook <url>` | Generic HTTP POST webhook | — |
| `--pagerduty <key>` | PagerDuty routing key | — |
| `--stdout` | Print alerts to stdout as JSON | — |

## Alert payload

For `--webhook` targets, logspike sends:

```json
{
  "event": "spike",
  "errors_in_window": 14,
  "window_seconds": 60,
  "threshold": 10,
  "source": "file:/var/log/app.log",
  "sample_lines": [
    "[ERROR] 2026-03-27T14:02:11 DB connection refused",
    "[ERROR] 2026-03-27T14:02:13 Timeout after 30s"
  ],
  "fired_at": "2026-03-27T14:02:15.000Z"
}
```

---

## Deploy guides

### Railway

1. Create a new Railway project and connect your repo
2. Set environment variables in the Railway dashboard:
   ```
   SLACK_URL=https://hooks.slack.com/services/...
   ```
3. Set the start command:
   ```
   logspike --file /var/log/app.log --threshold 10 --slack $SLACK_URL
   ```
   Or in pipe mode if logspike runs alongside your app:
   ```
   node server.js 2>&1 | logspike --stdin --threshold 10 --slack $SLACK_URL
   ```

### Render

1. Create a Background Worker service (not a Web Service)
2. Set build command: `npm install -g logspike`
3. Set start command:
   ```
   logspike --file /var/log/app.log --threshold 10 --slack $SLACK_URL
   ```
4. Add environment variables in the Render dashboard

### Fly.io

```toml
# fly.toml
[processes]
  app    = "node server.js"
  watcher = "node server.js 2>&1 | logspike --stdin --threshold 10 --slack $SLACK_URL"
```

Or run as a separate Fly machine alongside your main app.

### Docker

```dockerfile
FROM node:20-slim
RUN npm install -g logspike
# pipe your app through logspike:
CMD ["sh", "-c", "node server.js 2>&1 | logspike --stdin --threshold 10 --slack $SLACK_URL"]
```

Or as a sidecar in docker-compose:

```yaml
services:
  app:
    image: myapp
    logging:
      driver: "json-file"
      options:
        max-size: "10m"

  logspike:
    image: node:20-slim
    command: >
      sh -c "npm install -g logspike &&
             logspike --file /var/log/app.log
               --threshold 10
               --slack $$SLACK_URL"
    volumes:
      - app-logs:/var/log
    environment:
      - SLACK_URL
```

### Bare VPS / systemd service

```ini
# /etc/systemd/system/logspike.service
[Unit]
Description=logspike — error spike detector
After=network.target

[Service]
Type=simple
ExecStart=/usr/local/bin/logspike \
  --journald myapp \
  --threshold 10 \
  --window 60 \
  --slack ${SLACK_URL} \
  --pagerduty ${PD_KEY}
EnvironmentFile=/etc/logspike.env
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
# /etc/logspike.env
SLACK_URL=https://hooks.slack.com/services/...
PD_KEY=your-pagerduty-routing-key

systemctl enable logspike
systemctl start logspike
systemctl status logspike
```

---

## Exit codes

| Code | Meaning |
|---|---|
| `0` | Clean shutdown (SIGINT/SIGTERM) |
| `1` | Runtime error (file disappeared, journalctl died) |
| `2` | Bad arguments |

## License

MIT