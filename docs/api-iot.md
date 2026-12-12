# AirAware IoT Ingestion Protocol (`ESP32` / External Edge Nodes)

External hardware nodes (ESP32-S3, ESP8266, Raspberry Pi Pico W) push hyperlocal telemetry to AirAware over HTTPS REST and receive confirmation before readings are broadcast to live WebSocket subscribers.

## 1. Endpoint

```http
POST /api/iot/ingest
Content-Type: application/json
X-AirAware-Timestamp: 1797067800
X-AirAware-Signature: sha256=<64-char-lowercase-hex>
```

## 2. JSON Payload Schema

```json
{
  "stationId": "iot-mission-01",
  "recordedAt": "2026-12-12T09:30:00.000Z",
  "environment": "outdoor",
  "metrics": {
    "pm25": 18.4,
    "pm10": 29.1,
    "no2": 22.7,
    "o3": 36.2,
    "co2": 438,
    "vocPpb": 165,
    "temperatureC": 18.6,
    "humidityPct": 58.2
  },
  "firmware": "airaware-esp32-2.4.1"
}
```

### Field Reference

| Field | Type | Required | Bounds | Description |
| :--- | :--- | :--- | :--- | :--- |
| `stationId` | string | Yes | Registered station ID | Target ESP32 node identifier |
| `recordedAt` | ISO-8601 | Optional | UTC timestamp | Server defaults to receipt time if omitted |
| `environment` | string | Optional | `"outdoor"` \| `"indoor"` | Sensor placement context |
| `metrics.pm25` | number | Yes | `0` – `1000` | Fine particulate matter ($\mu\text{g/m}^3$) |
| `metrics.pm10` | number | Yes | `0` – `1500` | Coarse particulate matter ($\mu\text{g/m}^3$) |
| `metrics.no2` | number | Optional | `0` – `1000` | Nitrogen dioxide ($\text{ppb}$) |
| `metrics.o3` | number | Optional | `0` – `500` | Ozone ($\text{ppb}$) |
| `metrics.co2` | number | Optional | `300` – `10000` | Carbon dioxide ($\text{ppm}$) |
| `metrics.vocPpb` | number | Optional | `0` – `10000` | Volatile organic compounds ($\text{ppb}$) |
| `metrics.temperatureC` | number | Optional | `-40` – `85` | Ambient temperature ($^\circ\text{C}$) |
| `metrics.humidityPct` | number | Optional | `0` – `100` | Relative humidity ($\%$) |

## 3. HMAC-SHA256 Security Verification (Anti-Injection)

To prevent spoofed telemetry and data injection attacks, AirAware rejects any payload lacking a valid HMAC-SHA256 signature and fresh timestamp.

1. Capture the current Unix epoch in seconds as string `timestamp` (`X-AirAware-Timestamp`).
2. Serialize the exact JSON request body without extra whitespace transformations (`rawBody`).
3. Construct the canonical signing string:
   ```text
   canonical = timestamp + "." + rawBody
   ```
4. Compute `HMAC-SHA256(IOT_HMAC_SECRET, canonical)` and encode as lowercase hex prefixed with `sha256=`:
   ```text
   X-AirAware-Signature: sha256=9f8e7d6c...
   ```
5. Replay protection: timestamps older or newer than **300 seconds (5 minutes)** from server UTC time return `401 Unauthorized`.

## 4. ESP32 Arduino / C++ Reference (`mbedTLS`)

```cpp
#include <WiFi.h>
#include <HTTPClient.h>
#include <mbedtls/md.h>

String computeHmacSha256(const String& secret, const String& payload) {
  byte hmacResult[32];
  mbedtls_md_context_t ctx;
  mbedtls_md_init(&ctx);
  mbedtls_md_setup(&ctx, mbedtls_md_info_from_type(MBEDTLS_MD_SHA256), 1);
  mbedtls_md_hmac_starts(&ctx, (const unsigned char*)secret.c_str(), secret.length());
  mbedtls_md_hmac_update(&ctx, (const unsigned char*)payload.c_str(), payload.length());
  mbedtls_md_hmac_finish(&ctx, hmacResult);
  mbedtls_md_free(&ctx);

  String hexStr = "sha256=";
  for (int i = 0; i < 32; i++) {
    char buf[3];
    sprintf(buf, "%02x", hmacResult[i]);
    hexStr += buf;
  }
  return hexStr;
}

void pushTelemetry(const char* serverUrl, const char* secret, long unixTs) {
  String body = "{\"stationId\":\"iot-mission-01\",\"metrics\":{\"pm25\":16.8,\"pm10\":27.4,\"co2\":442}}";
  String canonical = String(unixTs) + "." + body;
  String sig = computeHmacSha256(secret, canonical);

  HTTPClient http;
  http.begin(serverUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("X-AirAware-Timestamp", String(unixTs));
  http.addHeader("X-AirAware-Signature", sig);
  int code = http.POST(body);
  http.end();
}
```

## 5. Watchdog Heartbeat Requirement

The AirAware Watchdog service evaluates `stations.last_seen_at` every 30 seconds.
- If a registered sensor fails to push telemetry for **15 minutes**, its status automatically transitions to `offline` and `maintenance_needed = 1` is raised in the Admin Console.
- Sending a valid signed `POST /api/iot/ingest` frame automatically restores the sensor to `online`.

## 6. Live WebSocket Stream (`ws://<host>/ws`)

Dashboard clients connect via WebSocket and receive real-time events:
- `init`: Full snapshot of stations, recent alerts, and watchdog status.
- `sensor:tick`: Sub-second telemetry updates when an ESP32 pushes data or simulation mode is enabled.
- `sensor:status`: Emitted whenever the Watchdog transitions a sensor to `offline` or `online`.
- `report:created`: Broadcast when a citizen files a new pollution report.
- `eco:verified`: Broadcast when an admin approves a Green Activity submission.
