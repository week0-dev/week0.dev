#!/usr/bin/env bash
# Reads Java source on stdin, writes google-java-format output on stdout.
# Used by Zed's `languages.Java.formatter` in .zed/settings.json.
#
# GJF accesses javac internals that moved/renamed in JDK 23+. 1.22.0 is
# the last version that works cleanly on JDK 21, which is what we pin
# Gradle to via content/completed-projects/gradle/gradle-daemon-jvm.properties.
set -euo pipefail

VERSION="1.22.0"
CACHE_DIR="${XDG_CACHE_HOME:-$HOME/.cache}/learnrobotics"
JAR="$CACHE_DIR/google-java-format-${VERSION}-all-deps.jar"
URL="https://repo1.maven.org/maven2/com/google/googlejavaformat/google-java-format/${VERSION}/google-java-format-${VERSION}-all-deps.jar"

if [ ! -f "$JAR" ]; then
  mkdir -p "$CACHE_DIR"
  curl -fsSL "$URL" -o "$JAR.tmp"
  mv "$JAR.tmp" "$JAR"
fi

for candidate in \
  "${JAVA_HOME:-}" \
  /usr/lib/jvm/java-21-openjdk \
  /usr/lib/jvm/java-17-openjdk; do
  if [ -n "$candidate" ] && [ -x "$candidate/bin/java" ]; then
    JAVA="$candidate/bin/java"
    break
  fi
done
: "${JAVA:=java}"

exec "$JAVA" -jar "$JAR" -
