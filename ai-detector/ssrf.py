"""
SSRF validator mirroring com.blockvault.service.security.SsrfValidator.
Validates camera stream URLs before opening them in OpenCV.
"""

import ipaddress
import socket
from urllib.parse import urlparse


class SsrfError(ValueError):
    """Raised when a stream URL fails SSRF safety checks."""


ALLOWED_SCHEMES = {"http", "https", "rtsp", "rtsps"}

# Cloud metadata endpoints always blocked
ALWAYS_BLOCKED_IPS = {
    ipaddress.ip_address("169.254.169.254"),
    ipaddress.ip_address("169.254.170.2"),
    ipaddress.ip_address("100.100.100.200"),
}


def validate_stream_url(url: str, allow_lan_ips: bool = True) -> str:
    if not url or not url.strip():
        raise SsrfError("Stream URL is empty.")

    parsed = urlparse(url.strip())
    scheme = (parsed.scheme or "").lower()
    if scheme not in ALLOWED_SCHEMES:
        raise SsrfError(f"Disallowed stream URL scheme: '{scheme}'. Allowed: {sorted(ALLOWED_SCHEMES)}")

    hostname = parsed.hostname
    if not hostname:
        raise SsrfError(f"Missing hostname in stream URL: '{url}'")

    # Reject obvious metadata hostnames
    if hostname.lower() in {"metadata.google.internal", "metadata.goog"}:
        raise SsrfError(f"Blocked metadata hostname: '{hostname}'")

    try:
        addr_info = socket.getaddrinfo(hostname, parsed.port or (443 if scheme == "https" else 80))
    except socket.gaierror as e:
        raise SsrfError(f"Unable to resolve stream host '{hostname}': {e}") from e

    if not addr_info:
        raise SsrfError(f"No IP addresses resolved for '{hostname}'")

    for entry in addr_info:
        ip_str = entry[4][0]
        ip = ipaddress.ip_address(ip_str)
        if ip.is_unspecified or ip.is_multicast:
            raise SsrfError(f"Blocked unspecified/multicast IP '{ip}' for host '{hostname}'")
        if ip in ALWAYS_BLOCKED_IPS or ip.is_link_local:
            raise SsrfError(f"Blocked link-local/metadata IP '{ip}' for host '{hostname}'")
        if ip.is_loopback and not allow_lan_ips:
            raise SsrfError(f"Blocked loopback IP '{ip}' for host '{hostname}'")
        if ip.is_private and not allow_lan_ips:
            raise SsrfError(f"Blocked private LAN IP '{ip}' for host '{hostname}'")

    return url.strip()
