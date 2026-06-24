# Shipper Label Generator

A production-quality full-stack web application for generating pharmaceutical shipper labels. Operations teams enter a material number and upload two PDFs; the app extracts data, displays a review/edit form, generates a labeled PDF, and uploads it to Azure Blob Storage.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the Express API server (port 8080, path `/api`)
- `bash backend/start.sh` — run the Python FastAPI backend (port 8090, path `/api/v1`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- **Frontend**: React 19 + Vite, Tailwind CSS v4, shadcn/ui, React Hook Form + Zod, TanStack Query
- **Backend**: Python 3.11, FastAPI, Uvicorn, Pydantic v2, azure-storage-blob, reportlab
- **Express API Server**: Express 5, for `/api/healthz` health check
- **DB**: PostgreSQL + Drizzle ORM (available but not yet used by shipper flow)
- **Routing**: reverse proxy routes `/api/v1/*` (most-specific) → Python FastAPI; `/api/*` → Express

## Where things live

- `artifacts/shipper-label/` — React + Vite frontend (preview path `/`)
- `backend/` — Python FastAPI backend (served at `/api/v1/`)
  - `backend/app/services/database.py` — `get_material_details()` stub → plug in your real DB function here
  - `backend/app/services/extractor.py` — `extract_formula_data()` and `extract_storage_data()` stubs → plug in your real PDF extraction
  - `backend/app/services/pdf_generator.py` — `fill_template()` stub → plug in your real template filler
  - `backend/app/services/azure_storage.py` — `upload_pdf_to_blob()` → real Azure upload (works when `AZURE_STORAGE_CONNECTION_STRING` is set)
  - `backend/templates/shipper_template.pdf` — placeholder template; replace with your real template
- `lib/api-spec/openapi.yaml` — API contract (source of truth)
- `lib/api-client-react/src/generated/` — generated React Query hooks (do not hand-edit)
- `lib/api-zod/src/generated/` — generated Zod schemas for server validation

## Architecture decisions

- **Python FastAPI at `/api/v1/`, Express at `/api/`**: The reverse proxy routes by most-specific prefix. The Python backend handles all shipper logic; the Express server handles the base `/api/healthz` endpoint only.
- **Stub-then-replace pattern**: All four existing Python functions (`get_material_details`, `extract_formula_data`, `extract_storage_data`, `fill_template`) have clearly marked stub implementations returning realistic data. Replace the stub bodies to connect your real business logic.
- **Fixed distributor info in backend only**: `distributed_by` is never accepted from the frontend — the backend always injects the canonical Kenvue Brands LLC text before PDF generation, preventing tampering.
- **UUID-based temp files**: Each generation request uses a UUID directory under `tempfile.mkdtemp()`, preventing collisions between concurrent users. Files are cleaned up in `finally` blocks.
- **Azure in stub mode when connection string is absent**: `upload_pdf_to_blob()` logs a warning and returns the blob path string without uploading if `AZURE_STORAGE_CONNECTION_STRING` is not set, letting the download flow work end-to-end in development.

## Product

- **Step 1 — Upload**: Enter material number, drag-and-drop Master Formula PDF and Storage & Shipping PDF, click Extract Data
- **Step 2 — Review**: Edit all extracted fields in a two-column form; read-only distributor section at the bottom
- **Step 3 — Generate**: Animated progress through PDF generation and Azure upload phases
- **Step 4 — Complete**: Download the generated PDF; option to generate another label

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- After every OpenAPI spec change, always run `pnpm --filter @workspace/api-spec run codegen` before touching the frontend
- Python backend reads `PORT` from env (defaults to 8090) — the artifact.toml passes `PORT=8090` to the dev run command
- `lib/api-zod/tsconfig.json` must include `"lib": ["dom", "es2022"]` — the generated Zod schemas use `File` and `Blob` types
- Do not restart the frontend workflow until the design subagent has finished (shows broken app otherwise)

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- Python backend stubs are in `backend/app/services/` — each file has a clearly marked `--- STUB ---` block to replace
