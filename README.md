# Bank File Tracking & Recovery Management System

[![Laravel 11](https://img.shields.io/badge/Laravel-11.x-FF2D20?style=for-the-badge&logo=laravel)](https://laravel.com)
[![PHP 8.3](https://img.shields.io/badge/PHP-8.3-777BB4?style=for-the-badge&logo=php)](https://php.net)
[![TailwindCSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com)
[![Leaflet](https://img.shields.io/badge/Leaflet-OpenStreetMap-199900?style=for-the-badge&logo=leaflet)](https://leafletjs.com)
[![Tests](https://img.shields.io/badge/Tests-21%20Passed%20(100%25)-10B981?style=for-the-badge)](tests)

A production-ready Laravel web application built to replace spreadsheet-based debt recovery operations with a secure, multi-tenant, role-scoped recovery tracking platform. Handles recovery files across multiple banks (**One Bank, Dutch-Bangla Bank, Asian Paints Dealer Recovery**) and product categories (Credit Cards, Personal Loans, SME / Agent Banking Loans, Dealer Overdues).

---

## 🌟 Key Features

1. **Multi-Role Access Control (RBAC)**
   - **Admin**: Full access across all banks, agents, files, Excel importer, and team management.
   - **Manager**: Strictly scoped to their own team's agents and files; can reassign files within their team; read-only reports.
   - **Agent**: Strictly restricted to their assigned cases only; logs GPS visit check-ins and records collections.
   - **Dual-Layer Security**: Enforced via route middleware (`role:*`) and database query scopes (`CaseFile::forUser($user)`).

2. **Unified Data Model & Config-Driven Excel Importer**
   - Ingests heterogeneous bank spreadsheets (loans, credit cards, dealer ledgers) into a unified `cases` schema.
   - Bank/product schema mappings configured in `config/bank_mappings.php` with regex sheet detection and auto-header aliasing.
   - Interactive CLI importer (`php artisan bank:import-excel`) and Web UI with drag-and-drop, sheet inspection, dry-run preview, and asynchronous queueing.
   - Preserves bank-specific unstructured fields inside JSON `extra_attributes`.

3. **GPS Field Visit Check-In & Live Tracking Map**
   - Field agents log visits capturing precise browser GPS coordinates (`latitude`, `longitude`, `accuracy`), notes, and address type (Present vs. Permanent).
   - Automatically tracks visit history (`check_ins`) and sets `present_address_visited` / `permanent_address_visited` indicators.
   - Live Leaflet.js / OpenStreetMap tracking map with real-time agent location markers, online/offline status, and 15-second auto-polling.

4. **Real-Time Operational Dashboard**
   - KPI cards (Total Portfolio, Active Files, Month-to-Date Collections, Recovery Rate %, Visit Coverage %).
   - Chart.js 6-month collection trend line chart and portfolio allocation doughnut chart.
   - Field Agent Leaderboard with live recovery totals and ranking badges.
   - Urgent Expiry Watchlist (files expiring within 7 days).
   - 15-second background polling via Alpine.js for live dashboard updates without page reloads.

5. **Operational Reports & Matrix Tracker**
   - **Agent Performance Report**: Visit counts, collection counts, total recovery BDT, average collection size with CSV export.
   - **Expiry Matrix Tracker**: Cross-tab matrix of banks × expiry buckets (Active, ≤7d, ≤30d, Expired, Settled).
   - **Flagged & Legal Cases Registry**: Centralized view for Legal notices, Artha Rin suits, 138 NI Act cheque bounce cases, and untraceable accounts.
   - **Bank Contacts Directory**: Direct liaison phone/email directory for recovery managers across partner banks.

---

## 🔐 Default Demo Accounts

All demo accounts use the standard password: **`password123`**

| Role | Email | Name / Department | Scope |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@recovery.local` | System Administrator | Full access to all banks, teams, imports, reports |
| **Manager** | `manager.dhaka@recovery.local` | Shafiqur Rahman (Dhaka Team) | Dhaka agents (`agent.rahim`, `agent.karim`, `agent.nasrin`) |
| **Manager** | `manager.ctg@recovery.local` | Kamal Hossain (Chittagong Team) | Chittagong agents (`agent.jahangir`, `agent.sultana`) |
| **Agent** | `agent.rahim@recovery.local` | Md. Abdur Rahim | Assigned One Bank & Asian Paints cases |
| **Agent** | `agent.karim@recovery.local` | Md. Karim Uddin | Assigned One Bank CC & Asian Paints cases |
| **Agent** | `agent.nasrin@recovery.local` | Nasrin Akter | Assigned One Bank Legal & Asian Paints cases |
| **Agent** | `agent.jahangir@recovery.local` | Jahangir Alam | Assigned DBBL Agent Banking cases |
| **Agent** | `agent.sultana@recovery.local` | Sultana Begum | Assigned DBBL Settled & Branch Loan cases |

---

## 🚀 Local Quickstart Guide

### Prerequisites
- PHP 8.2 or 8.3 with `pdo_sqlite`, `pdo_mysql`, `mbstring`, `gd`, `zip`, `xml` extensions enabled
- Composer 2.x

### 1. Clone & Install Dependencies
```bash
git clone <repo-url> bank-recovery-system
cd bank-recovery-system
composer install
```

### 2. Configure Environment
```bash
cp .env.example .env
php artisan key:generate
```

*For quick local testing, SQLite is used by default:*
```bash
touch database/database.sqlite
```

### 3. Run Migrations & Seed Sample Data
```bash
php artisan migrate:fresh --seed
```
*This seeds roles, all demo accounts, partner banks, products, sample cases with GPS check-ins, and collections.*

### 4. Generate Sample Excel Workbooks (Optional)
Generate realistic test `.xlsx` workbooks for One Bank, DBBL, and Asian Paints:
```bash
php sample_data/generate_sample_workbooks.php
```
Workbooks will be generated inside the `sample_data/` folder.

### 5. Start Local Development Server
```bash
php artisan serve
```
Open **[http://127.0.0.1:8000](http://127.0.0.1:8000)** in your browser and log in with any demo credential.

---

## 📊 Running the Excel Importer

### Method A: Via Web Interface (Admin Only)
1. Log in as `admin@recovery.local`.
2. Navigate to **Excel Importer** in the sidebar.
3. Drag & drop any `.xlsx` workbook (e.g. `sample_data/OneBank_Recovery_Workbook.xlsx`).
4. Click **Inspect Sheets** to inspect sheet schemas without importing.
5. Select the target sheet, check *Run in background queue* if desired, and click **Start Import**.

### Method B: Via Artisan CLI
Run the interactive importer:
```bash
php artisan bank:import-excel sample_data/OneBank_Recovery_Workbook.xlsx
```
Run non-interactively for automated/cron pipelines:
```bash
php artisan bank:import-excel sample_data/OneBank_Recovery_Workbook.xlsx --sheet=OneBank_CreditCard
```
Dry-run test without saving to database:
```bash
php artisan bank:import-excel sample_data/DBBL_Recovery_Workbook.xlsx --sheet=DBBL_AgentBanking --dry-run
```

---

## 🐳 Docker Deployment (Production Ready)

A multi-container setup with **PHP 8.3 FPM + Nginx + Supervisor + MySQL 8.0 + Redis 7** is included.

### 1. Start Docker Compose
```bash
docker compose up -d --build
```

### 2. Initialize the Application
```bash
docker compose exec app php artisan key:generate
docker compose exec app php artisan migrate --seed --force
```

### 3. Access Application
Navigate to **[http://localhost:8080](http://localhost:8080)**.

---

## 🧪 Running Automated Tests

Run the complete feature & unit test suite:
```bash
php artisan test
```
*Test suite includes:*
- `AuthenticationTest`: Login, invalid credentials, inactive status blocking, logout.
- `CaseScopingTest`: Role-based database query scoping contracts for Admin, Manager, and Agent.
- `CheckInAndCollectionTest`: Geolocation check-ins, address visit flags, partial collections, and automatic case settlement.
- `ExcelImportTest`: Workbook schema inspection, automated sheet matching, and case record creation.

---

## 📁 Project Architecture & Directory Structure

```
bank-recovery-system/
├── app/
│   ├── Console/Commands/ImportExcelCommand.php   # Artisan CLI: bank:import-excel
│   ├── Http/Controllers/
│   │   ├── AuthController.php                    # Authentication & session control
│   │   ├── DashboardController.php               # KPI metrics & live polling API
│   │   ├── CaseController.php                    # Scoped case queries, detail, edit, reassignment
│   │   ├── CheckInController.php                 # GPS check-in logging & visit flags
│   │   ├── CollectionController.php              # Payment receipts & auto-settlement
│   │   ├── AgentTrackingController.php           # Leaflet map & live GPS pings
│   │   ├── ExcelImportController.php             # Web Excel upload & inspection
│   │   ├── ReportController.php                  # Performance, Expiry & Flagged reports
│   │   ├── BankContactController.php             # Bank liaison contacts
│   │   └── UserController.php                    # Team & agent account management
│   ├── Http/Middleware/
│   │   └── EnsureUserIsActive.php                # Blocks deactivated accounts
│   ├── Jobs/ProcessExcelImportJob.php            # Queued background import worker
│   ├── Models/
│   │   ├── CaseFile.php                          # Scopes: forUser, active, expiringSoon, expired, flagged
│   │   ├── CheckIn.php                           # Geolocation visit check-in record
│   │   ├── Collection.php                        # Payment receipt
│   │   ├── Bank.php & Product.php                # Partner institutions & product lines
│   │   ├── BankContact.php                       # Contact directory entries
│   │   ├── AgentLocation.php                     # Breadcrumb location history
│   │   └── ImportJob.php                         # Audit log for import operations
│   └── Services/
│       ├── ExcelImportService.php                # PhpSpreadsheet parser & unified mapper
│       └── DashboardMetricService.php            # KPI aggregation & chart datasets
├── config/bank_mappings.php                      # Config-driven sheet & column mapping rules
├── database/
│   ├── migrations/                               # 10 comprehensive relational migrations
│   └── seeders/DatabaseSeeder.php                # Full demo database seeder
├── docker/                                       # Docker configurations (Nginx & Supervisor)
├── resources/views/                              # Tailwind CSS + Alpine.js Blade views
├── sample_data/                                  # Realistic .xlsx test workbooks & generator
└── tests/Feature/                                # Automated test suite (100% passing)
```

---

---

## 🤖 AI Recovery Brief (RouterPlus)

The dashboard includes an **AI Recovery Brief** panel. It uses one RouterPlus API key for GPT, Gemini, and Claude models through the RouterPlus gateway.

**Before any test call:** add at least **$25** in credit at [RouterPlus Billing](https://app.routerplus.com/console/billing). RouterPlus matches your first $100. The agent does not pay for you.

1. Create a key at [RouterPlus API Keys](https://app.routerplus.com/console/keys).
2. Copy `.env.example` to `.env` and set `ROUTERPLUS_API_KEY` (server only — never in client code).
3. Install the Python API packages: `pip install -r requirements.txt`.
4. Start the AI API from the project root: `python api/ai.py` (listens on port `5001`).
5. Start the web app: `npm run dev`. Vite proxies `/api/ai` to the local AI API.

The endpoint (`api/ai.py`) uses `https://api.routerplus.com/v1` for GPT/Gemini and `https://api.routerplus.com` for Claude. It sends `max_tokens` on every call and does not retry. If RouterPlus returns `429 insufficient_quota`, the panel shows the billing link and asks for credit instead of retrying.

---

## 🏢 Companies & Plans

Run [`supabase_companies.sql`](supabase_companies.sql) in **Supabase Dashboard → SQL Editor** after `supabase_subscription_lock.sql`. If you already ran an older `supabase_companies.sql`, run [`supabase_companies_owner_lock.sql`](supabase_companies_owner_lock.sql) instead.

Then run [`supabase_company_packages_roles.sql`](supabase_company_packages_roles.sql) for custom company packages and the company roles (Company Owner, Manager, Agent) on users.

Finally run [`supabase_premium_plan.sql`](supabase_premium_plan.sql) to rename Enterprise to Premium and to make the automatic seed row the free Starter 14-day trial instead of Pro.

Then set your private owner write key in the SQL editor (at least 24 characters, run once):

```sql
SELECT public.set_owner_write_key('PUT-A-LONG-RANDOM-PRIVATE-KEY-HERE');
```

Browsers can only READ the `companies` table. INSERT, UPDATE and DELETE are revoked. Only the owner can change companies, through `owner_save_company()` and `owner_delete_company()`, which check the owner write key on the server. Enter the same key in the **Owner write key** box on the Companies & Plans page (it stays on that device only).

The pages **Companies & Plans** and **Plans & Billing** are visible only to the software owner account (the seller's email). A company admin (buyer) does not see them, cannot add companies and cannot see billing. The owner page **Companies & Plans** manages companies. UCCL is the default company and owns all existing files. Each company has its own plan, expiry date and function list:

- **Starter** — Dashboard, Bank & MNC Files, File Update Export, Daily File Upload, Bank Contacts, Expiry Tracker, Total Cash Collected, Team Management, Plans & Billing, Companies & Plans. Limits: 5 users, 1,000 files.
- **Pro** — all 18 functions. Limits: 25 users, unlimited files.
- **Premium** — all 18 functions, custom contract.
- **Custom** — set by the owner: price text, max users, max files and functions.

The owner page shows, per company: package bought, files used and file limit, users used and user limit, expiry date, and the functions included. Choose **Custom package** in Edit package to set the price text, max users, max files and the functions.

Each user belongs to one company with a company role: **Company Owner**, **Manager** or **Agent**. Company Owner gets admin permissions inside that company. Company users see only their own company. The owner sees all companies.

Files belong to the active company. The company id is stored in `cases.extra_attributes.company_id`; files with no tag belong to UCCL (id 1). Admins switch the active company in the top bar or with **Open files** on a company card. Each upload replaces only the active company's files. A company locks automatically when its plan expiry date and time pass. Company plan changes are made by the workspace admin; the workspace plan itself still needs a verified payment activation code.

---

## 🔒 Plan Security & Expiry Lock

Run [`supabase_subscription_lock.sql`](supabase_subscription_lock.sql) once in **Supabase Dashboard → SQL Editor**.

After this:
- Browsers read the plan only through `get_workspace_subscription()`.
- Browsers cannot write `workspace_subscription` or `plan_activation_codes`.
- Supabase RLS blocks all app data when `expires_at <= now()` using database time.
- Only a valid one-time activation code can change the plan.

After you verify a payment, issue a code in the SQL editor:

```sql
SELECT public.issue_plan_activation_code('pro', 'Agency Name', 'billing@agency.com', 'payment-reference-123');
```

Give the returned code to the buyer. They enter it on the website to activate or renew the plan. The code issuer is revoked from `anon` and `authenticated`; only `service_role` or the SQL editor can run it.

### Online checkout with SSLCommerz (paid self-serve plans)

The public site now has a paid checkout for self-serve plans (currently Pro). The buyer pays on SSLCommerz and comes back to the site with a one-time activation code. The server checks the price, the payment, and the code.

1. Create an SSLCommerz account:
   - Sandbox (testing): https://developer.sslcommerz.com/registration/
   - Live (real money): https://signup.sslcommerz.com/register
   SSLCommerz sends you a Store ID and a Store Password. They are different for sandbox and live.
2. Run [`supabase_payment_gateway.sql`](supabase_payment_gateway.sql) in **Supabase Dashboard → SQL Editor** after `supabase_subscription_lock.sql`.
3. Set these secrets in Supabase (Dashboard → Edge Functions → Secrets, or the CLI):

   ```bash
   npx supabase secrets set SSLCOMMERZ_STORE_ID="..." --project-ref qjcuzydfxbdhepcumale
   npx supabase secrets set SSLCOMMERZ_STORE_PASSWD="..." --project-ref qjcuzydfxbdhepcumale
   npx supabase secrets set SSLCOMMERZ_SANDBOX=true --project-ref qjcuzydfxbdhepcumale
   npx supabase secrets set SITE_URL="https://zisanurrahmanbd-netizen.github.io/solutionapp" --project-ref qjcuzydfxbdhepcumale
   ```

   Use `SSLCOMMERZ_SANDBOX=false` and the live Store ID and Store Password when you go live.
4. Deploy the three functions (they have `verify_jwt = false` in `supabase/config.toml`):

   ```bash
   npx supabase functions deploy create-checkout --project-ref qjcuzydfxbdhepcumale
   npx supabase functions deploy payment-ipn --project-ref qjcuzydfxbdhepcumale
   npx supabase functions deploy payment-return --project-ref qjcuzydfxbdhepcumale
   ```
5. In the SSLCommerz merchant panel, set the IPN (Instant Payment Notification) URL to:

   `https://qjcuzydfxbdhepcumale.supabase.co/functions/v1/payment-ipn`
6. Test with the sandbox. The buyer returns to the site, the code is shown, and it can be entered in Plans & Billing.

How it works:
- The browser never sends the price. The Edge Function asks Supabase for the price in `payment_plan_prices`.
- SSLCommerz posts the IPN to `payment-ipn`. The function validates the payment with the SSLCommerz Order Validation API before issuing a code.
- The same code is returned on a repeat delivery, so a retry never issues a second code.
- The buyer can also enter the code later in Plans & Billing. Supabase checks the code before changing the plan.

To change a paid plan price later, update the row in `payment_plan_prices` and the matching plan card in `src/services/subscriptionService.ts`, then rebuild and redeploy the site.

### Payment webhook (automatic activation code)

The Edge Function `payment-webhook` issues the activation code automatically after a verified paid event. It uses a signed webhook, so it works with a payment service or a payment relay that signs requests.

1. Run [`supabase_payment_webhook.sql`](supabase_payment_webhook.sql) in **Supabase Dashboard → SQL Editor** after `supabase_subscription_lock.sql`.
2. Set a server-only secret of 32 or more random characters:

   ```bash
   npx supabase secrets set PAYMENT_WEBHOOK_SECRET="$(openssl rand -hex 32)" --project-ref qjcuzydfxbdhepcumale
   ```

   Or add `PAYMENT_WEBHOOK_SECRET` in **Supabase Dashboard → Edge Functions → Secrets**.
3. Deploy the function:

   ```bash
   npx supabase functions deploy payment-webhook --project-ref qjcuzydfxbdhepcumale
   ```

   [`supabase/config.toml`](supabase/config.toml) sets `verify_jwt = false` for this function because payment services do not send a Supabase login token. The HMAC signature is the authentication.
4. Set your payment service or payment relay to POST to:

   `https://qjcuzydfxbdhepcumale.supabase.co/functions/v1/payment-webhook`

Send these headers:
- `x-webhook-timestamp`: current Unix time in seconds.
- `x-webhook-signature`: `sha256=<hex HMAC-SHA256(secret, timestamp + "." + raw_body)>`.

Send this JSON body:

```json
{
  "id": "evt_123",
  "type": "payment.paid",
  "data": {
    "paymentId": "pay_123",
    "planId": "pro",
    "amount": 4999,
    "currency": "BDT",
    "agencyName": "Agency Name",
    "email": "billing@agency.com"
  }
}
```

The function rejects a bad signature, a timestamp older than 5 minutes, a non-paid event, the wrong plan, currency, or amount, and a missing agency or buyer email. It also rejects a repeat event id or repeat payment id without issuing a second code; a retry returns the first code.

The response includes `activationCode`. Send that code to the buyer. The buyer enters it on the website to activate or renew the plan. This function does not send email by itself.

Test with curl:

```bash
body='{"id":"evt_1","type":"payment.paid","data":{"paymentId":"pay_1","planId":"pro","amount":4999,"currency":"BDT","agencyName":"Test Agency","email":"test@example.com"}}'
ts=$(date +%s)
sig=$(printf '%s.%s' "$ts" "$body" | openssl dgst -sha256 -hmac "$PAYMENT_WEBHOOK_SECRET" -hex | sed 's/^.* //')
curl -X POST "https://qjcuzydfxbdhepcumale.supabase.co/functions/v1/payment-webhook" \
  -H "Content-Type: application/json" \
  -H "x-webhook-timestamp: $ts" \
  -H "x-webhook-signature: sha256=$sig" \
  --data "$body"
```

---

## 📄 License
Open-source software licensed under the [MIT license](LICENSE).