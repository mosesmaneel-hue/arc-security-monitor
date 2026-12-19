import math
from collections import Counter


def calculate_entropy(values):
    """
    Calculate Shannon entropy of metadata values.

    H(X) = -sum(P(x) * log2(P(x)))
    """

    if not values:
        return 0.0

    counts = Counter(values)
    total = len(values)

    entropy = 0.0

    for count in counts.values():
        probability = count / total
        entropy -= probability * math.log2(probability)

    return round(entropy, 4)


def analyze_traffic_entropy(records):
    """
    Calculate entropy for selected network metadata fields.
    """

    if not records:
        return {
            "destination_port_entropy": 0.0,
            "source_ip_entropy": 0.0,
            "protocol_entropy": 0.0
        }

    destination_ports = [
        record["dst_port"]
        for record in records
        if record.get("dst_port") is not None
    ]

    source_ips = [
        record["src_ip"]
        for record in records
        if record.get("src_ip")
    ]

    protocols = [
        record["protocol"]
        for record in records
        if record.get("protocol")
    ]

    return {
        "destination_port_entropy": calculate_entropy(destination_ports),
        "source_ip_entropy": calculate_entropy(source_ips),
        "protocol_entropy": calculate_entropy(protocols)
    }