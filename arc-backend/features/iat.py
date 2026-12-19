import numpy as np
from collections import defaultdict


def calculate_iat(timestamps):
    """
    Calculate inter-arrival time statistics.
    Timestamps must be Unix timestamps in seconds.
    """

    if len(timestamps) < 2:
        return {
            "mean_iat": 0.0,
            "min_iat": 0.0,
            "max_iat": 0.0,
            "std_iat": 0.0,
            "iat_values": []
        }

    timestamps = sorted(float(t) for t in timestamps)

    intervals = np.diff(timestamps)

    return {
        "mean_iat": round(float(np.mean(intervals)), 6),
        "min_iat": round(float(np.min(intervals)), 6),
        "max_iat": round(float(np.max(intervals)), 6),
        "std_iat": round(float(np.std(intervals)), 6),
        "iat_values": [round(float(x), 6) for x in intervals]
    }


def analyze_traffic_iat(records):
    """
    Calculate IAT separately for each network flow.
    """

    flow_timestamps = defaultdict(list)

    for record in records:

        flow_id = record.get("flow_id")
        timestamp = record.get("timestamp_epoch")

        if flow_id is not None and timestamp is not None:
            flow_timestamps[flow_id].append(timestamp)

    flow_results = {}

    all_intervals = []

    for flow_id, timestamps in flow_timestamps.items():

        result = calculate_iat(timestamps)

        flow_results[flow_id] = result

        all_intervals.extend(result["iat_values"])

    overall = calculate_iat_from_intervals(all_intervals)

    return {
        **overall,
        "flow_count": len(flow_timestamps),
        "flow_iat": flow_results
    }


def calculate_iat_from_intervals(intervals):

    if not intervals:
        return {
            "mean_iat": 0.0,
            "min_iat": 0.0,
            "max_iat": 0.0,
            "std_iat": 0.0,
            "iat_values": []
        }

    return {
        "mean_iat": round(float(np.mean(intervals)), 6),
        "min_iat": round(float(np.min(intervals)), 6),
        "max_iat": round(float(np.max(intervals)), 6),
        "std_iat": round(float(np.std(intervals)), 6),
        "iat_values": [
            round(float(x), 6) for x in intervals
        ]
    }