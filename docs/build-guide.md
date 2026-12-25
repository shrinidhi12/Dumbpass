# Building a test unit

The first version needs no soldering. It's three parts that plug together, plus a program loaded over USB.

## Parts for one unit

| Part | Price | Notes |
|---|---|---|
| [Waveshare ESP32-S3-Touch-AMOLED-1.75-G](https://www.robotshop.com/products/waveshare-esp32-s3-175-round-amoled-touch-display-development-board-466466-dual-microphones-gps-version) | $49.22, tariffs included | Get the **GPS version** (-G). Round touch screen, GPS with antenna, two microphones and a motion sensor on one board. Check stock |
| microSD card, 8 GB or more | About $6 | Holds the list of shops and addresses |
| Small USB power bank and USB-C cable | About $15, or one you own | Safer than a loose battery for the first tests |

The prices for the card and power bank are guesses.

## Putting it together

1. Click the small GPS antenna's plug onto the matching gold socket on the board. Line it up flat and press straight down.
2. Slide in the memory card.
3. Plug the board into the computer with the USB-C cable. The screen should light up with the maker's demo.
4. Load our program from the browser, in Chrome or Edge. **This program isn't written yet.**
5. Unplug it from the computer and plug it into the power bank.

Keep the antenna facing up and away from the screen's metal back.

## Later, for the units friends carry

| Addition | Why | Skill needed |
|---|---|---|
| Rechargeable 3.7 V battery with built-in protection, about 1,000 mAh, MX1.25 plug | No power bank | Plugs in, but **check that + and - match the board first**. Sellers wire these plugs both ways, and the wrong way can destroy the board or cause a fire. Have someone qualified check it |
| Compass chip | Shows which way you're facing while standing still. The board has none | Three or four wires, possibly soldered |
| Vibration motor and driver | Buzz before turns. Optional | A few wires, possibly soldered |
| Printed case | Makes it a pocketwatch | Upload a file to a printing service |

A repair shop or makerspace can do the wiring in one visit. Steel and magnets near the compass chip will throw it off, so the cover should use a clip and not a magnet.

## Touch only for now

January's units use touch buttons on the screen. A real keypad needs custom parts.
