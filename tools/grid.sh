#!/bin/bash
# planche de captures : grid.sh dossier nom1 nom2 nom3 nom4
cd "$1"; ffmpeg -v error -y -i $2.png -i $3.png -i $4.png -i $5.png -filter_complex "[0][1]vstack[a];[2][3]vstack[b];[a][b]hstack" m.png
