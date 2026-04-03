from abc import ABC, abstractmethod
import numpy as np
from typing import Tuple, List, Dict, Any
import cv2

class BaseDetector(ABC):
    @abstractmethod
    def detect(self, frame: np.ndarray) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
        pass

class DummyDetector(BaseDetector):
    def detect(self, frame: np.ndarray) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
        detections: List[Dict[str, Any]] = [{"label": "dummy", "confidence": 0.99, "bbox": [0, 0, 100, 100]}]
        cv2.rectangle(frame, (0, 0), (100, 100), (0, 255, 0), 2)
        cv2.putText(frame, "dummy 0.99", (0, 15), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 2)
        return frame, detections
