import requests
from datetime import datetime, timezone

API_URL = "http://127.0.0.1:8000/api/traffic/ingest"

base_time = 1797674400

traffic_records = [
    {
        "src_ip": "192.168.1.10",
        "dst_ip": "8.8.8.8",
        "src_port": 54321,
        "dst_port": 443,
        "protocol": "TCP",
        "packet_size": 1200,
        "ttl": 64,
        "is_dns": False,
        "flow_id": "flow-001"
    },
    {
        "src_ip": "192.168.1.11",
        "dst_ip": "1.1.1.1",
        "src_port": 54322,
        "dst_port": 443,
        "protocol": "TCP",
        "packet_size": 950,
        "ttl": 64,
        "is_dns": False,
        "flow_id": "flow-002"
    },
    {
        "src_ip": "192.168.1.11",
        "dst_ip": "1.1.1.1",
        "src_port": 54322,
        "dst_port": 443,
        "protocol": "TCP",
        "packet_size": 1050,
        "ttl": 64,
        "is_dns": False,
        "flow_id": "flow-002"
    },
    {
        "src_ip": "192.168.1.12",
        "dst_ip": "8.8.4.4",
        "src_port": 54323,
        "dst_port": 53,
        "protocol": "UDP",
        "packet_size": 180,
        "ttl": 64,
        "is_dns": True,
        "flow_id": "flow-003"
    },
    {
        "src_ip": "192.168.1.13",
        "dst_ip": "142.250.183.14",
        "src_port": 54324,
        "dst_port": 80,
        "protocol": "TCP",
        "packet_size": 1400,
        "ttl": 64,
        "is_dns": False,
        "flow_id": "flow-004"
    },
    {
        "src_ip": "192.168.1.14",
        "dst_ip": "203.0.113.50",
        "src_port": 54325,
        "dst_port": 60000,
        "protocol": "UDP",
        "packet_size": 60000,
        "ttl": 32,
        "is_dns": False,
        "flow_id": "flow-005"
    }
]

for index, record in enumerate(traffic_records):

    timestamp_epoch = base_time + index

    record["timestamp_epoch"] = timestamp_epoch
    record["timestamp"] = datetime.fromtimestamp(
        timestamp_epoch,
        timezone.utc
    ).isoformat()

    response = requests.post(API_URL, json=record)

    print(
        f"Record {index + 1}: "
        f"HTTP {response.status_code}"
    )

print("\nTraffic ingestion completed.")