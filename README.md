# DineOut

A team lunch-splitting app: an admin creates a group, everyone votes on a place, members fill in their orders before the deadline, then the admin builds a recap and a per-person bill.

Monorepo layout:

| Path | Contents |
| --- | --- |
| `apps/api` | Express + TypeScript + Prisma (MySQL), JWT cookie auth, menu upload, bill calculation |
| `apps/web` | React 18 + Vite + TypeScript, TanStack Query, React Hook Form + Zod, Tailwind, PWA |
| `packages/shared` | Zod schemas, constants, and bill calculation helpers shared by API & web |

## Requirements

- Node.js 20+
- pnpm 10 (`npm i -g pnpm`)
- MySQL 8 running locally

## Running

```bash
pnpm install

# Set up the API environment
cp apps/api/.env.example apps/api/.env
# then fill in DATABASE_URL and JWT_SECRET (see the comments in the file)

# Create the database if it doesn't exist yet
mysql -u root -p -e "CREATE DATABASE dineout CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

pnpm db:migrate
pnpm db:seed
pnpm dev
```

- Web: http://localhost:5173
- API: http://localhost:3001 (health check: `/api/health`)

`pnpm dev` runs the API and the web app together. To run them separately: `pnpm dev:api` and `pnpm dev:web`.

## Demo accounts (from the seed)

| Role | Credentials |
| --- | --- |
| Admin | `admin@dineout.test` / `admin12345` |
| Member (mod) | group "Kantor Senja", username `budi` / `member12345` |
| Member | group "Kantor Senja", username `andi` / `member12345` |
| Member | group "Kantor Senja", username `citra` / `member12345` |

The seed creates 4 multi-place votes: one still voting (3 places), one waiting for a runoff after a tie (2 places), one in the ordering phase with a menu and orders (3 places), and one fully finished with a recap and a bill (2 places).

## Key commands

```bash
pnpm typecheck          # typecheck every workspace (web & api)
pnpm test               # unit tests for vote status/winner and bill calculation
pnpm build              # build API + web
pnpm db:migrate         # prisma migrate dev
pnpm db:seed            # load demo data
```

## Behavior notes

- **Auth**: a 15-minute access token in the `dineout_at` cookie, a 7-day refresh token in `dineout_rt` that rotates on every refresh. Logout clears both.
- **Place vote**: a session holds 2–10 places (name + Google Maps link). Each member picks one place and can change it until the voting deadline. After the deadline, the place with the most votes wins automatically; on a tie, an admin/mod starts a **runoff** containing only the tied places. Everyone's pick is cleared, the other places stay visible marked as eliminated, and rounds repeat until there is a single winner.
- **Vote status** is derived from server time: `open` before the voting deadline, `pending` after the deadline when there is no winner yet (a tie) or the winner's menu hasn't been uploaded, `ordering` from the menu upload until the order deadline, then `closed`. The order form is only open in the `ordering` phase.
- **Menu after the winner**: the menu (text and/or screenshot) is uploaded by an admin/mod after the voting deadline once there is a single winner. Uploading the menu also sets the order deadline. The winning place's name and Maps link are used for that vote automatically.
- **Editing a vote**: the place list and voting deadline can only change before the voting deadline; the place list locks as soon as a member has voted.
- **Recap** can only be created by an admin/mod after the voting deadline has passed and the menu is uploaded (`ordering`/`closed` phase). A recap is built manually by merging identical orders, then saved as a snapshot; later order changes don't alter older bills.
- **Bills** match order item names against the price list (exact → substring → word similarity). Items without a price count as Rp0 and show up as a note. Subsidies are per category (food/drinks); leftover subsidy beyond the bill is forfeited and reported under "Calculation notes".
- **Menu uploads** are stored as WebP in `apps/api/uploads` (served at `/uploads/...`).
- **Money** is stored as `BigInt` rupiah in the database and sent as a number through the API.

## API overview

- `POST /api/auth/admin/register`, `POST /api/auth/admin/login`, `POST /api/auth/member/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/groups`, `POST /api/groups`, `GET /api/groups/:id`, group members & votes
- `POST /api/groups/:groupId/votes`, `GET|PATCH /api/votes/:id`
- `PUT|DELETE /api/votes/:id/ballot`, `PUT /api/votes/:id/menu`, `POST /api/votes/:id/runoff`
- Orders `PUT /api/votes/:id/orders/me`, `GET /api/votes/:id/orders`
- `POST /api/votes/:id/summaries/manual`
- `POST /api/summaries/:id/bills`, `GET /api/bills/:id`, `GET /api/votes/:id/bills`
- `GET|PATCH /api/profile`

## License

Internal project, not published yet.
