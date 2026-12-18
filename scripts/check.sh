#!/usr/bin/env bash
# Quality gate with minimal output: one line per step, key error lines on failure.
# Steps run at the same time, except bundle (waits for build) and e2e (runs last, on its own).
# Usage: scripts/check.sh [lint|build|bundle|test|e2e ...]   (default: lint build bundle test)
set -u
# Give each background step its own process group, so stopping the script stops its children too.
set -m
steps=("$@")
[ ${#steps[@]} -eq 0 ] && steps=(lint build bundle test)
cmd_for() {
    case "$1" in
        lint) echo "pnpm run lint" ;;
        build) echo "pnpm run build" ;;
        bundle) echo "node scripts/check-bundle.mjs" ;;
        test) echo "pnpm test" ;;
        e2e) echo "pnpm run test:e2e" ;;
        *) echo "" ;;
    esac
}
logs=$(mktemp -d)
pids=()
stop() {
    for pid in ${pids[@]+"${pids[@]}"}; do kill -TERM -- "-$pid" 2>/dev/null; done
    rm -rf "$logs"
}
trap stop EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

start() {
    $(cmd_for "$1") >"$logs/$1" 2>&1 </dev/null &
    pids+=($!)
    started=$!
}
# Waits for a step and prints its result line.
finish() {
    if wait "$2"; then
        echo "PASS $1"
        return 0
    fi
    echo "FAIL $1 ($(cmd_for "$1"))"
    sed $'s/\x1b\\[[0-9;]*m//g' "$logs/$1" | grep -E 'FAIL|Error|error|✗|×|expected|Tests ' | head -n 20
    return 1
}

status=0
lint_pid="" build_pid="" test_pid="" want_bundle="" want_e2e=""
for step in "${steps[@]}"; do
    case "$step" in
        lint) [ -z "$lint_pid" ] && { start lint; lint_pid=$started; } ;;
        build) [ -z "$build_pid" ] && { start build; build_pid=$started; } ;;
        test) [ -z "$test_pid" ] && { start test; test_pid=$started; } ;;
        bundle) want_bundle=1 ;;
        e2e) want_e2e=1 ;;
        *) echo "SKIP $step (unknown step)"; status=1 ;;
    esac
done

[ -n "$lint_pid" ] && { finish lint "$lint_pid" || status=1; }
build_ok=1
[ -n "$build_pid" ] && { finish build "$build_pid" || { build_ok=""; status=1; }; }
if [ -n "$want_bundle" ]; then
    if [ -n "$build_ok" ]; then
        start bundle
        finish bundle "$started" || status=1
    else
        echo "SKIP bundle (build failed)"
    fi
fi
[ -n "$test_pid" ] && { finish test "$test_pid" || status=1; }
if [ -n "$want_e2e" ]; then
    start e2e
    finish e2e "$started" || status=1
fi
exit $status
