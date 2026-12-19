import hashlib

try:
    from scapy.layers.tls.all import (
        TLS_Ext_SupportedGroups,
        TLS_Ext_SupportedPointFormat,
    )
except ImportError:
    TLS_Ext_SupportedGroups = None
    TLS_Ext_SupportedPointFormat = None


def is_grease(value):
    """
    Identify GREASE values that must be excluded from JA3.
    """

    value = int(value)

    return (
        (value & 0x0F0F) == 0x0A0A
        and ((value >> 8) & 0xFF) == (value & 0xFF)
    )


def calculate_ja3(client_hello):
    """
    Generate a JA3 fingerprint from a Scapy TLS ClientHello.

    Returns the JA3 string and its MD5 hash.
    """

    # 1. TLS version
    version = int(client_hello.version)

    # 2. Cipher suites
    ciphers = [
        int(cipher)
        for cipher in (client_hello.ciphers or [])
        if not is_grease(cipher)
    ]

    # 3. Extensions
    extensions = []
    supported_groups = []
    point_formats = []

    for extension in (client_hello.ext or []):

        extension_type = int(extension.type)

        if not is_grease(extension_type):
            extensions.append(extension_type)

        # Supported groups
        if TLS_Ext_SupportedGroups is not None and isinstance(extension, TLS_Ext_SupportedGroups):

            supported_groups = [
                int(group)
                for group in (extension.groups or [])
                if not is_grease(group)
            ]

        # EC point formats
        elif TLS_Ext_SupportedPointFormat is not None and isinstance(
            extension,
            TLS_Ext_SupportedPointFormat
        ):

            point_formats = [
                int(point)
                for point in (extension.ecpl or [])
            ]

    # 4. Construct JA3 string
    ja3_string = ",".join([
        str(version),
        "-".join(map(str, ciphers)),
        "-".join(map(str, extensions)),
        "-".join(map(str, supported_groups)),
        "-".join(map(str, point_formats))
    ])

    # 5. Generate MD5 fingerprint
    ja3_hash = hashlib.md5(
        ja3_string.encode("ascii")
    ).hexdigest()

    return {
        "ja3_string": ja3_string,
        "ja3_hash": ja3_hash
    }


def analyze_tls_metadata(records):
    """
    Analyze extracted TLS handshake metadata.
    """

    tls_connections = []

    for record in records:

        handshake_type = record.get(
            "tls_handshake_type"
        )

        if handshake_type not in (
            "ClientHello",
            "ServerHello"
        ):
            continue

        tls_connections.append({
            "flow_id": record.get("flow_id"),
            "src_ip": record.get("src_ip"),
            "dst_ip": record.get("dst_ip"),
            "src_port": record.get("src_port"),
            "dst_port": record.get("dst_port"),
            "handshake_type": handshake_type,
            "tls_version": record.get("tls_version"),
            "ja3_string": record.get("ja3_string"),
            "ja3_hash": record.get("ja3_hash"),
            "timestamp": record.get("timestamp")
        })

    return {
        "total_tls_connections": len(tls_connections),
        "tls_handshakes": tls_connections
    }
