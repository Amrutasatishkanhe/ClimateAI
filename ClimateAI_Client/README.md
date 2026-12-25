# ClimateAI client demo

Streamlit dashboard for the supplied monthly temperature series. This is a separate demo, not a replacement for the original React/FastAPI project. The included notebook is an analysis starting point; validate it before delivery.

## Run locally (Python 3.11 recommended)

```
python -m venv .venv
```
Windows PowerShell: `.\.venv\Scripts\python.exe -m pip install -r requirements.txt` then `.\.venv\Scripts\python.exe -m streamlit run app.py`

macOS/Linux: `.venv/bin/python -m pip install -r requirements.txt` then `.venv/bin/python -m streamlit run app.py`

Open the local URL printed in the terminal. Use History, Holdout evaluation and Forecast tabs. Fitting may take time. Download the forecast as CSV.

## Method
The dashboard fits SARIMA on demand; it does not load the original saved model. The holdout uses the last 12 observations and compares against a seasonal naive baseline. Forecasts fit on the full series and include model-based 95% prediction intervals. The data ends in 2020; forecasts are historical-origin projections, not current weather. No live data, deployment, authentication or production monitoring is configured.

## Client handover checklist
- Run the app and notebook in a clean environment; check convergence, metrics and forecast dates.
- Confirm dataset provenance, units and redistribution rights; supply the client with the source citation.
- Review the original report and reconcile results with this independently fitted demo.
- Agree on hosting, access control, data refresh and acceptance criteria before production deployment.
- Do not include virtual environments, caches, credentials or node_modules in a handover.
