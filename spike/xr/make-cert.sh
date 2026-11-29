#!/usr/bin/env bash
# Makes a self-signed certificate for the XR spike server, valid 30 days.
# Usage: spike/xr/make-cert.sh [ip]   (default: this Mac's Wi-Fi address)
# Writes media/certs/spike.crt and media/certs/spike.key. media/ is ignored by git,
# and nothing is added to the system keychain.
set -euo pipefail
cd "$(dirname "$0")/../.."
ip="${1:-$(ipconfig getifaddr en0)}"
mkdir -p media/certs
openssl req -x509 -newkey rsa:2048 -nodes -days 30 \
  -subj "/CN=language-room-spike" \
  -addext "subjectAltName=IP:$ip,DNS:localhost" \
  -keyout media/certs/spike.key -out media/certs/spike.crt 2>/dev/null
chmod 600 media/certs/spike.key
echo "wrote media/certs/spike.crt and media/certs/spike.key for $ip and localhost"
