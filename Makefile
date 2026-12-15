.PHONY: install api web test e2e seed build serve

install:            ## Install backend and frontend dependencies
	cd backend && python3 -m venv .venv && .venv/bin/pip install -e ".[dev]"
	cd frontend && npm install

api:                ## Run the API on :8000 with demo data
	cd backend && SEED_DEMO_DATA=true .venv/bin/uvicorn app.main:app --reload --port 8000

web:                ## Run the frontend on :5173 (proxies /api to :8000)
	cd frontend && npm run dev

test:               ## Backend tests + frontend type-check
	cd backend && .venv/bin/python -m pytest -q
	cd frontend && npm run typecheck

e2e:                ## Browser test of the whole flow (needs `make api` and `make web` running, and Playwright)
	node e2e/flow.js

seed:               ## Wipe the database and load the demo data again
	cd backend && .venv/bin/python -m app.seed --reset

build:              ## Build the frontend into frontend/dist
	cd frontend && npm run build

serve: build        ## Production-like: the API serves the built frontend on :8000
	cd backend && .venv/bin/uvicorn app.main:app --port 8000
