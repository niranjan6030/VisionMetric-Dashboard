# Video Processing Dashboard

## Overview
A high-performance video processing system separating the core engine from the user interface.

## Technical Stack
- OpenCV
- Streamlit
- Python 3
- NumPy

## Key Performance Metrics
- Real-time Frames Per Second (FPS)
- Inference Latency per Frame (ms)

## Structure
- `engine/` module containing camera and detector logics.
- `dashboard/` module containing Streamlit implementation.

## Setup
```bash
pip install -r requirements.txt
streamlit run dashboard/app.py
```
