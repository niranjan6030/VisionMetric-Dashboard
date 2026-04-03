import cv2
import threading
import numpy as np
import time
from typing import Tuple, Optional, List, Dict, Any
from engine.detector import BaseDetector
from engine.benchmark import Benchmark

class VideoStream:
    def __init__(self, src: int = 0, detector: Optional[BaseDetector] = None) -> None:
        self.stream = cv2.VideoCapture(src)
        self.grabbed, self.frame = self.stream.read()
        self.stopped = False
        self.detector = detector
        self.benchmark = Benchmark()
        self.metrics: Dict[str, float] = {"avg_latency_ms": 0.0, "fps": 0.0}
        self.latest_detections: List[Dict[str, Any]] = []
        self.lock = threading.Lock()

    def start(self) -> 'VideoStream':
        threading.Thread(target=self._update, args=(), daemon=True).start()
        return self

    def _update(self) -> None:
        while not self.stopped:
            grabbed, frame = self.stream.read()
            if not grabbed:
                frame = np.zeros((480, 640, 3), dtype=np.uint8)
                t = time.time()
                x = int(320 + 200 * np.cos(t))
                y = int(240 + 150 * np.sin(t))
                cv2.circle(frame, (x, y), 30, (255, 0, 0), -1)
                cv2.putText(frame, "Synthetic Feed", (50, 50), cv2.FONT_HERSHEY_SIMPLEX, 1, (255, 255, 255), 2)
                grabbed = True
                time.sleep(0.03)
            
            self.benchmark.start()
            
            if self.detector:
                frame, detections = self.detector.detect(frame)
            else:
                detections = []
                
            self.benchmark.end()
            
            with self.lock:
                self.grabbed = grabbed
                self.frame = frame
                self.latest_detections = detections
                self.metrics = self.benchmark.get_metrics()

    def read(self) -> Tuple[bool, Optional[np.ndarray], List[Dict[str, Any]], Dict[str, float]]:
        with self.lock:
            if self.frame is not None:
                return self.grabbed, self.frame.copy(), self.latest_detections, self.metrics
            return False, None, [], {}

    def stop(self) -> None:
        self.stopped = True
        self.stream.release()
