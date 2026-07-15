# Student Result Management System (SRMS)

A generic, fully-configurable Student Result Management System. Works for any
university, institute, or school without changing a single line of code —
academic years, departments, subjects, search fields, and result columns are
all configured from the Admin Dashboard.

## Tech Stack

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, React Router, React Hook Form, Axios
- **Backend:** Node.js, Express.js
- **Database:** Firebase Firestore (accessed only via the backend's Admin SDK)
- **Auth:** Firebase Authentication (Admin only — students never log in)
- **File Storage:** Cloudinary (PDF results; Excel files are never stored, only parsed)
- **Excel Parsing:** `xlsx`

## Project Structure

```
student-result-management/
├── backend/          Express REST API
│   └── src/
│       ├── app.ts            Express app factory (no listen — reusable)
│       ├── index.ts          Local/traditional server entry point
│       ├── config/           Firebase Admin + Cloudinary init
│       ├── middleware/       Auth, upload (multer), validation, errors
│       ├── services/         Firestore, Excel, Cloudinary, Search, Results
│       ├── routes/           academicYears, departments, results, public
│       └── types/            Shared TypeScript types
├── frontend/          React admin dashboard + student portal
│   └── src/
│       ├── features/
│       │   ├── auth/                 Admin login
│       │   ├── dashboard/            Admin dashboard (results, years, departments)
│       │   └── student/              Public student search UI (RTL Arabic)
│       ├── hooks/                    useAuth, useAcademicYears, useDepartments, useResults
│       ├── components/ui/            Reusable Button, Input, Select, Card, Modal...
│       └── lib/                      firebase.ts, axios.ts
├── firestore.rules    Locks Firestore to Admin SDK access only
└── firebase.json      Firebase Hosting config for the frontend
```

## How It Stays Generic (no hardcoding)

- **Academic Years / Departments** — plain admin-managed text records (CRUD + hide).
- **Excel columns** — the backend reads *only* the first sheet as its source of
  truth. It also handles real-world **multi-row/merged headers** generically:
  using the sheet's own merged-cell metadata (not any hardcoded subject list),
  it combines a subject name merged across "Score"/"Grade" sub-columns into one
  descriptive label per column (e.g. `"Anatomy - Score"`, `"Anatomy - Grade"`),
  and drops rows that are clearly metadata (like a row of "max mark = 100"
  values) instead of leaking them into a label. Nothing about column names or
  subjects is assumed anywhere in the code.
- **Dates** — spreadsheet date cells (e.g. birth dates) are parsed into real
  dates and normalized to `YYYY-MM-DD`, never stored as a raw Excel serial
  number or a locale-ambiguous string.
- **Search fields** — the admin explicitly maps one or two of the *detected*
  columns as search keys after previewing the file, and marks each one as
  **Text** or **Date**. Date fields render to students as separate day/month/
  year selects instead of one free-text box, avoiding format mismatches. This
  mapping is stored per result and drives both the student search form
  (labels + field count + input type) and the Firestore query.
- **Student records** — every column from the source file is stored dynamically
  on the student document (`Record<string, string | number | null>`), so any
  subject/column set works without code changes. Admins can also rename or
  delete a column after import (see "Managing Imported Data" below) without
  touching any code.
- **PDF verification** — reuses the exact same preview + mapping + Firestore
  lookup pipeline as Excel results, just gated behind a PDF download instead of
  displaying raw columns.
- **Uploaded filenames** — multipart filenames (e.g. Arabic PDF names) are
  re-decoded from Latin-1 to UTF-8 defensively, so non-ASCII filenames display
  correctly instead of as mojibake.

## Setup

### 1. Firebase project

1. Create a project at https://console.firebase.google.com.
2. **Authentication** → Sign-in method → enable **Email/Password**.
3. **Authentication** → Users → add your admin account(s) manually (students never sign up/in).
4. **Firestore Database** → create in production mode (any region).
5. Deploy `firestore.rules` (from the repo root):
   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add        # select your project
   firebase deploy --only firestore:rules
   ```
6. **Project Settings → Service accounts** → Generate new private key. This
   gives you `project_id`, `client_email`, and `private_key` for the backend `.env`.
7. **Project Settings → General → Your apps** → add a Web app to get the
   client config (`apiKey`, `authDomain`, etc.) for the frontend `.env`.

### 2. Cloudinary

1. Create a free account at https://cloudinary.com.
2. From the Dashboard, copy your **Cloud name**, **API Key**, and **API Secret**
   into the backend `.env`.

### 3. Backend

```bash
cd backend
cp .env.example .env      # fill in Firebase Admin + Cloudinary credentials
npm install
npm run dev                # http://localhost:5000
```

### 4. Frontend

```bash
cd frontend
cp .env.example .env      # fill in Firebase Web config + VITE_API_BASE_URL
npm install
npm run dev                # http://localhost:5173
```

Visit `http://localhost:5173/admin/login` to sign in as an admin, and
`http://localhost:5173/` for the public student portal.

## Deployment

- **Frontend** → Firebase Hosting:
  ```bash
  cd frontend && npm run build
  cd .. && firebase deploy --only hosting
  ```
- **Backend** → Any Node host that supports long-running Express servers
  (Cloud Run, Render, Railway, an EC2/VM, etc.). Set `CORS_ORIGIN` to your
  deployed frontend URL, and point the frontend's `VITE_API_BASE_URL` at the
  deployed backend's `/api` path.

## Managing Imported Data (Admin)

From a result's detail page, the admin can:

- **Browse every imported student**, not just a 10-row sample — the list loads
  in pages of 50 with a "Load More" button (`GET /results/:id/students`,
  cursor-paginated so it stays fast even for large cohorts).
- **Rename a column** (hover a column header → ✎) — updates the label
  everywhere: the result's `columns` list, `searchFields`/`verificationColumns`
  if that column is used for search, and every already-imported student
  document (`PUT /results/:id/columns/rename`).
- **Delete a column entirely** (hover a column header → ✕) — removes it from
  the result's metadata and from every student document
  (`POST /results/:id/columns/delete`). Blocked if the column is currently
  used as an active search field, to avoid silently breaking student search.

Both operations batch their Firestore writes in pages of ~400 so they scale
safely to results with thousands of students.

### Row order matches the source file

Every imported student is tagged with a hidden `__srms_row_order` field set to
its row index at import time, and all listing/pagination (admin preview and
"Load More") is ordered by that field — never by Firestore's document ID,
which has no relation to insertion order and would otherwise scramble the
row order students appear in.

**If you imported data before this fix was deployed**, those existing student
records don't have `__srms_row_order` yet, so they won't appear in
order-dependent queries. Use **Replace Excel Data** (or **Replace Verification
Excel Data** for PDF results) on that result to re-import the same file — this
backfills the order field and doesn't require changing anything else.

## Core Workflows

**Admin → Add Result (Excel):**
Select Academic Year + Department + "Excel Result" → upload the workbook →
preview detected columns/rows (nothing is imported yet) → choose one or two
search fields from the detected columns → confirm → all rows are imported into
`results/{resultId}/students` → Publish when ready.

**Admin → Add Result (PDF):**
Same flow, but also upload a verification Excel (used only to validate search
fields; the PDF itself is the deliverable, stored in Cloudinary). Publishing
requires students to pass the same search-field verification before the
"View PDF Result" button appears.

**Student:**
Select Academic Year + Department (both fetched live, hidden ones excluded) →
if multiple published results match, choose one → the search form is generated
automatically from the admin's field mapping (1 or 2 inputs, labeled with the
real column names) → matching student's full row (or verified PDF link) is
displayed.

## Security Notes

- Firestore rules deny **all** direct client access — every read/write goes
  through the backend's Admin SDK, gated by `requireAdminAuth` on every
  mutating admin route.
- Cloudinary and Firebase Admin credentials live only in the backend's `.env`
  and are never sent to the browser.
- Excel files are parsed in memory (`multer` memory storage) and never written
  to disk or persisted — only their extracted rows are stored in Firestore.
- Search is always scoped to a single, already-selected, **published** result;
  the system never scans across all students.
