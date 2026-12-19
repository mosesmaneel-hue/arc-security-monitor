from scapy.all import IP, TCP
from scapy.layers.tls.all import TLS, TLSClientHello
from capture.metadata import extract_metadata
import requests

# Create a synthetic TLS ClientHello packet
packet = (
    IP(src="192.168.1.10", dst="8.8.8.8")
    / TCP(sport=54321, dport=443)
    / TLS(msg=[TLSClientHello()])
)

# Extract metadata
metadata = extract_metadata(packet)

print("Extracted TLS metadata:")
print(metadata)

# Send metadata to FastAPI
response = requests.post(
    "http://127.0.0.1:8000/api/traffic/ingest",
    json=metadata
)

print("\nAPI response:")
print(response.status_code)
print(response.json())