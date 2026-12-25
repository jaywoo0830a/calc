# Calc — High-Precision Calculator

32-digit decimal precision calculator. Truncates beyond 32 digits (PHP BCMATH style).

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | React 19.2.7 |
| **Build** | Vite 8.1.5 |
| **Math** | decimal.js 10.4.3 |
| **Server** | Nginx (Alpine) |
| **HTTPS** | Caddy (auto Let's Encrypt) |
| **Container** | Docker multi-stage (node:24.18.0 → nginx:alpine) |

## Quick Start

### Docker Compose (recommended)

```bash
# 개발 (localhost 전용, Vite HMR)
bash run/up.sh dev
# 원격 서버에서 개발할 경우 SSH 터널 사용
# ssh -L 3000:localhost:3000 user@server
# http://localhost:3000

# dev 종료 후 운영 모드 시작
bash run/down.sh dev
bash run/up.sh prod       # https://calc.rlawjddn00.online
bash run/down.sh prod     # 공유 Caddy도 종료되므로 다른 사이트에 영향
```

- Docker Compose의 `up --wait --wait-timeout` 지원이 필요합니다. 기동 시 기본적으로 이미지를 빌드한 뒤 최대 120초 동안 프런트엔드와 API 응답을 확인합니다. 외부 DNS와 TLS는 별도 확인이 필요합니다.
- 두 모드는 API와 데이터 볼륨을 공유합니다. 모드를 바꿀 때는 기존 모드를 먼저 종료하세요. 종료 시 데이터와 인증서 볼륨은 유지합니다.
- 같은 모드를 재빌드하려면 `FORCE=1 bash run/up.sh dev`를 사용합니다. 다른 모드에 대한 보호는 유지됩니다.
- 현재 설정으로 한 번 빌드한 뒤에는 `BUILD=0 bash run/up.sh dev`로 기존 이미지를 재사용할 수 있습니다. 의존성, API 또는 운영 프런트엔드가 변경된 경우 다시 빌드하세요.
- `bash run/test.sh`로 실행 중인 서비스를 변경하지 않고 스크립트와 Compose 구성을 검사합니다.

### Factory reset

**복구할 수 없습니다.** 필요한 데이터는 먼저 별도로 백업하세요. 같은 Compose 프로젝트에서 dev와 prod가 공유하는 DB, ZIP 원본, 학습 기록, 모델 볼륨이 함께 삭제됩니다. 모든 Calc 탭과 설치 앱을 닫고 다른 사용자의 접속도 중지하세요.

```bash
# 현재 실행 중인 모드로 지정. 운영 환경에서는 dev 대신 prod 사용
bash run/factory-reset.sh dev             # 미리보기만 실행
bash run/factory-reset.sh dev --apply     # 표시된 문구를 정확히 입력해야 삭제
FORCE=1 bash run/up.sh dev                # 빈 저장소로 다시 시작
```

- Docker 컨텍스트, 프로젝트 이름, 볼륨 소유권을 확인하세요. 삭제 대상은 해당 프로젝트의 `api_data`와 `api_models`입니다. Calc와 API 컨테이너만 중지·제거하며 공유 Caddy, 인증서, 다른 사이트, 이미지, 소스 파일은 유지합니다. 볼륨 제거 도중 실패하면 일부 데이터만 삭제될 수 있습니다.
- Docker 없이 실행한 API는 프로세스를 먼저 종료하세요. `bash run/factory-reset.sh local`로 경로를 확인한 다음 `bash run/factory-reset.sh local --apply`로 이 저장소의 `server/data` 내용만 비울 수 있습니다. 별도로 지정한 외부 `DATA_DIR`은 처리하지 않습니다.
- 브라우저 저장소는 기기별로 분리됩니다. 서버를 다시 시작한 뒤 각 브라우저에서 Calc 주소의 `/factory-reset.html`을 열고 `RESET CALC`를 입력한 후 삭제하세요. 개발 주소는 <http://localhost:3000/factory-reset.html>입니다. 이 화면은 해당 사이트의 localStorage, 현재 탭의 sessionStorage, `calc-viewer` DB, Calc의 서비스 워커와 오프라인 캐시를 지웁니다. 서버 데이터에는 접근하지 않습니다. 저장소가 분리된 설치 앱에서는 앱의 사이트 데이터도 별도로 지워주세요.

### 1Gbps 전송 속도 최적화

이 저장소는 `calc`(정적 프론트 + API)와 `freedf`/`cloud`(별도 repo)가 **공유 Caddy(80/443 TLS)** 를 통해 배포되는 구조입니다. 1Gbps 라인을 최대한 활용하기 위한 설정이 아래에 이미 반영돼 있습니다.

| 레이어 | 적용 내용 | 파일 |
|--------|-----------|------|
| **HTTP/3 (QUIC)** | 최신 브라우저가 UDP 443 기반 H3로 낮은 지연·높은 처리량 | `Caddyfile`, `docker-compose.prod.yml` (443/udp) |
| **HTTP/2 + keepalive** | 연결 재사용으로 TLS/3-way 핸드셰이크 부하 감소 | `Caddyfile` |
| **전이중(full-duplex)** | 업로드·다운로드 동시 양방향 대역폭 처리 | `Caddyfile` (`enable_full_duplex`) |
| **스트리밍 프록시** | 대용량 미디어 다운/업로드 버퍼링 지연 제거 (`flush_interval`, 긴 `stream_timeout`) | `Caddyfile` |
| **정적 파일 전송** | `sendfile`, `tcp_nopush/nodelay`, keepalive | `nginx.conf` |
| **인코딩** | gzip 확대(텍스트·JS·JSON·wasm·ort 모델) + `gzip_static` | `nginx.conf` |
| **브라우저 캐시** | 불변(assets/) 1년, 모델/scanic-ml 7일 → 재다운로드 방지 | `nginx.conf` |

### Linux 호스트 네트워크 설정 (선택)

기본 기동은 호스트 설정을 변경하지 않습니다. 측정 결과 버퍼 상한이 병목일 때만 Linux 호스트에서 아래 명령을 선택해 사용하세요. Docker Desktop에서는 실행할 필요가 없습니다.

```bash
bash run/sysctl-net.sh --dry-run       # 쓰기 없이 변경 예정 값 확인
sudo bash run/sysctl-net.sh            # 현재 부팅에만 적용
sudo bash run/sysctl-net.sh --persist  # 즉시 적용 후 /etc/sysctl.d/99-calc-network.conf에 저장
```

`NET_TUNE=1 bash run/up.sh prod`는 기동 전 일시 적용하며 실패하면 중단합니다. 호스트 전역에서 송수신 버퍼 상한만 최대 32 MiB까지 올리고 더 큰 상한과 TCP 기본값은 유지합니다. 영구 설정을 해제하려면 생성된 파일을 검토해 제거하고 재부팅하세요. 이전 버전의 `/etc/sysctl.d/99-net-tuning.conf`는 자동으로 변경하지 않으므로 별도로 확인하세요.

**재배포/재적용 방법:**
```bash
# 1) nginx(calc) 재빌드 → 새 nginx.conf 반영
FORCE=1 bash run/up.sh prod

# 2) Caddy 설정 리로드 (Caddyfile은 read-only 마운트)
docker exec calc-caddy caddy reload

# 3) HTTP/3 UDP 포트 확인 후 방화벽에서 443/udp 개방 필요
sudo ufw allow 443/udp 2>/dev/null || true
curl -sI https://calc.rlawjddn00.online -H 'Alt-Used: :443'   # H3 응답 확인
```

> ⚠️ 계측상 "업로드/다운로드 속도"가 느리다면 일반적으로 **ISP 회선(비대칭 상·하한), 방화벽/MTU, 그리고 freedf·cloud 자체의 nginx 제한**이 원인인 경우가 많습니다. 위 커널·프록시 튜닝은 이를 최대한 끌어올리는 보완 수단입니다.

## Domains (Caddy가 관리하는 서브도메인 구성)

`Caddyfile`이 이 서버의 80/443(공인 포트)을 점유하며, 도메인명 기반 가상 호스팅으로 각 프로젝트에 배분합니다.

| 도메인 | 담당 프로젝트 | 대상 | TLS/라우팅 |
|--------|--------------|------|-----------|
| `calc.rlawjddn00.online` | calc (이 저장소) | `api:3001`, `calc:80` | Caddy(this) |
| `freedf.rlawjddn00.online` | freedf (별도 저장소) | 호스트 `127.0.0.1:8081` → nginx | Caddy(this), TLS만 |
| `cloud.rlawjddn00.online` | cloud (별도 저장소) | 호스트 `127.0.0.1:8082` → nginx | Caddy(this), TLS만 |

> freedf / cloud는 **별도 compose(호스트 네트워크)**로 독립 실행되고, 자체 nginx를 호스트의
> **로컬 포트(`127.0.0.1`)에만** 바인딩합니다. 외부 진입점(80/443)은 Caddy가 유일하며
> `host.docker.internal:host-gateway` 매핑으로 호스트의 해당 포트를 프록시합니다.
> 세부 경로(미디어/API/Sync) 분기는 각 프로젝트의 nginx가 처리합니다.

### Local Dev (without Docker)

```bash
npm install
npm run dev              # http://localhost:3000
```

## Project Structure

```
calc/
├── index.html           # Vite entry
├── vite.config.js
├── package.json
├── Dockerfile           # Multi-stage: node build → nginx serve
├── Caddyfile            # Reverse proxy + auto TLS
├── nginx.conf
├── docker-compose.yml
├── docker-compose.prod.yml  # + Caddy HTTPS
├── docker-compose.dev.yml   # + HMR port
├── public/              # Static assets (favicon, manifest, sw)
│   ├── favicon.ico
│   ├── manifest.json
│   └── sw.js
└── src/
    ├── main.jsx         # React entry
    ├── App.jsx
    ├── index.css        # @layer-based design tokens
    ├── components/
    │   ├── Display.jsx
    │   └── Keypad.jsx
    └── hooks/
        ├── useCalculator.js
        └── useSound.js
```

## How It Works

1. `decimal.js` precision set to 32, rounding mode `ROUND_DOWN`
2. Arithmetic: `+` `−` `×` `÷`
3. Results trimmed: trailing zeros removed, clean display
4. PWA: Add to iOS Home Screen for standalone mode (no browser zoom)
4. 결과에서 불필요한 후행 0은 제거하여 표시
