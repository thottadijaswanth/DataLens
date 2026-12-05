# DataLens Zero-Budget Deployment Evaluation (Phase 8)

This document records the verified evaluation of genuinely free hosting options against DataLens's architectural requirements:
- **Strict zero-budget / no credit card required**
- **Python 3.12 + FastAPI + Pandas + NumPy + SciPy + Statsmodels + Scikit-learn + OpenPyXL + ReportLab**
- **File uploads up to 50 MB (CSV/XLSX/XLS)**
- **Stateful multi-step workflow** (original/working snapshots, undo/redo history, SQLite metadata)

---

## 1. Free Hosting Provider Comparison

| Provider | Credit Card Required? | Free Compute / RAM | Sleep / Inactivity Rules | Storage Persistence | Verdict for DataLens |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Render (Free Web Service)** | **No** | 512 MB RAM, ~0.1 vCPU | Sleeps after **15 min** idle (~1 min cold start) | **Ephemeral only** — local SQLite & files wiped on sleep/redeploy | **Partial / Demo only:** Works for tiny datasets (<5 MB), but loses SQLite/files on sleep and risks OOM on larger datasets or ML runs. |
| **Railway (Free Plan)** | **No** | 0.5 GB RAM, 1 vCPU, `$1/mo` credit | Sleeps after 5–10 min idle | 0.5 GB volume; pauses if `$1/mo` credit is exhausted | **Limited:** `$1/mo` credit limits active usage; 0.5 GB RAM constrains Pandas + ML. |
| **Vercel (Hobby)** | **No** | Serverless functions | Cold starts | Stateless / ephemeral | **Frontend only:** Default **4.5 MB** request body limit (`20 MiB` beta requires 4 GB RAM setting) and serverless limits break DataLens's stateful upload + Python scientific stack. |
| **Cloudflare Pages / Workers** | **No** | **10 ms CPU/request** (Free) | N/A | Stateless | **Frontend only:** 10 ms CPU cap cannot run Pandas, SciPy, Scikit-learn, or ReportLab PDF generation. |
| **PythonAnywhere (Free)** | **No** | Shared pool, **100 CPU-s/day** | Expires after 1 month inactivity | **512 MiB total disk** | **Unsuitable:** Scientific Python dependencies consume nearly all/more than the 512 MiB disk cap; ASGI/FastAPI support is experimental. |
| **Hugging Face Spaces** | **No** | Static or shared ZeroGPU Gradio | Sleeps on idle | Ephemeral | **Unsuitable:** Standard CPU custom Docker/FastAPI apps require PRO ($9/mo). |
| **Fly.io** | **Yes** (for $5/mo tier; $1/7-day without) | 256 MB RAM/machine | Auto-stop | Volumes capped; crossing $5 bills full month | **Not zero-card:** Requires card for ongoing use + risk of surprise billing; 256 MB RAM is too small for SciPy/Scikit-learn. |
| **Koyeb (Eco)** | **Yes** ($29 pre-auth hold) | 512 MB RAM, 0.1 vCPU | Scales to zero after 1 hr | Ephemeral | **Not zero-card:** Requires credit card verification. |
| **Oracle Cloud / Google Cloud Run** | **Yes** | Generous / usage-capped | Varies / idle reclamation | Cloud storage | **Not zero-card:** Requires credit card identity verification and active billing profile. |

---

## 2. Architectural Assessment & Honest Recommendation

1. **No single zero-cost, no-credit-card cloud host meets all DataLens requirements cleanly.**
   - **Memory & CPU:** Importing Pandas, SciPy, Statsmodels, and Scikit-learn together leaves tight headroom inside a `512 MB` container when processing multi-megabyte Excel/CSV files or training Random Forests.
   - **State & Privacy:** Free PaaS tiers (such as Render Free) use ephemeral disks that delete `storage/datalens.db` and `storage/datasets/` whenever the service sleeps after 15 minutes of inactivity.
   - **Upload Limits:** Serverless hosts (Vercel's 4.5 MB default payload cap, Cloudflare's 10 ms CPU cap) cannot process DataLens file uploads directly.

2. **Recommended Zero-Cost Architecture (Retained Primary Setup):**
   - **Local Host + Same-Network Mobile/Tablet Access:** Running the FastAPI backend and Vite frontend locally on Windows requires **$0**, **no credit card**, gives full local CPU/RAM, keeps user datasets **100% private on your machine**, and supports **Android phones and tablets** on the same Wi-Fi via Vite's LAN host binding (`http://<YOUR-PC-IP>:5173/`).
   - **Optional Hybrid Split (if public web preview is needed later without a card):** Host the built `frontend/` statically on **Cloudflare Pages** or **Vercel** (`VITE_API_BASE_URL` pointing to the API) and run the backend on **Render Free** strictly for small demo files (< 5–10 MB) with the understanding that data resets on sleep.

*(Note: DataLens has **not** been deployed to a third-party cloud host. The verified local deployment remains the primary production-ready configuration.)*
