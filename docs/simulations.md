# What the simulations showed

Run December 25, 2026, on New York streets and timetables. These are computer simulations, not walks.

| Problem | Before | After the fix |
|---|---|---|
| Weekend subway changes | 11% of Saturday and 13% of Sunday plans broke or ran over 10 minutes late (587 trips each) | 0 of 635 on each of the four days tested |
| Position between tall buildings, GPS off by about 31 m | The nearest street was wrong 37% of the time in Midtown | Following the route: typical error 12 m |
| Wrong turn between tall buildings | Not noticed | Noticed after about 90 m, with no false alarms in 200 correct walks |
| Wrong turn with good GPS | Not noticed | Noticed after about 30 m |
| Places people search for | No Trader Joe's, Katz's or Roberta's | Found. About 75,000 shops, bars, restaurants and venues added |
| A trip ending exactly at a stop | Crashed | Fixed |

The 31 m figure comes from [a published test](https://www.polyu.edu.hk/aae/ipn-lab/us/en/why-gps-fails-in-cities/) with a phone in a dense city. The errors were modeled as drifting over about 20 seconds. Real GPS can be worse.

"0 of 635" checks that plans match the MTA's own planned timetable. It doesn't cover same-day delays.

## Watch planner

- The city, with 7 days of planned changes, takes 12.4 MB of the chip's 16 MB. The place list (3.7 MB) goes on the memory card.
- It uses 1.8 MB of working memory, out of 8 MB.
- It agreed with the phone prototype within a minute on 393 of 399 trips.
- It hasn't run on the real chip.
