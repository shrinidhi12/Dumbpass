# Planner for the watch's chip

`node pack.js` packs `../app/` into `city.bin` (goes in the chip's storage) and `places.tsv` (goes on the memory card), and writes 400 test trips with the prototype's answers.

```
node pack.js && gcc -O2 -o plan plan.c -lm && ./plan < trips.txt > out.txt && node check.js
```

`plan.c` finds the best arrival time only. It doesn't yet return directions, handle the Oops button or follow GPS. It's written for a computer; the chip version needs its file loading replaced.
