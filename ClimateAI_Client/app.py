import streamlit as st
import pandas as pd
import numpy as np
from pathlib import Path
from statsmodels.tsa.statespace.sarimax import SARIMAX

st.set_page_config(page_title='ClimateAI', page_icon='🌡️', layout='wide')
DATA = Path(__file__).parent / 'data' / 'surface-air-temperature-monthly-mean.csv'

@st.cache_data
def load_data():
    df = pd.read_csv(DATA)
    dates = pd.to_datetime(df['month'], format='%Y-%m', errors='raise')
    values = pd.to_numeric(df['mean_temp'], errors='raise')
    s = pd.Series(values.to_numpy(), index=dates, name='temperature').sort_index()
    if s.index.has_duplicates or s.isna().any():
        raise ValueError('Duplicate dates or missing temperatures')
    s = s.asfreq('MS')
    if s.isna().any() or len(s) < 36:
        raise ValueError('Expected at least 36 consecutive monthly observations')
    return s

@st.cache_data(show_spinner=False)
def forecast(values, start, horizon):
    s = pd.Series(values, index=pd.date_range(start, periods=len(values), freq='MS'))
    fit = SARIMAX(s, order=(2,0,1), seasonal_order=(1,0,1,12),
                  enforce_stationarity=False, enforce_invertibility=False).fit(disp=False, maxiter=200)
    pred = fit.get_forecast(steps=horizon)
    ci = pred.conf_int(alpha=.05)
    return pd.DataFrame({'month': pred.predicted_mean.index, 'forecast': pred.predicted_mean.to_numpy(),
                         'lower_95': ci.iloc[:,0].to_numpy(), 'upper_95': ci.iloc[:,1].to_numpy()}), bool(fit.mle_retvals.get('converged', False))

st.title('ClimateAI | Temperature forecasting')
st.caption('Monthly mean temperature · historical station series · SARIMA')
s = load_data()
a,b,c = st.columns(3)
a.metric('Observations', len(s)); b.metric('Latest observation', s.index[-1].strftime('%b %Y')); c.metric('Mean temperature', f'{s.mean():.2f} °C')
history, evaluation, future, about = st.tabs(['History', 'Holdout evaluation', 'Forecast', 'Method & limitations'])
with history:
    st.line_chart(s)
    st.dataframe(s.rename_axis('month').reset_index(), use_container_width=True)
with evaluation:
    st.write('Last 12 months held out. Models use only earlier observations for training.')
    train, test = s.iloc[:-12], s.iloc[-12:]
    if st.button('Run holdout evaluation'):
        with st.spinner('Fitting SARIMA...'):
            pred, converged = forecast(tuple(train), str(train.index[0].date()), 12)
        actual = test.to_numpy(); naive = train.iloc[-12:].to_numpy(); sarima = pred.forecast.to_numpy()
        rows = []
        for name, p in [('Seasonal naive', naive), ('SARIMA', sarima)]:
            err = actual-p
            rows.append({'Model': name, 'MAE (°C)': np.abs(err).mean(), 'RMSE (°C)': np.sqrt(np.mean(err**2))})
        st.dataframe(pd.DataFrame(rows), use_container_width=True)
        st.line_chart(pd.DataFrame({'Actual':actual,'Seasonal naive':naive,'SARIMA':sarima},index=test.index))
        if not converged: st.warning('Optimizer did not converge; interpret results cautiously.')
with future:
    horizon = st.slider('Months after last observation', 1, 24, 12)
    st.info('Forecast starts after the dataset ends, not after today. Intervals are model-based, not guarantees.')
    if st.button('Generate forecast'):
        with st.spinner('Fitting full-history SARIMA...'):
            pred, converged = forecast(tuple(s), str(s.index[0].date()), horizon)
        if not converged: st.warning('Optimizer did not converge; interpret results cautiously.')
        st.line_chart(pred.set_index('month'))
        st.dataframe(pred, use_container_width=True)
        st.download_button('Download forecast CSV', pred.to_csv(index=False), 'forecast.csv', 'text/csv')
with about:
    st.write('SARIMA (2,0,1) × (1,0,1,12). Seasonal naive repeats the previous year. Holdout metrics are calculated from predictions, not hardcoded. Full-history forecasts are fitted separately from the holdout model.')
    st.write('This is a single historical series, not a global climate model. No external weather inputs or current observations are included. Prediction intervals assume the fitted model is appropriate.')
