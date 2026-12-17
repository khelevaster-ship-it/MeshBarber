#!/bin/sh
# Remakes test/data/spring_ref.bin: the approved C++ spring core's answer to tools/spring_scenario.js (gcc and clang must
# agree). Run after a change to the scenario, never to make a failing check pass.
set -e
cd "$(dirname "$0")/.."
T=$(mktemp -d)
node tools/spring_scenario.js "$T/in.bin"
g++ -O2 -ffp-contract=off -std=c++17 tools/spring_ref.cpp -o "$T/ref_gcc"
clang++ -O2 -ffp-contract=off -std=c++17 tools/spring_ref.cpp -o "$T/ref_clang"
A=$("$T/ref_gcc" "$T/in.bin" test/data/spring_ref.bin)
B=$("$T/ref_clang" "$T/in.bin" "$T/out_clang.bin")
echo "gcc $A clang $B"
[ "$A" = "$B" ] || { echo "gcc and clang differ"; exit 1; }
echo "$A" > test/data/spring_ref.txt
rm -rf "$T"
