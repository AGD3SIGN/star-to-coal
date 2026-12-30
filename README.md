# Star to Coal

A party ranking game for the TV, with phones as controllers. One player (the **Ranker**) secretly ranks five topic cards from the star (best) to the coal (worst) on their phone. Everyone else guesses that order on their own phone, then the TV reveals it card by card.

## What you need
- A **Mac or Windows** computer with [Node.js](https://nodejs.org) installed (any recent version; it needs no other packages).
- The computer connected to the TV (an HDMI cable is smoothest; AirPlay or wireless display also works).
- Everyone's phones on the **same Wi-Fi** as the computer.

## Getting the game
On GitHub, click **Code → Download ZIP** and unzip it, or run `git clone https://github.com/AGD3SIGN/star-to-coal.git`.

## Starting the game
### On a Mac
Double-click **`Start Star to Coal.command`**. The TV screen opens in your browser by itself.
- If macOS refuses to open the file the first time, right-click it → **Open** → **Open**.
- If macOS asks whether `node` can accept incoming network connections, click **Allow**, or phones can't connect.

### On Windows
Double-click **`Start Star to Coal.bat`**. The TV screen opens in your browser by itself.
- If you downloaded the ZIP, right-click it and choose **Extract All** first.
- If Windows says it protected your PC, click **More info** → **Run anyway**.
- If Windows Firewall asks about Node.js, allow it on **private networks**, or phones can't connect.
- If phones can't reach the address on the TV, the computer may be showing a VPN or virtual network instead of your Wi-Fi. Close the game, then open the game's folder in File Explorer, click the address bar, type `powershell` and press Enter. Run `ipconfig` to find the Wi-Fi IPv4 address, start the game with that address, and open `http://localhost:3000/tv` yourself: `$env:HOST_IP="192.168.1.20"; node server.js`

### Then, on either one
1. On the TV screen, click once to start, then press **F** for full screen.
2. Everyone scans the QR code (or types the address shown) and types a name and picks a color. They can also tap **Take a selfie** to use a photo; otherwise they show as a monogram of their initials. Photos can be retaken or removed from the phone's lobby screen, stay only in the server's memory, and are gone when it stops.
3. The first person to join is the **host phone** 🎙️ and gets Start / Next / Reveal buttons too. Anyone can also control the game from the computer.
   - **Want to run the game without playing?** On the join page, tap **Not playing? Just run the screen**. That phone gets all the host buttons and isn't in the game, and no guest gets host buttons while it's in charge. It asks for the **host code**: press **H** on the TV screen to see it, or look in the game's window. The code changes each time the game starts (set `HOST_CODE` to choose your own). Tap **Play instead** in the lobby to switch back.

The computer running the game can always show the TV screen. To open it on another device, such as a TV's own browser, go to the join address with `/tv` on the end and enter the host code. Up to 40 people can play.

If a phone never loads the page:
- Check that it's on the same Wi-Fi as the computer.
- On iPhone, Chrome and other non-Safari browsers need **Settings → (browser) → Local Network** turned on. Safari works without it.
- The game's window prints **Device connected** with each phone's address when one reaches it.

Keep the game's window open while you play. Close it (or press Ctrl+C) to quit.

Warm firelight flickers along the bottom of the TV screen, which looks especially good on a TV above a fireplace.

## Modes
- **Every player for themselves:** 1 point per card in the right spot, +3 bonus for a perfect 5/5 (8 total). The Ranker doesn't score that round. "Everyone ranks once" keeps it fair. If the reveal comes before someone seals their guess, the order on their screen still counts, as long as all five cards are placed.
- **The family vs. Scrooge (co-op):** everyone votes on their phone. For each card, the family's most popular answer counts. Right spots score for the Family, misses score for Scrooge. Individual accuracy is still tracked, so the finale names the sharpest player.

## Settings (lobby)
- **Length:** 1, 2, 3, 5 or 10 rounds. A round is once around the room: everyone gets a turn as the Ranker while everyone else guesses, and only then does the next round start. Late joiners get a turn in the current round. If someone's phone is asleep or they're skipped, their turn moves to the end of the round.
- **Guess timer:** off, 45 s or 90 s (it starts when the Ranker locks in).
- **Topics:** Christmas (the default), Christmas & everyday, or everyday.

The turn reveals automatically once the Ranker and everyone else have locked in, including anyone whose phone has gone to sleep. Use **Reveal now** if someone wandered off to check the ham, and remove anyone who has left for good.

## TV keyboard shortcuts
| Key | Action |
| --- | --- |
| Space / Enter | Next (reveal, leaderboard, next round) |
| F | Full screen |
| N | Background music: soft, louder, off |
| M | Mute / unmute everything |
| H | Show the host code |

Click a player in the lobby to remove them.

## Tips
- If a phone falls asleep or refreshes, it rejoins automatically as the same player.
- The Ranker can **swap** up to 2 cards they don't like.
- **Write-in cards:** the deck has 15 "create your own" cards, so one comes up about every three turns (change `WRITE_IN_COPIES` in `server.js`). When the Ranker draws one, all five cards stay face down on the TV and every phone while the Ranker writes any topic on their phone. Once it's written, the cards turn over. (With no write-in, the cards turn over as soon as they're dealt.) Everyone who places it right gets **+2 bonus points** (in co-op, the family gets the 2).
- **No repeats:** the deck keeps its place between games and restarts (saved in `deck-state.json`). A card only comes back after the whole deck has been played, and the most recently played cards go to the bottom of the next shuffle. Delete `deck-state.json` to start the deck fresh.
- Add your own family inside jokes to `topics.js` (one quoted line each), then restart the game. New cards join the unplayed part of the deck.
- Different port? On a Mac, run `PORT=4000 node server.js`. On Windows, run `$env:PORT=4000; node server.js` in PowerShell.
- QR code shows the wrong address on a Mac? Run `HOST_IP=192.168.1.20 node server.js` with your Wi-Fi IP. (For Windows, see above.)

## License
[MIT](LICENSE). Free to use, change and share, on Mac or Windows, as long as the copyright notice stays with it.
