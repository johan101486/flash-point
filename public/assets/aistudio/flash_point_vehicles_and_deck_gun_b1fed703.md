# Flash Point: Fire Rescue — Vehicle Rules & Grid Placement Spec

This document provides the complete ruleset and coordinate specification for the **Fire Engine** and **Ambulance** vehicles on both original boards (Side A & Side B) for digital/web implementation.

---

## 1. Board Coordinate System (`8x10` Grid)

Both sides of the original double-sided board share the exact same outer perimeter layout:
* **Full Grid Dimensions:** `8` rows (`0–7`, top to bottom) × `10` columns (`0–9`, left to right).
* **Interior Building Grid:** Rows `1–6`, Columns `1–8` (`6x8` playable interior).
* **Outer Perimeter (Sidewalk / Street):** Row `0` (Top), Row `7` (Bottom), Column `0` (Left), Column `9` (Right).
* **Corner Squares:** `[0, 0]`, `[0, 9]`, `[7, 0]`, and `[7, 9]` are regular exterior spaces (walkable by firefighters, not valid vehicle parking spaces).

---

## 2. Vehicle Parking Spots

During setup, players choose any **1 of the 4 designated parking spots** for each vehicle. Each parking spot spans **2 orthogonally adjacent perimeter cells**.

### Ambulance Parking Spots (4 Spots / 8 Cells)
Located near the center of each outer edge:

| Spot ID | Board Edge | Grid Cells `[Row, Col]` |
| :--- | :--- | :--- |
| `amb_top` | Top Edge | `[0, 4]`, `[0, 5]` |
| `amb_right` | Right Edge | `[3, 9]`, `[4, 9]` |
| `amb_bottom` | Bottom Edge | `[7, 4]`, `[7, 5]` |
| `amb_left` | Left Edge | `[3, 0]`, `[4, 0]` |

### Fire Engine Parking Spots (4 Spots / 8 Cells)
Located toward the corners so each spot aligns directly with one of the four interior quadrants for Deck Gun targeting:

| Spot ID | Board Edge | Target Quadrant | Grid Cells `[Row, Col]` |
| :--- | :--- | :--- | :--- |
| `eng_tl` | Top Edge | `0` (Top-Left) | `[0, 2]`, `[0, 3]` |
| `eng_tr` | Right Edge | `1` (Top-Right) | `[1, 9]`, `[2, 9]` |
| `eng_br` | Bottom Edge | `2` (Bottom-Right) | `[7, 6]`, `[7, 7]` |
| `eng_bl` | Left Edge | `3` (Bottom-Left) | `[5, 0]`, `[6, 0]` |

### JSON Configuration Schema

```json
{
  "ambulanceSpots": [
    { "id": "amb_top",    "edge": "TOP",    "cells": [[0, 4], [0, 5]] },
    { "id": "amb_right",  "edge": "RIGHT",  "cells": [[3, 9], [4, 9]] },
    { "id": "amb_bottom", "edge": "BOTTOM", "cells": [[7, 4], [7, 5]] },
    { "id": "amb_left",   "edge": "LEFT",   "cells": [[3, 0], [4, 0]] }
  ],
  "fireEngineSpots": [
    { "id": "eng_tl", "edge": "TOP",    "quadrant": 0, "cells": [[0, 2], [0, 3]] },
    { "id": "eng_tr", "edge": "RIGHT",  "quadrant": 1, "cells": [[1, 9], [2, 9]] },
    { "id": "eng_br", "edge": "BOTTOM", "quadrant": 2, "cells": [[7, 6], [7, 7]] },
    { "id": "eng_bl", "edge": "LEFT",   "quadrant": 3, "cells": [[5, 0], [6, 0]] }
  ]
}
```

---

## 3. Driving & Ride-Along Mechanics

* **Circular Track:** Both vehicles move along a closed 4-index loop (`0 <-> 1 <-> 2 <-> 3 <-> 0`) clockwise or counter-clockwise.
* **Action Point (AP) Cost:**
  * **1 Space (Adjacent Edge):** `2 AP`
  * **2 Spaces (Opposite Edge):** `4 AP`
* **Ride-Along Rule:** Any firefighter standing on either of the vehicle's 2 occupied cells when it is driven may ride along for free, arriving on the corresponding cell of the destination parking spot.
* **Victim Rescue Trigger:** Any carried Victims riding with a firefighter in the Ambulance are immediately rescued upon arrival at the Ambulance's new parking spot (or whenever a firefighter enters/is inside an Ambulance cell carrying a Victim).

---

## 4. Deck Gun Rules & Quadrant Math

### Action Point Cost & Preconditions
* **AP Cost:** `4 AP` for standard specialists; `2 AP` for the **Driver/Operator**.
* **Positioning Check:** The acting firefighter must occupy one of the Fire Engine's 2 current parking cells.
* **Safety Check:** **Zero firefighters** may be inside the Fire Engine's adjacent target quadrant when firing. (If any firefighter is in that quadrant, the Deck Gun cannot be fired.)

### Quadrant Coordinate Bounds & Dice Mapping
Standard dice rolls map to interior coordinates using a 6-sided Red die (`1–6` for Rows) and an 8-sided Black die (`1–8` for Columns):

| Quadrant ID | Region | Row Bounds (Red Die) | Col Bounds (Black Die) |
| :--- | :--- | :--- | :--- |
| `0` | Top-Left | `1–3` | `1–4` |
| `1` | Top-Right | `1–3` | `5–8` |
| `2` | Bottom-Right | `4–6` | `5–8` |
| `3` | Bottom-Left | `4–6` | `1–4` |

### Targeting, Die-Flipping & Rerolls
1. **Roll Dice:** Roll `redDie` (`1..6`) and `blackDie` (`1..8`).
2. **Flip Out-of-Bounds Dice:** If a die result falls outside the target quadrant's range, flip it to its opposite face:
   * `targetRow = isRowInQuadrant(redDie, quadrant) ? redDie : (7 - redDie)`
   * `targetCol = isColInQuadrant(blackDie, quadrant) ? blackDie : (9 - blackDie)`
3. **Driver/Operator Reroll:** After seeing the initial roll (and flipped target), the Driver/Operator may optionally reroll one or both dice **once each** (must keep the new result, applying the quadrant flip rule again if needed).

### Extinguish & Splash-Over Effects
* **Primary Target (`[targetRow, targetCol]`):** Remove **all** Fire and Smoke tokens from the target cell.
* **Splash Over:** Water splashes into all 4 orthogonally adjacent cells (`[targetRow ± 1, targetCol]`, `[targetRow, targetCol ± 1]`), removing all Fire and Smoke in those cells **unless blocked by an intact wall or a closed door**.
  * *Note:* Splash over **can** cross quadrant lines and **can** reach exterior border cells if an open doorway or destroyed wall connects them.
* **Collateral Damage:** Under standard Experienced rules, Deck Gun water and splash over **do not** harm POIs, Victims, Hazmat tokens, or structural walls/doors.
