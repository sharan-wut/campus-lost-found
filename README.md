# Campus Lost and Found Portal

A full-stack, database-driven web app for reporting, searching, viewing and claiming lost/found items on the SAI University campus.

Built with HTML5, CSS3, vanilla JavaScript ES modules, Node.js, Express, MongoDB, Mongoose, bcryptjs and JWT.

> Image support uses an optional `imageUrl` field. File upload with multer is intentionally left for a later step so the code stays easy to explain in a viva.

## Folder structure

```text
campus-lost-found/
  server/
    server.js                   Express entry point
    config/db.js                Mongoose connection
    models/Item.js              Item schema (includes reportedBy)
    models/User.js              User schema, bcrypt hashing
    models/Claim.js             Claim schema, one-pending-claim index
    routes/items.js             Public read + protected write routes
    routes/auth.js              register / login / me
    routes/claims.js            claim submit, list, review, returned
    middleware/auth.js          JWT sign + protect()
    middleware/requireRole.js   role check
    middleware/validate.js      express-validator formatter
    middleware/rateLimiter.js   login/register throttling
    middleware/errorHandler.js  404 and central error handler
    seed.js                     Sample users + reports inserter
  public/
    index.html                  Home / search board
    report.html                 Protected report form
    item.html                   Single item details + claim panel
    login.html                  Login page
    register.html               Registration page
    dashboard.html              My reports and my claims
    admin.html                  Admin claim review queue
    css/styles.css              Responsive styles
    js/api.js                   Fetch wrapper + auth header
    js/auth.js                  Token storage, redirects, navbar
    js/home.js                  Home page logic
    js/report.js                Report form logic
    js/item.js                  Detail page logic
    js/claims.js                Claim form + review UI
    js/login.js                 Login form logic
    js/register.js              Registration form logic
    js/dashboard.js             Dashboard logic
    js/admin.js                 Admin page logic
    js/utils.js                 Shared helpers
  .env.example                  Safe environment template
  .gitignore                    Keeps node_modules and .env out of Git
  package.json                  Scripts and dependencies
  README.md                     This file
```

## Setup

Requirements: Node.js 18+, npm, and a running MongoDB (local or MongoDB Atlas).

```bash
cd campus-lost-found
npm install
copy .env.example .env        # Windows
# cp .env.example .env        # macOS / Linux
```

Open `.env` and set these values:

```dotenv
PORT=5000
NODE_ENV=development
MONGO_URI=mongodb://127.0.0.1:27017/campus_lost_found
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
SEED_ADMIN_PASSWORD=Admin123!
```

- Local MongoDB URI: `mongodb://127.0.0.1:27017/campus_lost_found`
- Atlas URI: `mongodb+srv://USERNAME:PASSWORD@cluster0.abcde.mongodb.net/campus_lost_found?retryWrites=true&w=majority`
- `JWT_SECRET` signs tokens. Use a long random string outside local testing.
- `SEED_ADMIN_PASSWORD` is used only by `npm run seed` for `admin@campus.edu`.

Never commit `.env`. It is already listed in `.gitignore`.

## Run

```bash
npm run seed     # clears old claims/items/users, then inserts demo users + 12 reports
npm run dev      # nodemon, restarts on file changes
# npm start      # normal production-style start
```

Open <http://localhost:5000>.

### Demo accounts after seeding

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@campus.edu` | value of `SEED_ADMIN_PASSWORD` (`Admin123!` in this README) |
| User | `riya@campus.edu` | `Student123!` |
| User | `arjun@campus.edu` | `Student123!` |

These passwords are for local testing only. Change them before any real deployment.

## Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Runs `node server/server.js` |
| `npm run dev` | Runs the server with nodemon |
| `npm run seed` | Clears and inserts sample users, claims and items |

## Authentication and claims

- Passwords are hashed with bcryptjs (cost 12). The hash is never sent to the browser.
- Login/register return `{ token, user }`. Store them in `localStorage` as `clf_token` and `clf_user`.
- Protected requests must send `Authorization: Bearer <token>`.
- `GET /api/auth/me` re-reads the user from MongoDB, so a role change takes effect without a new token.
- Logout is client-side only: delete the saved token. JWTs are stateless, so there is no server session to destroy.
- Login and register are rate-limited to 10 attempts per IP per 15 minutes.
- `express-mongo-sanitize` removes MongoDB operator keys from user input.
- A user can have only one **pending** claim per item. The API checks this and MongoDB has a partial unique index as backup.
- Approving one claim automatically rejects the other pending claims on that item.
- Only the reporter or an admin can view/review claims. Only an admin can mark an item returned.
- Clients cannot set `reportedBy` or `status` when creating/updating an item.

Every error response has the shape:

```json
{ "success": false, "message": "Human-readable message", "errors": [] }
```

Validation errors put field details in `errors`, for example `[{ "field": "email", "message": "..." }]`.

## REST API

### Public item routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/items` | List items, newest first by default |
| GET | `/api/items?q=headphones&category=Electronics&location=library&type=lost&sort=newest` | Filter and sort |
| GET | `/api/items/:id` | Get one item |

### Protected item routes

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/items` | Any logged-in user |
| PUT | `/api/items/:id` | Reporter or admin |
| DELETE | `/api/items/:id` | Reporter or admin |

### Auth routes

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create a `user` account |
| POST | `/api/auth/login` | Log in and receive a JWT |
| GET | `/api/auth/me` | Current user from the token |

### Claim routes

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/items/:id/claims` | Logged-in user, not the reporter |
| GET | `/api/claims/mine` | Logged-in user |
| GET | `/api/claims?status=pending` | Admin only |
| GET | `/api/items/:id/claims` | Reporter or admin |
| PATCH | `/api/claims/:id` with `{ "status": "approved" \| "rejected" }` | Reporter or admin |
| PATCH | `/api/items/:id/returned` | Admin only |

Anything else returns a JSON 404. Unexpected failures return a JSON 500.

## Sample curl / Postman requests

Login as admin and save the token (Windows PowerShell):

```powershell
$login = curl.exe -X POST "http://localhost:5000/api/auth/login" -H "Content-Type: application/json" -d '{"email":"admin@campus.edu","password":"Admin123!"}' | ConvertFrom-Json
$token = $login.token
```

Register a student:

```bash
curl.exe -X POST "http://localhost:5000/api/auth/register" -H "Content-Type: application/json" -d '{"name":"Test Student","email":"test@campus.edu","password":"Student123!"}'
```

Create an item with the token (change the date to today if needed):

```powershell
curl.exe -X POST "http://localhost:5000/api/items" -H "Content-Type: application/json" -H "Authorization: Bearer $token" -d '{"type":"lost","title":"Green umbrella","category":"Other","description":"Folded green umbrella with a broken tip. Left near the library entrance.","location":"Library - Entrance","date":"2026-01-15","imageUrl":""}'
```

Search (no token needed):

```bash
curl.exe "http://localhost:5000/api/items?q=umbrella&category=Other&sort=newest"
```

Submit a claim as a different logged-in user (use that user's token):

```powershell
curl.exe -X POST "http://localhost:5000/api/items/PASTE_ITEM_ID/claims" -H "Content-Type: application/json" -H "Authorization: Bearer $studentToken" -d '{"message":"This umbrella has a broken green tip and my name tag is inside."}'
```

Admin views pending claims and approves one:

```powershell
curl.exe "http://localhost:5000/api/claims?status=pending" -H "Authorization: Bearer $token"
curl.exe -X PATCH "http://localhost:5000/api/claims/PASTE_CLAIM_ID" -H "Content-Type: application/json" -H "Authorization: Bearer $token" -d '{"status":"approved"}'
```

Mark the item returned:

```powershell
curl.exe -X PATCH "http://localhost:5000/api/items/PASTE_ITEM_ID/returned" -H "Authorization: Bearer $token"
```

Protected route without a token should return 401:

```bash
curl.exe -i -X POST "http://localhost:5000/api/items"
```

Validation error should return 400 with `errors`:

```bash
curl.exe -X POST "http://localhost:5000/api/auth/register" -H "Content-Type: application/json" -d '{"name":"A","email":"bad","password":"123"}'
```

Invalid id should return 400:

```bash
curl.exe "http://localhost:5000/api/items/123abc"
```

## How the pieces connect

1. `server.js` loads `.env`, sanitizes input, connects to MongoDB, serves `public/`, and mounts `/api/items`, `/api/auth` and `/api/claims`.
2. `middleware/auth.js` verifies the Bearer token and loads the current user from MongoDB on every protected request.
3. `routes/items.js` validates public reads and protected writes. Ownership is checked against `reportedBy`.
4. `routes/auth.js` handles registration/login and never returns the password hash.
5. `routes/claims.js` enforces the claim lifecycle and changes item status only through approval/return actions.
6. `middleware/errorHandler.js` turns unmatched routes and thrown errors into one consistent JSON shape.
7. `public/js/api.js` adds the Authorization header and redirects to login on 401.
8. `public/js/auth.js` stores the session and swaps the navbar links for Dashboard/Admin/Logout.
9. `home.js`, `report.js`, `item.js`, `claims.js`, `dashboard.js` and `admin.js` manipulate the DOM; `utils.js` escapes user text before it is inserted as HTML.
10. `seed.js` uses the same models as the API, so demo data obeys the same rules.

## Later steps

- Charts for reports and claims
- Optional multer image upload into `uploads/`
- Email/SMS contact flow after approval
- Refresh-token rotation for long-lived sessions

## Suggested Git commits

```text
chore: scaffold campus lost and found project
feat: add mongoose item model and database connection
feat: add REST API routes with validation and error handling
feat: add responsive home, report and detail pages
feat: add ES module frontend with fetch and DOM rendering
feat: add seed script with 12 sample reports
docs: add README setup and API verification steps
feat: add bcrypt/JWT auth with roles and protected routes
feat: add claim workflow and admin review panel
docs: document auth, claims and seeding in README
```
