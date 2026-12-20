# Star to Coal

A party ranking game for the TV, with phones as controllers. One player (the **Ranker**) secretly ranks five topic cards from the star (best) to the coal (worst) on their phone. Everyone else guesses that order on their own phone, then the TV reveals it card by card.

## What you need
- A Mac with [Node.js](https://nodejs.org) installed (any recent version; it needs no other packages).
- The Mac connected to the TV (HDMI cable or AirPlay screen mirroring).
- Everyone's phones on the **same Wi-Fi** as the Mac.

## Getting the game
On GitHub, click **Code → Download ZIP** and unzip it, or run `git clone https://github.com/AGD3SIGN/star-to-coal.git`.

## Starting the game
1. Double-click **`Start Star to Coal.command`**. (Or run `node server.js` in Terminal from this folder.)
   - The first time, macOS may ask whether to allow incoming network connections for `node`. Click **Allow**, or phones can't connect.
   - If a phone never loads the page: on iPhone, Chrome and other non-Safari browsers need **Settings → (browser) → Local Network** turned on. Safari works without it. The phone must also be on the same Wi-Fi as the Mac (its IP address starts with the same numbers, like 10.0.0.x). The Mac's server window prints **Device connected** with each phone's address when one reaches it.
   - The first time, macOS might also refuse to open the .command file. Right-click it → **Open** → **Open**.
2. The TV screen opens in your browser at `http://localhost:3000/tv`. Click once to start, then press **F** for full screen.
3. Everyone scans the QR code (or types the address shown) and types a name and picks a color. They can also tap **Take a selfie** to use a photo; otherwise they show as a monogram of their initials. Photos can be retaken or removed from the phone's lobby screen, stay only in the server's memory, and are gone when it stops.
4. The first person to join is the **host phone** 🎙️ and gets Start / Next / Reveal buttons too. Anyone can also control the game from the Mac.

Keep the Terminal window open while you play. Close it (or press Ctrl+C) to quit.

## Modes
- **Every player for themselves:** 1 point per card in the right spot, +3 bonus for a perfect 5/5 (8 total). The Ranker doesn't score that round. "Everyone ranks once" keeps it fair.
- **The family vs. Scrooge (co-op):** everyone votes on their phone. For each card, the family's most popular answer counts. Right spots score for the Family, misses score for Scrooge. Individual accuracy is still tracked, so the finale names the sharpest player.

## Settings (lobby)
- **Length:** everyone ranks once or twice, or 3/5/10 rounds. Late joiners get added to the rotation.
- **Guess timer:** off, 45 s or 90 s (it starts when the Ranker locks in).
- **Topics:** Christmas (the default), Christmas & everyday, or everyday.

The round reveals automatically once the Ranker and every connected player have locked in. Use **Reveal now** if someone wandered off to check the ham.

## TV keyboard shortcuts
| Key | Action |
| --- | --- |
| Space / Enter | Next (reveal, leaderboard, next round) |
| F | Full screen |
| M | Mute / unmute sounds |

Click a player in the lobby to remove them.

## Tips
- If a phone falls asleep or refreshes, it rejoins automatically as the same player.
- The Ranker can **swap** up to 2 cards they don't like.
- **Write-in cards:** the deck has 15 "create your own" cards, so one comes up about every three rounds (change `WRITE_IN_COPIES` in `server.js`). When the Ranker draws one, all five cards stay face down on the TV and every phone while the Ranker writes any topic on their phone. Once it's written, the cards turn over. (With no write-in, the cards turn over as soon as they're dealt.) Everyone who places it right gets **+2 bonus points** (in co-op, the family gets the 2).
- **No repeats:** the deck keeps its place between games and restarts (saved in `deck-state.json`). A card only comes back after the whole deck has been played, and the most recently played cards go to the bottom of the next shuffle. Delete `deck-state.json` to start the deck fresh.
- Add your own family inside jokes to `topics.js` (one quoted line each), then restart the game. New cards join the unplayed part of the deck.
- Different port? Run `PORT=4000 node server.js`. If the QR shows the wrong address, run `HOST_IP=192.168.1.20 node server.js` with your Mac's Wi-Fi IP.

## License
[MIT](LICENSE)
