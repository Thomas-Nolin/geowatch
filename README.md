# GeoWatch

Look at a frame from an Overwatch map, name the map and pin the spot. Up to four players, in the browser.
It is a static site: no build step, no accounts, no server to run.

## Put it online with GitHub Pages

1. Create a repository and push the contents of this folder to it (`index.html` must be at the top level).
2. In the repository, open **Settings > Pages**, choose **Deploy from a branch**, then `main` and `/ (root)`.
3. After a minute the game is at `https://<user>.github.io/<repository>/`.

To run it on your computer: `python -m http.server 8000` in this folder, then open http://localhost:8000.
Opening `index.html` as a file does not work, because browsers block modules and data there.

## How lobbies work

The host's browser runs the match and the others connect to it directly (WebRTC). The free PeerJS server
only introduces the browsers to each other. This means:

- The host has to keep their tab open. If they close it, the lobby ends.
- A player who refreshes or drops out can rejoin with the same link in the same tab and keeps their score.
- Some strict company or school networks block direct connections.
- It is made for friends. Someone reading the network traffic can work out the map.

## Scoring

1,000 points for the right map and up to 4,000 for the pin, falling with distance. The optional speed bonus adds up to 500.
The numbers are in `js/game.js`: `TIERS` for the difficulties, `pinPoints` for the distance curve.

## Adding frames

Open `studio.html` (linked at the bottom of the home page):

1. **Add screenshots**, choose the map and click where each was taken.
2. **Download frames.json** and put it in `data/`.
3. Copy the screenshots themselves into `frames/`, with the file names the studio shows.
4. Commit and push.

You can add newer maps too, if you have a top-down image. Those need street frames; drone shots only work for the built-in maps.
Take screenshots with the HUD hidden, for example from a custom game in spectator view.

| File | What it holds |
| --- | --- |
| `data/maps.json` | Maps and their top-down images |
| `data/frames.json` | Street frames. `pins` are positions from 0 to 1, `r` is the full-score radius (1 = the map's short side) |
| `data/spots.json` | Positions for drone shots, in thousandths |

## Credits and terms

- Overhead maps courtesy of https://statbanana.com/. Their terms: free works only, no redistribution of the unaltered images, and keep the credit. That is why the images load from their source and are not in this repository.
- Street frames load from the Overwatch Wiki and OverFast API.
- Overwatch and its imagery belong to Blizzard Entertainment. This is an unofficial, non-commercial fan project.
