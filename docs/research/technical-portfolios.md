# Headland field notebook · technical portfolio research

I checked each creator’s page with `curl -L` on 2026-12-25 UTC. All four returned HTTP 200. These observations come from the published text and controls, not a playtest.

## What the creators show

- [Bartosz Ciechanowski · GPS](https://ciechanow.ski/gps/) starts with a movable figure, three landmarks and a map of the same terrain. Later, he explains why a receiver must solve for clock bias as well as three position coordinates. The reader has a familiar physical problem before the extra unknown appears.
- [Ben Eater · 8-bit breadboard computer](https://eater.net/8bit) offers a program walkthrough alongside schematics, a parts list and separate chapters on the clock, registers, ALU and control logic. Someone investigating a single clock tick can go straight to the relevant circuit.
- [Nicky Case · Sight & Light](https://ncase.me/sight-and-light/) opens with a pointer-controlled visibility effect, then strips the scene back to line segments and a tracked pointer. Finding the nearest ray intersection becomes a small, inspectable step toward a result the reader has already seen.
- [Bruno Simon · portfolio](https://bruno-simon.com/) documents a map, a nearby respawn and a separate reset for every object in the driving world. A behind-the-scenes section explains the rendering stack. Getting unstuck and investigating how the world works are distinct actions.

## Original field-sheet ideas

- **Radio house · Find the dropped reading.** Give the visitor a short synthetic sensor log and a buffer capacity. Ask which sample overflows the queue. Step through arrivals and reads, showing occupancy after each event. Let the visitor change the read interval and replay the same input to test a fix.
- **Cabin · Repair a beacon frame.** Show the intended light pattern beside a faulty frame. Let the visitor change one bit, observe the affected LED and inspect the resulting C bytes. Link directly to the [HT16K33 driver](https://github.com/Akash-pugazh/esp-ht16k33) even before the puzzle is solved.

Keep the chart and plain project links available without WebGL. Reset only the current experiment, not the visitor’s route or other notes. Use original coastal sketches, measurements and field-sheet controls rather than reproducing any reference interface.
