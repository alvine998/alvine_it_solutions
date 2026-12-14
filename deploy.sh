#!/usr/bin/env bash
set -euo pipefail

# ──────────────────────────────────────────────
# Alvine IT Solution — Auto Deploy Script
# Usage:
#   ./deploy.sh              Deploy (blue-green swap)
#   ./deploy.sh --setup      First-time setup (build + start active stack)
#   ./deploy.sh --server     Rebuild server only
#   ./deploy.sh --full       Full rebuild (active stack, no cache)
#   ./deploy.sh --status     Show service status
#   ./deploy.sh --logs       Tail all logs
#   ./deploy.sh --down       Stop all services
#   ./deploy.sh --rollback   Switch back to previous frontend
#   ./deploy.sh --heal       Fix proxy→stopped-slot mismatch (no build)
# ──────────────────────────────────────────────

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PROXY_CONF="nginx/conf.d/default.conf"
UPSTREAM_CONF="nginx/conf.d/active-slot.inc"
PROXY_URL="http://127.0.0.1:3025"
COMPOSE="docker compose"
HEALTH_TIMEOUT=60
VERIFY_TIMEOUT=15
LOCK_DIR="/tmp/alvine-deploy.lock"
LOCK_ACQUIRED=0

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

info()  { echo -e "${CYAN}[INFO]${NC}  $*"; }
ok()    { echo -e "${GREEN}[OK]${NC}    $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC}  $*"; }
err()   { echo -e "${RED}[ERR]${NC}   $*"; }

# ── Concurrency lock ─────────────────────────

acquire_lock() {
  if mkdir "$LOCK_DIR" 2>/dev/null; then
    echo "$$" > "$LOCK_DIR/pid"
    LOCK_ACQUIRED=1
    trap release_lock EXIT INT TERM
    return 0
  fi

  local old_pid
  old_pid=$(cat "$LOCK_DIR/pid" 2>/dev/null || true)
  if [ -n "$old_pid" ] && ! kill -0 "$old_pid" 2>/dev/null; then
    warn "Removing stale deploy lock (PID $old_pid no longer running)"
    rm -rf "$LOCK_DIR"
    mkdir "$LOCK_DIR"
    echo "$$" > "$LOCK_DIR/pid"
    LOCK_ACQUIRED=1
    trap release_lock EXIT INT TERM
    return 0
  fi

  err "Another deploy is already running (PID ${old_pid:-unknown}). If stuck, remove $LOCK_DIR."
  exit 1
}

release_lock() {
  if [ "$LOCK_ACQUIRED" -eq 1 ]; then
    rm -rf "$LOCK_DIR" 2>/dev/null || true
    LOCK_ACQUIRED=0
  fi
}

# ── Pre-flight checks ────────────────────────

preflight() {
  if ! command -v docker &>/dev/null; then
    err "Docker is not installed."
    exit 1
  fi

  if ! docker compose version &>/dev/null; then
    err "Docker Compose V2 is required."
    exit 1
  fi

  if [ ! -f "$PROXY_CONF" ]; then
    err "Missing $PROXY_CONF — cannot configure reverse proxy."
    exit 1
  fi

  if [ ! -f "$UPSTREAM_CONF" ]; then
    warn "Missing $UPSTREAM_CONF — initializing to blue."
    write_slot "blue"
  fi

  if [ ! -f .env ]; then
    warn ".env file not found. Copying from .env.example..."
    if [ -f .env.example ]; then
      cp .env.example .env
      warn "Edit .env with real secrets before server can connect."
    else
      err "No .env or .env.example found. Create .env with MONGODB_URI."
      exit 1
    fi
  fi
}

# ── Slot helpers ─────────────────────────────

other_slot() {
  if [ "$1" = "blue" ]; then
    echo "green"
  else
    echo "blue"
  fi
}

current_slot() {
  local slot
  slot=$(grep -oE 'app-(blue|green)' "$UPSTREAM_CONF" 2>/dev/null | head -1 | sed 's/app-//') || true
  if [ "$slot" = "blue" ] || [ "$slot" = "green" ]; then
    echo "$slot"
  else
    echo "blue"
  fi
}

# Atomically update active-slot.inc inside the bind-mounted nginx/conf.d/ directory
write_slot() {
  local to="$1"
  if [ "$to" != "blue" ] && [ "$to" != "green" ]; then
    err "Invalid slot: '$to' (must be 'blue' or 'green')"
    return 1
  fi
  local tmp="${UPSTREAM_CONF}.tmp.$$"
  printf 'set $app_backend "http://app-%s:80";\n' "$to" > "$tmp"
  mv -f "$tmp" "$UPSTREAM_CONF"
}

is_service_running() {
  local service="$1"
  local cid running
  cid=$($COMPOSE ps -q "$service" 2>/dev/null | head -1 || true)
  if [ -z "${cid:-}" ]; then
    return 1
  fi
  running=$(docker inspect --format='{{.State.Running}}' "$cid" 2>/dev/null || echo "false")
  [ "$running" = "true" ]
}

ensure_nginx() {
  # No-op when nginx is already running with up-to-date compose config;
  # starts or recreates nginx if stopped or if volume mounts changed.
  $COMPOSE up -d --no-deps nginx
  wait_healthy "nginx" 30
}

nginx_reload() {
  ensure_nginx || return 1
  info "Validating and reloading nginx..."
  if ! $COMPOSE exec -T nginx nginx -t 2>/dev/null; then
    err "nginx -t failed — config invalid, not reloading."
    $COMPOSE exec -T nginx nginx -t || true
    return 1
  fi
  $COMPOSE exec -T nginx nginx -s reload
}

# ── Verify nginx actually serves expected slot ──
# Checks both HTTP 2xx AND X-App-Slot header before stopping the old slot,
# preventing false-positive checks when nginx still points to the old slot.

verify_proxy() {
  local expected_slot="${1:-}"
  local timeout="${2:-$VERIFY_TIMEOUT}"

  if [ -n "$expected_slot" ]; then
    info "Verifying nginx serves app-$expected_slot (max ${timeout}s)..."
  else
    info "Verifying nginx serves frontend (max ${timeout}s)..."
  fi

  for _ in $(seq 1 "$timeout"); do
    local headers status slot
    if headers=$(curl -sS --max-time 3 -D - -o /dev/null "$PROXY_URL/" 2>/dev/null); then
      status=$(printf '%s\n' "$headers" | awk 'NR==1 {print $2}')
      slot=$(printf '%s\n' "$headers" | awk -F': ' 'tolower($1)=="x-app-slot" {gsub(/\r/,"",$2); print tolower($2); exit}')
      if [[ "$status" =~ ^2[0-9][0-9]$ ]]; then
        if [ -z "$expected_slot" ] || [ "$slot" = "$expected_slot" ]; then
          ok "Proxy verification passed (HTTP $status, slot=${slot:-unknown})"
          return 0
        fi
      fi
    fi
    sleep 1
  done

  if [ -n "$expected_slot" ]; then
    err "Proxy verification failed — expected HTTP 2xx with X-App-Slot: $expected_slot from $PROXY_URL/"
  else
    err "Proxy verification failed — $PROXY_URL/ did not return 2xx"
  fi
  return 1
}

# ── Wait for container health ─────────────────

wait_healthy() {
  local service="$1"
  local timeout="${2:-$HEALTH_TIMEOUT}"
  info "Waiting for $service to become healthy (max ${timeout}s)..."

  local cid=""
  for _ in $(seq 1 "$timeout"); do
    cid=$($COMPOSE ps -q "$service" 2>/dev/null | head -1 || true)
    if [ -n "$cid" ]; then
      local state status
      state=$(docker inspect --format='{{.State.Status}}' "$cid" 2>/dev/null || echo "unknown")
      if [ "$state" = "exited" ] || [ "$state" = "dead" ]; then
        err "$service container exited unexpectedly (state=$state)"
        $COMPOSE logs --tail=30 "$service" || true
        return 1
      fi

      status=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' "$cid" 2>/dev/null || echo "unknown")
      if [ "$status" = "healthy" ]; then
        ok "$service is healthy"
        return 0
      fi
      if [ "$status" = "no-healthcheck" ] && [ "$state" = "running" ]; then
        ok "$service is running (no healthcheck)"
        return 0
      fi
    fi
    sleep 1
  done

  err "$service failed health check after ${timeout}s"
  $COMPOSE logs --tail=30 "$service" || true
  if [ -n "${cid:-}" ]; then
    docker inspect --format='Health log: {{json .State.Health.Log}}' "$cid" 2>/dev/null | head -c 2000 || true
    echo ""
  fi
  return 1
}

# ── Heal: ensure live slot + nginx are running and aligned ──

heal_live_slot() {
  local live other
  live=$(current_slot)
  other=$(other_slot "$live")

  if is_service_running "app-$live" && is_service_running "nginx"; then
    if verify_proxy "$live" 5 2>/dev/null; then
      return 0
    fi
  fi

  warn "Live slot app-$live or nginx is not serving — healing..."

  if ! is_service_running "app-$live"; then
    $COMPOSE up -d --no-deps "app-$live" 2>/dev/null || true
  fi

  if wait_healthy "app-$live" 30 2>/dev/null; then
    if nginx_reload 2>/dev/null && verify_proxy "$live" 10 2>/dev/null; then
      ok "Healed: app-$live is healthy and serving"
      return 0
    fi
  fi

  # Live slot won't heal — try the other slot and flip proxy
  warn "app-$live failed to heal — trying app-$other..."
  if ! is_service_running "app-$other"; then
    $COMPOSE up -d --no-deps "app-$other" 2>/dev/null || true
  fi

  if ! wait_healthy "app-$other" 30; then
    err "Heal failed: neither app-blue nor app-green is healthy"
    $COMPOSE ps -a || true
    return 1
  fi

  warn "Switching traffic $live → $other to restore service"
  write_slot "$other" || return 1
  nginx_reload || return 1
  if verify_proxy "$other" 10; then
    ok "Healed: traffic switched to app-$other"
    return 0
  fi

  err "Heal: switched to $other but proxy still not serving"
  return 1
}

# ── Commands ──────────────────────────────────

cmd_setup() {
  acquire_lock
  preflight

  local live
  live=$(current_slot)
  info "First-time setup — building server and app-$live..."
  $COMPOSE build server "app-$live"
  ok "Build complete"

  info "Starting server..."
  $COMPOSE up -d server
  wait_healthy "server" || warn "Server not healthy yet — check logs with ./deploy.sh --logs"

  info "Starting app-$live..."
  $COMPOSE up -d --no-deps "app-$live"
  wait_healthy "app-$live" || {
    err "app-$live failed to start."
    exit 1
  }

  write_slot "$live"
  ensure_nginx || warn "Nginx not healthy yet — check logs with ./deploy.sh --logs"
  verify_proxy "$live" 15 || warn "Setup: proxy not serving yet"

  echo ""
  ok "Setup complete!"
  info "Live slot:  $live"
  info "Nginx:      http://localhost:3025"
  info "API server: port 4005"
}

cmd_deploy() {
  acquire_lock
  preflight

  # Auto-heal before deploy — prevents deploying on top of a down site
  heal_live_slot || warn "Pre-deploy heal had issues — continuing anyway..."

  if git rev-parse --is-inside-work-tree &>/dev/null; then
    info "Pulling latest code..."
    local branch
    branch=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "main")
    git pull origin "$branch" --ff-only || warn "Git pull failed. Continuing with local code."
  fi

  local current target
  current=$(current_slot)
  target=$(other_slot "$current")

  info "Current live: ${GREEN}$current${NC}"
  info "Deploying to: ${YELLOW}$target${NC}"

  info "Rebuilding server..."
  $COMPOSE build server
  $COMPOSE up -d --no-deps server
  wait_healthy "server" || {
    err "Server failed to start. Aborting deploy."
    exit 1
  }

  info "Building app-$target..."
  $COMPOSE build "app-$target"

  info "Starting app-$target..."
  $COMPOSE up -d --force-recreate --no-deps "app-$target"

  wait_healthy "app-$target" || {
    err "app-$target failed health check. Keeping $current live."
    $COMPOSE stop "app-$target" || true
    exit 1
  }

  info "Switching traffic: $current → $target"
  if ! write_slot "$target"; then
    err "Traffic switch failed — stopping new slot."
    $COMPOSE stop "app-$target" || true
    exit 1
  fi

  if ! nginx_reload; then
    err "Nginx reload failed — reverting to $current"
    write_slot "$current" || true
    $COMPOSE stop "app-$target" || true
    exit 1
  fi
  ok "Nginx reloaded for $target"

  # ── Critical: verify via nginx BEFORE stopping old slot ──
  # Asserts HTTP 2xx AND X-App-Slot: $target so we never stop $current
  # while nginx is still routing to it.
  if ! verify_proxy "$target"; then
    err "Proxy not serving $target after switch — reverting $target → $current"
    write_slot "$current" || true
    nginx_reload || true
    $COMPOSE stop "app-$target" || true
    exit 1
  fi

  info "Stopping old slot app-$current..."
  $COMPOSE stop "app-$current" || true
  ok "app-$current stopped"

  echo ""
  ok "Deploy complete!"
  echo -e "  Live frontend: ${GREEN}$target${NC}"
  echo -e "  Nginx:         http://localhost:3025"
  echo -e "  API server:    port 4005"
}

cmd_server() {
  acquire_lock
  preflight
  info "Rebuilding server only..."
  $COMPOSE build server
  $COMPOSE up -d --no-deps server
  wait_healthy "server" || {
    err "Server failed to start."
    $COMPOSE logs --tail=30 server || true
    exit 1
  }
  if is_service_running "nginx"; then
    nginx_reload || warn "Nginx reload failed after server update (dynamic DNS will still refresh)."
  fi
  ok "Server redeployed on port 4005"
}

cmd_full() {
  acquire_lock
  preflight

  local live
  live=$(current_slot)

  info "Full rebuild — stopping all services..."
  $COMPOSE down

  info "Building server and app-$live from scratch (--no-cache)..."
  $COMPOSE build --no-cache server "app-$live"

  info "Starting server..."
  $COMPOSE up -d server
  wait_healthy "server" || warn "Server not healthy — check logs."

  info "Starting app-$live..."
  $COMPOSE up -d --no-deps "app-$live"
  wait_healthy "app-$live" || {
    err "app-$live failed to start."
    exit 1
  }

  write_slot "$live"
  ensure_nginx || warn "Nginx not healthy — check logs."
  verify_proxy "$live" 15 || warn "Full rebuild: proxy not serving yet — run ./deploy.sh --heal"

  echo ""
  ok "Full rebuild complete."
  info "Live slot: $live | Nginx: http://localhost:3025 | API: port 4005"
}

cmd_status() {
  preflight
  echo ""
  info "Service status:"
  echo ""
  $COMPOSE ps -a
  echo ""

  local current
  current=$(current_slot)
  echo -e "Configured frontend slot: ${GREEN}$current${NC}"
  echo ""
  $COMPOSE ps --format "table {{.Service}}\t{{.State}}\t{{.Status}}" 2>/dev/null || true
  echo ""

  if ! is_service_running "app-$current"; then
    warn "Live slot app-$current is NOT running — site is likely down! Run: ./deploy.sh --heal"
  else
    local headers status served_slot
    if headers=$(curl -sS --max-time 3 -D - -o /dev/null "$PROXY_URL/" 2>/dev/null); then
      status=$(printf '%s\n' "$headers" | awk 'NR==1 {print $2}')
      served_slot=$(printf '%s\n' "$headers" | awk -F': ' 'tolower($1)=="x-app-slot" {gsub(/\r/,"",$2); print tolower($2); exit}')
      if [[ "$status" =~ ^2[0-9][0-9]$ ]] && [ "$served_slot" = "$current" ]; then
        ok "Proxy serving OK (HTTP $status, X-App-Slot: $served_slot)"
      else
        warn "Proxy mismatch (HTTP ${status:-err}, served=${served_slot:-unknown}, expected=$current) — try: ./deploy.sh --heal"
      fi
    else
      warn "Proxy not responding on $PROXY_URL — try: ./deploy.sh --heal"
    fi
  fi
}

cmd_logs() {
  $COMPOSE logs -f --tail=50
}

cmd_down() {
  acquire_lock
  info "Stopping all services..."
  $COMPOSE down
  ok "All services stopped."
}

cmd_rollback() {
  acquire_lock
  preflight

  local current target
  current=$(current_slot)
  target=$(other_slot "$current")

  warn "Rolling back: $current → $target"

  if ! is_service_running "app-$target"; then
    local existing_cid
    existing_cid=$($COMPOSE ps -aq "app-$target" 2>/dev/null | head -1 || true)
    if [ -z "${existing_cid:-}" ]; then
      err "No previous container exists for app-$target. Cannot rollback."
      exit 1
    fi
    info "app-$target is stopped. Starting previous container..."
    $COMPOSE start "app-$target"
    wait_healthy "app-$target" || {
      err "Rollback target app-$target failed health check. Keeping $current live."
      $COMPOSE stop "app-$target" || true
      exit 1
    }
  fi

  write_slot "$target"
  if ! nginx_reload; then
    err "Nginx reload failed during rollback — reverting to $current"
    write_slot "$current" || true
    $COMPOSE stop "app-$target" || true
    exit 1
  fi

  if ! verify_proxy "$target"; then
    err "Rollback verification failed — reverting $target → $current"
    write_slot "$current" || true
    nginx_reload || true
    $COMPOSE stop "app-$target" || true
    exit 1
  fi

  ok "Rolled back to $target"
  info "Stopping app-$current..."
  $COMPOSE stop "app-$current" || true
}

cmd_heal() {
  acquire_lock
  preflight
  info "Healing proxy → live slot mismatch..."
  if heal_live_slot; then
    ok "Heal succeeded"
    $COMPOSE ps -a
    echo -e "Live slot: ${GREEN}$(current_slot)${NC}"
  else
    err "Heal failed — check logs with ./deploy.sh --logs"
    $COMPOSE ps -a
    exit 1
  fi
}

# ── Main ──────────────────────────────────────

case "${1:-deploy}" in
  --setup)         cmd_setup ;;
  --server)        cmd_server ;;
  --full)          cmd_full ;;
  --status)        cmd_status ;;
  --logs)          cmd_logs ;;
  --down)          cmd_down ;;
  --rollback)      cmd_rollback ;;
  --heal)          cmd_heal ;;
  deploy|--deploy) cmd_deploy ;;
  -h|--help|help)
    echo "Usage: $0 [--setup|--server|--full|--status|--logs|--down|--rollback|--heal]"
    echo "  (no arg) defaults to blue-green deploy"
    ;;
  *)
    err "Unknown option: $1"
    echo "Usage: $0 [--setup|--server|--full|--status|--logs|--down|--rollback|--heal]"
    exit 1
    ;;
esac
