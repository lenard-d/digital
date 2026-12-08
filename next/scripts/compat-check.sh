#!/bin/bash
# Checks that Digital Next keeps circuits compatible with the original Digital v0.31.
# 1. copies the given folders, 2. runs the original's tests on the copies,
# 3. edits and saves every copy with Digital Next, 4. runs the original's tests again.
# The originals are never touched.
# Usage: scripts/compat-check.sh <original Digital.jar> <out-dir> <folder>...
set -e
ORIG_JAR="$1"; OUT="$2"; shift 2
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
JAVA="${JAVA_HOME:-$(/usr/libexec/java_home -v 25)}/bin/java"
CP="$REPO/target/Digital.jar"
rm -rf "$OUT"; mkdir -p "$OUT/before" "$OUT/classes"
i=0
for src in "$@"; do i=$((i+1)); mkdir -p "$OUT/before/$i"; if [ -d "$src" ]; then cp -R "$src/." "$OUT/before/$i/"; else cp "$src" "$OUT/before/$i/"; fi; done
cp -R "$OUT/before" "$OUT/after"
"$(dirname "$JAVA")/javac" -cp "$CP" -d "$OUT/classes" "$REPO/next/scripts/compat/RoundTrip.java"

run_tests() { # dir -> lines "file: result"
  find "$1" -name "*.dig" | sort | while read -r f; do
    r=$("$JAVA" -Djava.awt.headless=true -cp "$ORIG_JAR" CLI test -circ "$f" 2>/dev/null | tr '\n' ' ' | sed 's/ *$//')
    echo "${f#$1/}: ${r:-no test cases}"
  done
}
run_tests "$OUT/before" > "$OUT/tests-before.txt"
find "$OUT/after" -name "*.dig" -print0 | xargs -0 "$JAVA" -Djava.awt.headless=true -Ddigital.settingsFile=.digitalnext-compat.cfg -cp "$OUT/classes:$CP" RoundTrip > /dev/null 2>&1
run_tests "$OUT/after" > "$OUT/tests-after.txt"
echo "files: $(wc -l < "$OUT/tests-before.txt")"
if diff -u "$OUT/tests-before.txt" "$OUT/tests-after.txt"; then echo "RESULT: same test results in Digital v0.31 before and after saving with Digital Next"; else echo "RESULT: DIFFERENT"; exit 1; fi
