# Parking Panic

Parking Panic is a 3D browser game where you maneuver through driving courses and park in marked spaces. Earn coins to unlock vehicles and customize them in the garage.

## Gameplay and advanced courses

The **Levels** menu shows all 30 levels. New players start at Level 1 and unlock the next level by completing a scored run. Practice does not unlock levels. Each location has its own time limit and parking maneuver, including angled bays, parallel parking, and reverse loading docks. Pass the checkpoints in order, stop for tolls and marked crossings, and follow the pull-up markers before reversing. Hitting a cone ends the run.

A completed run can earn three goals for a clean run, a centered finish, and beating the displayed target time. Longer levels offer sectional practice from the mission panel or the session report. Practice runs do not award coins or goals.

### Metro Garage · Level 01

The opening course has a base reward of **120 coins**. Follow the target arrow to the wide nose-in training bay and come to a full stop inside the markings.

![Metro Garage from the chase camera, with the target bay ahead](docs/screenshots/gameplay.png)

### Storm Channel · Level 28

This rainy canal course includes a mid-course bridge and illuminated edge markers. Line up with the cones before crossing, then finish nose-in.

![Storm Channel in the rain](docs/screenshots/storm-channel.png)

### Terminal Final · Level 29

Stop at the service crossing, negotiate the ramps, then pull up and reverse into the marked terminal bay. Use the overhead camera to check clearance.

![Overhead view of Terminal Final and its cone-marked route](docs/screenshots/terminal-final.png)

### Midnight Mastery · Level 30

The final underground course combines wet pavement, ramps, speed breakers, and a reverse bay. Use the headlights to pick out the cones, or practice the ramp, switchback, and reverse bay separately.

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

## Deploy on Vercel

Import the Git repository in Vercel and use the **Vite** framework preset. Select the folder containing this `package.json` if the game is in a subfolder. The build command is `npm run build` and the output directory is `dist`. The standalone game needs no environment variables or backend. Player progress is saved in the browser for the deployment's URL.

## Keyboard controls

| Action | Keys |
| --- | --- |
| Accelerate | W or ↑ |
| Reverse | S or ↓ |
| Steer | A / D or ← / → |
| Brake | Space |
| Select Park, Reverse, Neutral, or Drive | 1, 2, 3, or 4 |
| Change camera | C |
| Toggle overhead camera | V |
| Pause | Esc |
| Toggle headlights | L |
| Left / right indicators | Q / E |
