# Parking Panic

Parking Panic is a 3D browser game where you maneuver through driving courses and park in marked spaces. Earn coins to unlock vehicles and customize them in the garage.

## Gameplay and advanced courses

All 30 levels are available from the **Levels** menu. Each run gives you three minutes. On courses with gates, drive between the cones in order, then straighten the car and come to a full stop inside the marked bay. Your coin reward increases with time remaining and lower vehicle damage.

### Metro Garage · Level 01

The opening course has a base reward of **120 coins**. Follow the target arrow through the garage, then line up for the marked bay while leaving clearance around the columns.

![Metro Garage from the chase camera, with the target bay ahead](docs/screenshots/gameplay.png)

### Storm Channel · Level 28

**42 m · 8 gates · 2.33 m parking bay · 531 base coins.** This rainy city course includes a mid-course bridge. Line up with the cones before you enter each gate, especially as you approach the bridge.

![Storm Channel in the rain](docs/screenshots/storm-channel.png)

### Terminal Final · Level 29

**73 m · 14 gates · 2.32 m parking bay · 544 base coins.** This airport course starts with a bridge and has another mid-course. The overhead camera helps you see the cone lines and the clearance beside the car.

![Overhead view of Terminal Final and its cone-marked route](docs/screenshots/terminal-final.png)

### Midnight Mastery · Level 30

**81 m · 16 gates · 2.31 m parking bay · 557 base coins.** The final underground course combines a wet surface, an opening bridge, a final bridge, and three speed breakers. Use the headlights to pick out the cones and slow down before the speed breakers.

![Midnight Mastery underground course with headlights on](docs/screenshots/midnight-mastery.png)

## Garage and performance cars

Use the **Garage** menu to preview vehicles and spend earned coins to unlock them. The garage offers paint, wheel, window tint, and underglow options.

### Dune Scout

The **two-door off-roader** is equipped when you start. It measures **4.47 m** long and **1.91 m** wide, with a listed weight of **1,660 kg**.

![Dune Scout in the garage showroom](docs/screenshots/car.png)

### Boreal GT

This **performance coupé** costs **390 coins**. It measures **4.79 m** long and **1.89 m** wide, with a listed weight of **1,725 kg**.

![Boreal GT performance coupé in the garage showroom](docs/screenshots/boreal-gt.png)

### Helix Sportback

This **sport fastback** costs **490 coins**. It measures **4.79 m** long and **1.95 m** wide, with a listed weight of **1,790 kg**.

![Helix Sportback in the garage showroom](docs/screenshots/helix-sportback.png)

## Replace a screenshot

Save your PNG in `docs/screenshots/` using the filename of the image you want to replace. For example, use `gameplay.png` for Metro Garage or `midnight-mastery.png` for Level 30. On GitHub, open that folder and choose **Add file → Upload files**. Match the filename and capitalization so the README link keeps working.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL shown in the terminal.

## Keyboard controls

| Action | Keys |
| --- | --- |
| Accelerate | W or ↑ |
| Reverse | S or ↓ |
| Steer | A / D or ← / → |
| Brake | Space |
| Change camera | C |
| Toggle headlights | L |
| Left / right indicators | Q / E |
