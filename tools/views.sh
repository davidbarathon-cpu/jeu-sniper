#!/bin/bash
# captures en parallele : views.sh dossier nom==params (4 au plus), puis planche m.png
d=$1; shift; i=0; n=(); for a in "$@"; do PORT=$((8140 + i)) timeout 70 node tools/shot.mjs $d "$a" & n+=("${a%%==*}"); i=$((i + 1)); [ $((i % 2)) = 0 ] && wait; done; wait; bash tools/grid.sh $d ${n[@]}
