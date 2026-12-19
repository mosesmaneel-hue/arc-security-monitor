from datetime import datetime, timezone
import logging

from scapy.all import IP, TCP, UDP, ICMP, DNS

from scapy.layers.tls.all import (
    TLS,
    TLSClientHello,
    TLSServerHello,
)

from features.tls import calculate_ja3

logger = logging.getLogger("arc.capture.metadata")

TLS_VERSIONS = {
    769: "TLS 1.0",
    770: "TLS 1.1",
    771: "TLS 1.2",
    772: "TLS 1.3",
}


def extract_metadata(packet, data_source="live_capture"):
    """
    Extract network metadata and TLS handshake information from a Scapy packet.

    Does NOT store packet payloads or decrypt TLS traffic.
    """
    if not packet.haslayer(IP):
        return None

    ip_layer = packet[IP]

    protocol = "OTHER"
    src_port = None
    dst_port = None
    tcp_flags = None

    if packet.haslayer(TCP):
        protocol = "TCP"
        tcp_layer = packet[TCP]
        src_port = int(tcp_layer.sport)
        dst_port = int(tcp_layer.dport)
        tcp_flags = str(tcp_layer.flags)

    elif packet.haslayer(UDP):
        protocol = "UDP"
        udp_layer = packet[UDP]
        src_port = int(udp_layer.sport)
        dst_port = int(udp_layer.dport)

    elif packet.haslayer(ICMP):
        protocol = "ICMP"

    timestamp = float(packet.time)

    # Identify DNS metadata (dissected DNS layer or standard port 53)
    is_dns = bool(
        packet.haslayer(DNS) or src_port == 53 or dst_port == 53
    )

    # Initialize TLS metadata
    tls_handshake_type = None
    tls_version = None
    ja3_string = None
    ja3_hash = None

    # Safely inspect TLS ClientHello / ServerHello without ever crashing capture
    try:
        if packet.haslayer(TLSClientHello):
            tls_handshake_type = "ClientHello"
            ja3_result = calculate_ja3(packet[TLSClientHello])
            ja3_string = ja3_result["ja3_string"]
            ja3_hash = ja3_result["ja3_hash"]
        elif packet.haslayer(TLSServerHello):
            tls_handshake_type = "ServerHello"

        if packet.haslayer(TLS):
            version = int(packet[TLS].version)
            tls_version = TLS_VERSIONS.get(version, f"Unknown ({version})")
    except Exception as exc:
        logger.debug("TLS metadata extraction skipped for packet: %s", exc)

    # Build flow identifier
    if src_port is not None and dst_port is not None:
        flow_id = f"{ip_layer.src}:{src_port}-{ip_layer.dst}:{dst_port}-{protocol}"
    else:
        flow_id = f"{ip_layer.src}-{ip_layer.dst}-{protocol}"

    # Construct metadata dict (strictly metadata only, NO packet payloads)
    return {
        "timestamp": datetime.fromtimestamp(timestamp, timezone.utc).isoformat(),
        "timestamp_epoch": timestamp,
        "src_ip": str(ip_layer.src),
        "dst_ip": str(ip_layer.dst),
        "src_port": src_port,
        "dst_port": dst_port,
        "protocol": protocol,
        "packet_size": int(len(packet)),
        "ttl": int(ip_layer.ttl),
        "tcp_flags": tcp_flags,
        "flow_id": flow_id,
        "is_dns": is_dns,
        "tls_handshake_type": tls_handshake_type,
        "tls_version": tls_version,
        "ja3_string": ja3_string,
        "ja3_hash": ja3_hash,
        "data_source": data_source,
    }
