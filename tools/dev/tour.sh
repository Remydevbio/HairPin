#!/bin/bash
# Pictures of several stages at once: tools/dev/tour.sh <out folder> <seconds> <stage...>
out=$1; at=$2; shift 2; for s in "$@"; do timeout 58 node "$(dirname "$0")/shot.mjs" "$out/$s" "stage=$s&rivals=${RIVALS:-1}${EXTRA}" "$at" ${FLAGS} & done; wait
