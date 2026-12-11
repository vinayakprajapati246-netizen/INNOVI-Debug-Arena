# INNOVI Debug Arena

**Tagline:** *Find the Bug. Fix the Code. Own the Rank.*

A full-stack college-level coding debugging competition platform featuring a futuristic Participant Panel, Monaco Code Editor workspace, 15 sequential debugging levels, live MongoDB-backed leaderboard, Judge0 isolated code execution, and a complete role-protected Admin Panel.

---

## Project Structure

```
e:\Debug\
├── frontend/                  # HTML5, CSS3, Vanilla JS + Monaco Editor (Live API Client)
│   ├── index.html
│   ├── login.html
│   ├── register.html
│   ├── dashboard.html
│   ├── levels.html
│   ├── challenge.html
│   ├── leaderboard.html
│   ├── profile.html
│   ├── rules.html
│   ├── admin/
│   │   ├── login.html
│   │   ├── dashboard.html
│   │   ├── participants.html
│   │   ├── levels.html
│   │   ├── questions.html
│   │   ├── leaderboard.html
│   │   ├── settings.html
│   │   └── logs.html
│   ├── css/
│   ├── js/
│   └── assets/
├── backend/                   # FastAPI + MongoDB (Motor) + JWT + RBAC + Judge0
│   ├── main.py
│   ├── config.py
│   ├── database.py
│   ├── models/
│   ├── schemas/
│   ├── middleware/
│   ├── services/
│   ├── routes/
│   └── utils/
│       └── create_admin.py    # Secure CLI for first admin creation
├── tests/
│   └── test_api.py            # Automated API, RBAC, progression & scoring tests
├── Dockerfile
├── render.yaml
├── vercel.json
├── .env.example
├── .gitignore
├── requirements.txt
└── README.md
```

---

## Local Setup in VS Code on Windows

### 1. Prerequisites
- **Python 3.11+** (tested on Python 3.12)
- **MongoDB** (local MongoDB Community Server or free **MongoDB Atlas** cluster URI)
- **VS Code** with the Python extension

### 2. Create Virtual Environment & Install Dependencies
Open PowerShell in VS Code inside `e:\Debug`:

```powershell
python -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Configure Environment Variables
```powershell
Copy-Item .env.example .env
```
Edit `.env` and set:
- `MONGODB_URI` (e.g. `mongodb://localhost:27017` or your MongoDB Atlas SRV string)
- `JWT_SECRET_KEY` (generate via `python -c "import secrets; print(secrets.token_hex(32))"`)
- `JUDGE0_API_URL` (`https://ce.judge0.com` or RapidAPI Judge0 endpoint + `JUDGE0_API_KEY`)

### 4. Create the First Admin Account Securely
```powershell
python -m backend.utils.create_admin --name "Vinayak Prajapati" --email "vinayakprajapati1470@gmail.com"
```
Enter your admin password securely when prompted.

### 5. Run the Full-Stack App
FastAPI automatically serves both `/api/*` and the `frontend/` static site:
```powershell
uvicorn backend.main:app --reload --host 127.0.0.1 --port 8000
```
- **Website:** http://127.0.0.1:8000/index.html
- **Admin Login:** http://127.0.0.1:8000/admin/login.html
- **Swagger API Docs:** http://127.0.0.1:8000/docs

### 6. Run Automated Tests
```powershell
pytest -v tests/test_api.py
```

---

## 24/7 Cloud Hosting Guide (Without Keeping Your Laptop On)

### Option A: Single-Service Deploy on Render + MongoDB Atlas (Easiest & Free Tier)
1. **Create Free Database on MongoDB Atlas:**
   - Sign up at https://www.mongodb.com/atlas -> Create a free **M0** cluster.
   - Add a database user and allow network access `0.0.0.0/0` (for Render).
   - Copy your connection string (`mongodb+srv://...`).
2. **Push Code to GitHub:**
   - Initialize git and push `e:\Debug` to a GitHub repository.
3. **Deploy on Render (https://render.com):**
   - Click **New + → Blueprint** (uses `render.yaml`) or **Web Service** connected to your repo.
   - Set environment variables: `MONGODB_URI`, `JWT_SECRET_KEY`, and optionally `JUDGE0_API_URL` / `JUDGE0_API_KEY`.
   - Once deployed, Render gives you a permanent public HTTPS URL (e.g., `https://innovi-debug-arena.onrender.com`) serving both the frontend and backend 24/7.
4. **Create Admin in Production DB:**
   - Run `python -m backend.utils.create_admin --name "Vinayak Prajapati" --email "vinayakprajapati1470@gmail.com"` locally once with your `.env` pointing to the production `MONGODB_URI`.

### Option B: Split Hosting (Vercel Frontend + Render Backend)
1. Deploy the backend on Render as above.
2. In `frontend/js/config.js`, set `PRODUCTION_API_URL` to `'https://<your-render-service>.onrender.com/api'`.
3. Update `CORS_ORIGINS` on Render to your Vercel URL (`https://<your-app>.vercel.app`).
4. Deploy `frontend/` to Vercel (uses `vercel.json`).

---

## Adding Questions & Levels via the Admin Panel
1. Sign in at `/admin/login.html` using your admin credentials.
2. Open **Question Bank** (`/admin/questions.html`) to create or edit debugging challenges, per-language buggy templates, hints, and private **Hidden Test Cases**.
3. Open **Level Management** (`/admin/levels.html`) to assign questions to levels, adjust points/time limits, reorder sequence (`↑`/`↓`), or toggle locks.
