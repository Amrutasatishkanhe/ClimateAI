from pathlib import Path

import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware

BASE_DIR = Path(__file__).resolve().parent.parent

MODEL_PATH = BASE_DIR / "Models" / "optimized_sarima_model.pkl"
DATA_PATH = BASE_DIR / "Data" / "surface-air-temperature-monthly-mean.csv"

app = FastAPI(
    title="ClimateAI API",
    description="Monthly mean air-temperature forecasting API",
    version="1.0.0"
)

# Development setting. Restrict origins before production deployment.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET"],
    allow_headers=["*"],
)

model = None
history = None


@app.on_event("startup")
def load_resources():
    global model, history

    if not MODEL_PATH.exists():
        raise RuntimeError(f"Model not found: {MODEL_PATH}")

    if not DATA_PATH.exists():
        raise RuntimeError(f"Dataset not found: {DATA_PATH}")

    model = joblib.load(MODEL_PATH)

    df = pd.read_csv(DATA_PATH)
    df["month"] = pd.to_datetime(df["month"], format="%Y-%m")
    df = df.sort_values("month")

    history = df


@app.get("/")
def root():
    return {
        "message": "ClimateAI API is running",
        "model": "SARIMA",
        "status": "healthy"
    }


@app.get("/api/forecast")
def get_forecast(
    steps: int = Query(default=12, ge=1, le=36)
):
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")

    try:
        result = model.get_forecast(steps=steps)
        predictions = result.predicted_mean
        confidence = result.conf_int()

        forecast_data = []

        for i in range(len(predictions)):
            forecast_data.append({
                "month": predictions.index[i].strftime("%Y-%m"),
                "predicted_temperature": round(float(predictions.iloc[i]), 2),
                "lower_ci": round(float(confidence.iloc[i, 0]), 2),
                "upper_ci": round(float(confidence.iloc[i, 1]), 2)
            })

        return {
            "forecast_months": steps,
            "unit": "°C",
            "data": forecast_data
        }

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/api/history")
def get_history():
    if history is None:
        raise HTTPException(status_code=503, detail="Dataset not loaded")

    records = history.copy()
    records["month"] = records["month"].dt.strftime("%Y-%m")

    return {
        "total_records": len(records),
        "unit": "°C",
        "data": [
            {
                "month": row["month"],
                "mean_temperature": round(float(row["mean_temp"]), 2)
            }
            for _, row in records.iterrows()
        ]
    }


@app.get("/api/metrics")
def get_metrics():
    return {
        "model": "SARIMA",
        "cross_validation": {
            "mean_mae": 0.4096,
            "mean_rmse": 0.4935
        },
        "holdout_test": {
            "mae": 0.5934,
            "rmse": 0.6483
        },
        "note": "Seasonal Naive performed better on the final holdout year. Metrics are from the previously evaluated model configuration."
    }
