import time
from typing import Dict, List

class Benchmark:
    def __init__(self) -> None:
        self.history: List[float] = []
        self.start_time: float = 0.0

    def start(self) -> None:
        self.start_time = time.perf_counter()

    def end(self) -> float:
        duration = time.perf_counter() - self.start_time
        self.history.append(duration)
        if len(self.history) > 100:
            self.history.pop(0)
        return duration

    def get_metrics(self) -> Dict[str, float]:
        if not self.history:
            return {"avg_latency_ms": 0.0, "fps": 0.0}
        avg_latency = sum(self.history) / len(self.history)
        fps = 1.0 / avg_latency if avg_latency > 0 else 0.0
        return {
            "avg_latency_ms": avg_latency * 1000.0,
            "fps": fps
        }
