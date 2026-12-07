# ALL Blue

> 연안 어장의 해적생물(성게·불가사리)을 **찾고, 줍고, 기록하는** 소형 수중 수거 로봇과 모니터링 대시보드

ALL Blue는 해저면을 이동하며 갯녹음의 원인이 되는 **성게(보라성게·말똥성게)** 와 **아무르불가사리**를 AI로 탐지하고, 그리퍼로 수거한 뒤 그 결과를 웹 대시보드에 실시간으로 남기는 프로젝트입니다.
로봇 하드웨어(CAD·3D 출력), 온보드 비전 AI(Jetson Nano), 백엔드 서버, 프론트엔드 대시보드까지 하나의 저장소에서 관리합니다.

프로젝트 코드: `S15P31C102`

---

## 주요 기능

| 영역 | 기능 |
| --- | --- |
| **수중 로봇** | 추진기·꼬리날개 조향, 주사기 부력 모듈로 잠항/부상, 서보 그리퍼(스쿱+갈퀴)로 대상 수거, RC 조종기 수동 조작 |
| **비전 AI** | YOLO11s(TensorRT FP16)로 3종 실시간 탐지, 타깃 잠금 추적, 박스 → 거리(cm)·방위각(°) 추정, 그리퍼 영역(ROI) 진입 시 자동 수거 |
| **영상** | 정면(카메라모듈3)·하단(USB, 탐지 박스 오버레이) 2채널을 RTSP → MediaMTX → WebRTC(WHEP)로 대시보드에 송출 |
| **서버** | MQTT로 heartbeat·로봇 상태·수거 이벤트 수신, 연결 상태 판정, 수거 사진 S3 저장, SSE로 대시보드에 실시간 전달 |
| **대시보드** | 실시간 영상·로봇 자세(3D)·수거 요약, 수거 추이·히트맵·기록 조회/내보내기, 연결 이력 타임라인, 로봇 상태 리플레이 |

## 시스템 구성

```
                       UDP (H.264)                     RTSP push                 WebRTC (WHEP)
[카메라 Pi 4] ─────────────────────▶ [Jetson Nano] ───────────────▶ [EC2 MediaMTX] ─────────────────▶ ┐
  ├ 정면 카메라모듈3                     │  YOLO11s 탐지·추적                                              │
  └ 하단 USB 카메라                      │  거리/각도 추정·그리퍼 판정                                      ▼
                                        │                                                       [웹 대시보드]
[로봇 Pi 4] ◀── TCP 9000 (grip) ────────┤  MQTT over TLS (heartbeat/state/collection)              React SPA
  ├ SG90 그리퍼                          └──────────────────────────────▶ [Spring Boot 서버] ──SSE──▶  ▲
  └ RC 수신기 (수동 조작)                     HTTPS 이미지 업로드              ├ PostgreSQL (RDS)        │
                                                                             └ S3 (수거 사진) ──REST───┘
```

### MQTT 토픽

| 토픽 | 주기 | QoS | 내용 |
| --- | --- | --- | --- |
| `robot/heartbeat` | 1초 | 0 | 연결 상태(NORMAL / DELAYED / DISCONNECTED) 판정용 |
| `robot/state` | 0.5초 | 0 | 수심, 자세(roll·pitch·yaw), RC 입력 |
| `robot/collection` | 수거 시 | 1 | 이벤트 ID, 종(`starfish` / `sea_urchin`), 수심 |

수거 사진(정면·하단 2장)은 `POST /api/robots/images`로 별도 업로드되어 S3에 저장되고, 대시보드에는 Presigned URL로 제공됩니다.

## 기술 스택

| 파트 | 스택 |
| --- | --- |
| **Backend** | Java 25, Spring Boot 4.1, Gradle, Spring Data JPA, PostgreSQL 18 + Flyway, Eclipse Paho MQTT v5, Spring Cloud AWS(S3), springdoc-openapi, Actuator + Prometheus, SpotBugs, k6 |
| **Frontend** | React 19, TypeScript 6, Vite 8, TanStack Query 5, zustand 5, React Router 8, Tailwind CSS 4, Radix UI, Recharts, three.js, nuqs, Vitest + Testing Library + MSW, pnpm |
| **AI / Vision** | Ultralytics YOLO11s, TensorRT 8.2 (FP16), OpenCV, GStreamer(HW 인코더), paho-mqtt, Docker (JetPack 4.6) |
| **Embedded** | Jetson Nano B01 4GB, Raspberry Pi 4 ×2, Raspberry Pi Camera Module 3, USB 카메라, SG90/MG996R 서보, RC 송수신기 |
| **Hardware** | Fusion 360, FreeCAD 1.1, Bambu Studio, Bambu Lab H2S (3D 프린팅) |
| **Infra** | AWS (EC2, RDS, S3, IAM), MediaMTX, Mosquitto, Docker Compose, Jenkins, GitLab, Mattermost 알림 |

## 디렉터리 구조

```
All-Blue/
├── backend/allblue/     # Spring Boot 서버 (MQTT 수신, REST API, SSE, S3 업로드)
├── frontend/allblue/    # React 모니터링 대시보드
├── jetson/              # Jetson 런타임 (탐지·추적·그리퍼·MQTT·영상 송출) + 카메라/로봇 Pi 스크립트
│   ├── app/             #   메인 루프와 모듈 (detector, tracker, geometry, grip, publisher, uploader ...)
│   ├── pi/              #   로봇 Pi 서보 서버, 카메라 Pi 송출 설치 스크립트
│   ├── tools/           #   그리퍼 ROI 설정, 연결 점검 도구
│   └── docker/          #   JetPack 4.6용 Dockerfile
├── ml/                  # 모델 학습 파이프라인
│   ├── dataset/         #   EDA, 3종 필터링·YOLO 데이터셋 구축, 카메라 도메인 증강
│   ├── train/           #   학습 파이프라인 (YOLO11s, 640)
│   └── distance/        #   카메라 캘리브레이션·거리 추정 실험
├── cad/components/      # 로봇 기구 설계 (선체, 부표, 모터 케이스, 그리퍼, 3관절 암, 주사기 부력 모듈)
├── docs/                # 기획서, 목업, Git 컨벤션, 데이터셋 분석, 거리·각도 추정 원리
├── exec/                # 빌드·배포 문서, 외부 서비스 정보, 포팅 매뉴얼, 시연 시나리오, DB 덤프
└── Jenkinsfile          # 변경 감지 기반 백엔드/프론트엔드 CI·CD
```

## 빠른 시작 (로컬)

### 1. 백엔드

사전 준비: JDK 25, Docker / Docker Compose

```bash
cd backend/allblue
cp .env.example .env          # 최초 1회
docker compose up -d          # PostgreSQL, Mosquitto, MediaMTX
./gradlew bootRun             # local 프로필
```

- API: http://localhost:8080
- Swagger UI: http://localhost:8080/swagger-ui.html
- Health: http://localhost:8080/actuator/health

로봇 없이 테스트하려면 `scripts/` 아래의 heartbeat·state·collection 발행 스크립트나 로봇 시뮬레이터를 사용합니다. 자세한 내용은 [백엔드 README](backend/allblue/README.md)를 참고하세요.

### 2. 프론트엔드

사전 준비: Node.js 24, pnpm

```bash
cd frontend/allblue
pnpm install
cp .env.example .env.local    # 최초 1회
pnpm dev                      # http://localhost:5173
```

자세한 내용은 [프론트엔드 README](frontend/allblue/README.md)를 참고하세요.

### 3. Jetson (온보드 AI)

```bash
cd jetson && cp .env.example .env     # 파이 IP, MCU 포트, MQTT 계정 등 수정
mkdir -p weights calib                # best.engine, 캘리브레이션 npz, grip_roi.json 배치
sudo docker compose up -d && sudo docker compose logs -f
```

노트북에서 하드웨어 없이 돌려볼 때는 가짜 MCU와 MQTT 드라이런을 사용합니다.

```bash
SOURCE=ml/dataset/yolo_output/images/test \
WEIGHTS=runs/detect/yolo11s_640/weights/best.pt \
MCU_PORT=fake MQTT_DRY_RUN=1 CALIB_DIR=jetson/calib \
python jetson/app/main.py
```

모델 배포(TensorRT 엔진 빌드), 시리얼 프로토콜, 그리퍼·영상 송출 설정은 [Jetson README](jetson/README.md)와 [AI·Vision 포팅 매뉴얼](exec/porting-manual-ai-vision.md)을 참고하세요.

## AI 모델

- **데이터**: AI Hub「연안어장 생태환경 피해 유발 해양생물 데이터」에서 타깃 3종만 필터링
  - 아무르불가사리(`Asterias_amurensis`), 보라성게(`Heliocidaris_crassispina`), 말똥성게(`Hemicentrotus`)
- **분할**: 같은 영상의 프레임이 train/val에 섞이지 않도록 영상 단위로 분할
- **증강**: 4K GoPro 원본과 로봇 카메라 간 도메인 차이를 줄이기 위한 카메라 특성 모사 증강
- **모델**: YOLO11s, 입력 640 → Jetson Nano에서 TensorRT FP16 엔진으로 변환해 추론
- **서버 전송 시 종 매핑**: 불가사리 → `starfish`, 성게 2종 → `sea_urchin`

데이터 분석과 전처리 과정은 [데이터셋 EDA·전처리 가이드](docs/dataset-eda-and-preprocessing.md)에 정리되어 있습니다.

## CI / CD

`Jenkinsfile`이 변경된 파트만 감지해 빌드합니다.

- **Backend**: `./gradlew check` (테스트, 정적 분석) → Docker 이미지 배포
- **Frontend**: `pnpm lint` → `pnpm format:check` → `pnpm test:coverage` → `pnpm build` → 배포
- 빌드 결과는 Mattermost로 알림

배포 환경 구성은 [빌드·배포 문서](exec/1.%20빌드·배포%20문서.md)와 [외부 서비스 정보](exec/2.%20외부%20서비스%20정보.md)를 참고하세요.

## 문서

| 문서 | 내용 |
| --- | --- |
| [프로젝트 기획서](docs/프로젝트%20기획서.pdf) | 문제 정의, 목표, 기능 기획 |
| [프로젝트 목업](docs/프로젝트%20목업.pdf) | 대시보드 화면 설계 |
| [거리·각도 추정 원리](docs/거리%20각도%20추정%20원리.html) | 탐지 박스로 거리와 방위각을 구하는 방법 |
| [Git 컨벤션](docs/git-convention.md) | 브랜치·커밋·MR 규칙 |
| [빌드·배포 문서](exec/1.%20빌드·배포%20문서.md) | 파트별 빌드·배포 절차 (로봇암, 서버, 프론트엔드 등) |
| [포팅 매뉴얼 (AI·Vision)](exec/porting-manual-ai-vision.md) | Jetson·카메라 Pi·로봇 Pi 설치와 점검 |
| [시연 시나리오](exec/4.%20시연%20시나리오.md) | 수조 시연 순서와 문제 발생 시 대응 |

## 협업 규칙

- 브랜치: `<type>/<issue-key>/<name>` (예: `feature/S15P31C102-10/motor-control`)
- `main`(배포) ← `develop`(통합) ← 작업 브랜치, MR로 병합
- 자세한 규칙은 [Git 컨벤션](docs/git-convention.md)을 따릅니다.
