# Online leaderboard

An optional extra. Without it the game works as before: the client resolves to `null`.

## Switch it on (site owner)

Do this once, in the Vercel dashboard. Button names may change slightly over time.

1. Open <https://vercel.com/integrations/upstash> (or **Integrations** in the sidebar, then
   **Browse Marketplace**, then **Upstash**).
2. Select **Install**. If asked, choose to create a new Upstash account managed through Vercel.
3. Choose **Upstash for Redis** (not Vector, QStash or Search).
4. Pick a **region** close to where the site's functions run (the project's **Settings > Functions**
   shows it), then the **Free** plan, and select **Continue**.
5. Name the database, for example `safari-leaderboard`, and select **Create**.
6. On the database page, open **Projects** and select **Connect Project**. Choose this project and tick
   **Production** (and **Preview** if test deployments may write to the same boards).
   **Leave the Connection Name / prefix empty**: a prefix renames the variables and the game will not
   find them.
7. In the project, check **Settings > Environment Variables** lists `KV_REST_API_URL` and
   `KV_REST_API_TOKEN`.
8. **Redeploy** (Deployments > the latest one > **Redeploy**). Variables only reach new deployments.
9. Visit `https://<your-site>/api/scores?board=park`. `{"entries":[]}` means it works.
   `{"error":"leaderboard not configured"}` means the variables are missing: check steps 6 to 8.

`UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` also work, for a database created directly
at Upstash. Never put the token in the code or in a variable beginning `VITE_`.

A custom domain needs no change: the game calls `/api/scores` on whatever address serves it.

## Using it from the game

```ts
import { createLeaderboard, dailyBoard, generateNickname } from '../online';

const leaderboard = createLeaderboard();
const name = generateNickname(); // e.g. "Swift Gazelle 42"; save it and reuse it
const result = await leaderboard.submit('park', name, score); // { best, rank, top } | null
const top = await leaderboard.top(dailyBoard()); // [{ name, score }] (up to 20) | null
```

Boards are `trails`, `park` and `daily-YYYY-MM-DD` (UTC date, so a new day starts at 03:00 in Nairobi).
`null` means "no leaderboard right now": hide it or say it is unavailable.

## Children's privacy and safety

- Nobody types a name. Names are built from fixed word lists (`src/online/names.ts`), and the server
  refuses anything else.
- No accounts or cookies. The database holds nicknames and scores only.
- To limit flooding, the server keeps a keyed hash of the sender's IP address with a counter that
  expires after 60 seconds. The address itself is not stored by the game. Vercel and Upstash keep
  their own service logs.

## Limits

| What | Value |
|---|---|
| Score | Whole number from 0 to 100,000 |
| Kept per board | Best 500 names; 20 are shown |
| Posts per IP address | 30 per minute |
| Request body | 256 bytes |
| Daily boards | Accept scores from the day before (UTC) to the day after, readable for 7 days, deleted after about 9 |
| `GET` caching | 5 seconds at Vercel's edge |

## Scores can be faked

The game runs in the player's browser, so anyone who knows how can send any score in range under any
valid nickname. The checks keep the board child-safe and tidy; they do not prove a score was earned.
Treat it as a bit of fun and do not attach prizes to it.

- Two players can draw the same nickname (there are about 92,000) and then share one entry.
- Someone using many addresses could fill a board or use up the free database allowance. The game
  carries on without the leaderboard if that happens.

To clear a board, open the database in the project's **Storage** tab and run
`DEL safari:board:park` (or `trails`, or `daily-2026-12-27`) in its **CLI** tab. To remove one entry:
`ZREM safari:board:park "Swift Gazelle 42"`.
