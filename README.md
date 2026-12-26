# Parking Panic

Parking Panic is a 3D browser game where you maneuver through driving courses and park in marked spaces. Earn coins to unlock vehicles and customize them in the garage.

## Run locally

You need [Node.js](https://nodejs.org/) with npm and a browser that supports WebGL 2. This project was tested with Node.js 22.24.0. Use Node.js 22.12 or newer, or 20.19 or newer in the 20.x series.

### First launch

1. Download or clone the repository. If you downloaded a ZIP, extract it first.
2. Open a terminal in the game folder containing `package.json`. Check that both commands print version numbers.

   ```sh
   node --version
   npm --version
   ```

3. Install the dependencies and start the game.

   ```sh
   npm ci
   npm run dev
   ```

4. Open the **Local** URL printed by Vite, usually [http://localhost:5173](http://localhost:5173). Keep the terminal open while you play. The game loads its 3D models through the server, so opening `index.html` directly won't work.
5. Select **Start driving**. Hold **W** to move toward the highlighted bay, steer with **A** and **D**, then hold **Space** to stop inside the markings. See [keyboard controls](#keyboard-controls) for the other actions.

Press **Ctrl+C** in the terminal to stop the server. **Next time**, run just `npm run dev` from the same folder. Run `npm ci` again if the dependencies change.

### Play on a phone or tablet

Connect the computer and phone to the same trusted Wi-Fi network. With `npm run dev` running on the computer, open the **Network** URL shown by Vite on the phone. Tap **Start driving** to display the steering arrows and **GO**, **REV** and **STOP** buttons. You can steer and press a pedal at the same time.

The development server accepts connections from your local network. To limit play to this computer, start it with `npm run dev -- --host 127.0.0.1`.

### Troubleshooting

- **Node or npm is missing on macOS.** If you installed Node 22 with Homebrew and see `command not found` or a missing `libsimdjson` error, select the Homebrew Node 22 installation for this terminal session. Then retry the version checks and launch steps.

  ```sh
  export PATH="$(brew --prefix node@22)/bin:$PATH"
  ```

- **The terminal can't find `package.json`.** Change to the project folder first. Put quotes around paths with spaces, for example `cd "$HOME/Desktop/Crazy game/Car Parking"` on macOS.
- **The page doesn't open.** Check that the server is still running and use the exact URL Vite printed. It may choose a different port if 5173 is busy.
- **Progress appears missing.** Local saves belong to the browser and site address. Return to the same browser, hostname and port you used before.

### Preview the production build

After installing dependencies, run both commands from the game folder.

```sh
npm run build
npm run preview
```

The build creates `dist/`. Open the preview URL printed in the terminal, usually [http://localhost:4173](http://localhost:4173). Rebuild after changing the source to refresh the preview.

## Gameplay and advanced courses

The **Levels** menu shows all 30 levels. New players start at Level 1 and unlock the next level by completing a scored run. Practice does not unlock levels. Each location has its own time limit and parking maneuver, including angled bays, parallel parking, and reverse loading docks. Pass the checkpoints in order, stop for tolls and marked crossings, and follow the pull-up markers before reversing. Hitting a cone ends the run.

A completed run can earn three goals for a clean run, a centered finish, and beating the displayed target time. Longer levels offer sectional practice from the mission panel or the session report. Practice runs do not award coins or goals.

### Metro Garage · Level 01

The opening course has a base reward of **120 coins** on your first clear. A replay earns **6 coins**. Follow the target arrow to the wide nose-in training bay and come to a full stop inside the markings.

![Falco RS approaching the target bay in Metro Garage](docs/screenshots/falco-metro.jpg)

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

Open **Garage** to browse 12 vehicles and customize paint, wheels, window tint and underglow. On desktop you can also change the interior and finish, personalize the plate, or choose **Test drive** before spending coins.

### Signature collection

New players start in the **Falco RS** and also own the Dune Scout. Returning players get the Falco RS for free and keep their equipped car, customizations and progress.

![Falco RS in the showroom with all 12 cars in the garage menu](docs/screenshots/signature-garage.jpg)

| Preview | Car | Features | Price |
| --- | --- | --- | --- |
| ![Red Falco RS](public/previews/10.webp) | **Falco RS** | Compact rear-engine coupé, oval lights and twin center exhausts | Free |
| ![Blue Regent W12](public/previews/11.webp) | **Regent W12** | Grand tourer with a chrome mesh grille, multi-spoke wheels and tan seats | 850 coins |
| ![Green Vesper GT](public/previews/12.webp) | **Vesper GT** | Long-hood V12 tourer with swept LED lights and ivory seats | 950 coins |
| ![Orange Havoc 440](public/previews/13.webp) | **Havoc 440** | Supercharged muscle car with twin stripes, a hood scoop and five-spoke wheels | 675 coins |

### Dune Scout

The **two-door off-roader** is available from the start. It measures **4.47 m** long and **1.91 m** wide, with a listed weight of **1,660 kg**.

![Dune Scout in the garage showroom](docs/screenshots/car.png)

### Boreal GT

This **performance coupé** costs **390 coins**. It measures **4.79 m** long and **1.89 m** wide, with a listed weight of **1,725 kg**.

![Boreal GT performance coupé in the garage showroom](docs/screenshots/boreal-gt.png)

### Helix Sportback

This **sport fastback** costs **490 coins**. It measures **4.79 m** long and **1.95 m** wide, with a listed weight of **1,790 kg**.

![Helix Sportback in the garage showroom](docs/screenshots/helix-sportback.png)

## Replace a screenshot

Save your image in `docs/screenshots/` using the filename of the image you want to replace. For example, use `falco-metro.jpg` for Metro Garage or `midnight-mastery.png` for Level 30. On GitHub, open that folder and choose **Add file → Upload files**. Match the filename and capitalization so the README link keeps working.

## Deploy on Vercel

Import the Git repository in Vercel and use the **Vite** framework preset. Select the folder containing this `package.json` if the game is in a subfolder. The build command is `npm run build` and the output directory is `dist`. The standalone game needs no environment variables or backend. Player progress is saved in the browser for the deployment's URL.

## Driving aids and gameplay

- On a touchscreen, tap **Start driving**, then hold a steering arrow with one thumb and **GO**, **REV** or **STOP** with the other. You can drag the scene to look around.
- Cockpit view includes live rear and side mirrors. Tap the mirror icon or press **M** to toggle them. The minimap shows your heading, the next gate in gold, the bay in green and cross traffic in red. The map clears near the bay.
- Watch for dashed yellow crossing lanes on Levels 4, 9, 12, 14, 19, 24, 28 and 29. Wait for a safe gap before crossing. Weather and lighting vary by location, including fog, sunset and heavy rain.
- Barrier impacts can dent and scratch the bodywork. Restarting repairs the car. Press **R** or use the restart button for a 1.5-second countdown. The timer and traffic wait until the countdown ends.
- Career saves a ghost of your fastest recorded run per level. It starts with your first clear after this update. It fades when you get close and cannot collide with you. On desktop, press **G** or use Settings to hide it.
- The first Career clear pays the base reward plus time and damage bonuses. Replays pay 5% of the base reward, rounded to whole coins. Your first three-star finish on each level earns 60 extra coins, even on a replay.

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
| Restart | R |
| Toggle mirrors | M |
| Toggle personal best ghost | G |
| Toggle headlights | L |
| Left / right indicators | Q / E |

## Desktop edition

Choose a mode from the mission panel. Open **Levels → Achievements** for chapter rewards, including the Apex Club after Level 30. Previous saves retain their cars and progress.

| Mode | Objective |
| --- | --- |
| Career | Unlock the next location and improve your three goals. |
| Free Drive | Explore Metro Garage without a timer or damage. |
| Time Attack | Complete the current Career course by its time goal. |
| Perfect Parking | Stop within 16 cm sideways, 45 cm lengthwise and 7.5° of straight. |
| Valet Parking | Park three different cars in sequence on the training deck. |
| Traffic Challenge | Cross two moving lanes and park without hitting a car. |
| Hardcore | Use the cockpit camera and avoid damage without sensor assistance. |
| Daily Challenge | Complete the rotating UTC course for 100 coins on your first win of the day. |

Hold **Shift** while driving for low-speed control. Reverse automatically selects the rear camera. Use **Esc** to pause and adjust guidance, automatic camera switching, engine, effects and parking sensor volume. Try a locked car with **Garage → Test drive**, then press **Esc → Return to garage**. Test drives do not buy or equip the car.

For a standard gamepad, use the left stick or D-pad to steer, right trigger for acceleration, left trigger for reverse, B for braking and LB for precision. A starts or resumes, X cycles cameras, Y toggles overhead and Start pauses.

## Development checks

Run `npm test` to check parking geometry, low-speed control, clearance, turn directions, gates, ghost playback, traffic, impacts and rewards. Run `npm run models` after changing vehicle geometry to rebuild the player models and simplified traffic meshes. Use `npm run build` to prepare the static files in `dist/`.
