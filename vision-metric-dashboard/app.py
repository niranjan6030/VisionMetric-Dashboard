import streamlit as st
import cv2
import time
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from engine.camera import VideoStream
from engine.detector import DummyDetector

st.set_page_config(page_title="Video Processing Dashboard", layout="wide")

@st.cache_resource
def get_video_stream() -> VideoStream:
    detector = DummyDetector()
    vs = VideoStream(src=0, detector=detector).start()
    return vs

def main() -> None:
    st.title("Video Processing Dashboard")
    
    vs = get_video_stream()
    
    col1, col2 = st.columns([3, 1])
    
    with col1:
        st.subheader("Live Feed")
        frame_placeholder = st.empty()
        
    with col2:
        st.subheader("Metrics")
        fps_metric = st.empty()
        latency_metric = st.empty()
        st.subheader("Detections")
        detections_placeholder = st.empty()
        
    while True:
        grabbed, frame, detections, metrics = vs.read()
        if not grabbed or frame is None:
            st.error("Failed to read from camera.")
            time.sleep(1)
            continue
            
        frame_rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        frame_placeholder.image(frame_rgb, channels="RGB", use_container_width=True)
        
        fps_metric.metric("FPS", f"{metrics.get('fps', 0):.2f}")
        latency_metric.metric("Inference Latency (ms)", f"{metrics.get('avg_latency_ms', 0):.2f}")
        
        if detections:
            detections_placeholder.json(detections)
        else:
            detections_placeholder.write("No detections.")
            
        time.sleep(0.03)

if __name__ == "__main__":
    main()
