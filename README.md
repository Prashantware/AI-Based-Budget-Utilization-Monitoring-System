# ₹ BudgetWatch — AI-Based Budget Utilization Monitoring System

A MEAN-stack (MongoDB, Express, Angular, Node.js) web application that tracks budget allocation vs. actual
expenditure in real time, detects anomalies (under-utilization, overspending, spending spikes, inactivity,
deviation from plan) and raises alerts — with role-based access, dashboards, reports and audit logs.

## Features (mapped to the requirements)

| Requirement | Where |
|---|---|
| Secure login, JWT, bcrypt, rate-limited login | `backend/routes/auth.js` |
| Role-based access (Admin / Finance Officer / Department Head), department mapping | `backend/middleware/auth.js`, Angular route guards |
| Annual / quarterly budget allocation, modify, assign to departments | **Budgets** page |
| Record & categorize expenditure, upload supporting documents | **Expenditures** page |
| Real-time utilization %, under-utilization (<40% after 70% time), spikes, deviations | `backend/services/monitoring.js` |
| Alerts (Under-utilization / Overspending / Spike / Deviation / Inactivity) with severity | **Alerts** page |
| Dashboard: bar, pie/doughnut, trend charts, KPIs | **Dashboard** page |
| Department-wise summaries, PDF/CSV reports | **Reports** page |
| Admin: users, departments, threshold rules, audit logs | **Users & Departments**, **Threshold Rules**, **Audit Logs** |

**9 interconnected pages:** Login · Dashboard · Budgets · Expenditures · Alerts · Reports · Users & Departments · Threshold Rules · Audit Logs

### Roles

| Role | Can do |
|---|---|
| Admin | Everything: users, departments, thresholds, budgets (create/edit/delete), expenditures, audit logs |
| Finance Officer | All departments: create/edit budgets, record/edit expenditure, resolve alerts, run scan, reports |
| Department Head | **Own department only**: view budgets, record expenditure, acknowledge alerts, reports |

### How the monitoring ("AI") engine works
1. **Under-utilization** – utilization < `underUtilizationPct` (40%) once ≥ `timeElapsedPct` (70%) of the period has passed.
2. **Overspending** – spent > allocation.
3. **Deviation** – utilization % runs more than `deviationPoints` ahead of time-elapsed %.
4. **Spike** – statistical outlier: a transaction larger than `spikeMultiplier` × the running average of earlier transactions (z-score also stored).
5. **Inactivity** – no spending for `inactivityDays`.

All thresholds are editable by Admin. The engine runs on every expenditure/budget change, every 6 hours, and on demand (“Run scan now”).
Alerts auto-resolve when the condition clears. Amounts are in ₹ crore, rounded to 2 decimals; core rules have unit tests (`npm test`).

### About the data
Allocations in `backend/seed/allocations.json` are rounded **Union Budget 2024-25 (Budget Estimates)** ministry figures
(source: indiabudget.gov.in). **Please verify/update them from the official Expenditure Budget before submission.**
Transactions are generated deterministically around a spending profile per ministry so every alert type can be demonstrated;
for real use, replace them with actual figures (e.g. CGA monthly accounts) entered through the Expenditures page.

---

## Run on your computer (VS Code)

**Prerequisites:** Node.js 20 or 22 LTS, Git, VS Code, and MongoDB (either *MongoDB Community Server* installed locally **or** a free *MongoDB Atlas* cluster).

```bash
# 1. open the project folder in VS Code  (File > Open Folder), then open a terminal (Ctrl + `)

# 2. backend
cd backend
cp .env.example .env          # Windows PowerShell: copy .env.example .env
#   edit .env -> set MONGO_URI (local default works if MongoDB is running) and a long JWT_SECRET
npm install
npm run seed                  # loads departments, users, budgets, expenditures, alerts
npm run dev                   # API on http://localhost:5000

# 3. frontend (open a SECOND terminal)
cd frontend
npm install
npm start                     # app on http://localhost:4200  (proxies /api to :5000)
```

Open **http://localhost:4200** and sign in:

| Role | Email | Password |
|---|---|---|
| Admin | admin@budget.gov.in | Admin@123 |
| Finance Officer | finance@budget.gov.in | Finance@123 |
| Department Head | head.mohfw@budget.gov.in (also head.edu@, head.mohua@, head.agri@ …) | Head@1234 |

Run the tests: `cd backend && npm test`

## Push to GitHub

```bash
git init
git add .
git commit -m "AI-Based Budget Utilization Monitoring System (MEAN)"
git branch -M main
# create an EMPTY repo on github.com first, then:
git remote add origin https://github.com/<your-username>/budget-monitoring-system.git
git push -u origin main
```

## Deploy (live link) — MongoDB Atlas + Render (free)

1. **Atlas:** create a free cluster → *Database Access*: add a user → *Network Access*: allow `0.0.0.0/0` → copy the connection string
   (`mongodb+srv://user:pass@cluster.mongodb.net/budget_monitor`).
2. **Seed the cloud DB once from your PC:** put the Atlas string in `backend/.env` as `MONGO_URI`, run `npm run seed`.
3. **Render:** *New → Blueprint* → pick your GitHub repo (it reads `render.yaml`). When asked, paste `MONGO_URI`.
   One service serves both the API and the Angular app. Your live link will be `https://<name>.onrender.com`.
   (Free instances sleep after inactivity – first load can take ~50 s. Uploaded files on the free tier are not permanent.)
4. Open the link, log in, and submit **only that link**.

Manual Render settings (if not using the blueprint): Build `npm run render-build`, Start `npm start`, env vars `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`.

## Project structure
```
backend/   Express API (models, routes, services/monitoring.js, seed, tests)
frontend/  Angular 19 standalone app (pages, guards, charts)
render.yaml, package.json   deployment helpers
```
