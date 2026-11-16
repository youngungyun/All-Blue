# Jetson 런타임

대상 보드: **Jetson Nano B01 (4GB)**, JetPack 4.6.x (Ubuntu 18.04, CUDA 10.2, TensorRT 8.2).
호스트 Python 이 3.6 이라 ultralytics / paho-mqtt 2.x 는 `ultralytics/ultralytics:latest-jetson-jetpack4` 컨테이너 안에서 실행한다.

## 구성

| 파일 | 역할 |
|---|---|
| `app/main.py` | 메인 루프: 카메라 → detector → geometry → MCU(target) / MQTT / 이미지 업로드 |
| `app/config.py` | 환경변수(.env) → 설정. 주소·계정 하드코딩 없음 |
| `app/detector.py` | 모델 로딩 1회 + 프레임별 탐지. `.engine` / `.onnx` / `.pt` 자동 판별 |
| `app/tracker.py` | 타깃 잠금 추적. 수거 완료 전까지 한 개체를 IoU/중심거리로 계속 따라감 |
| `app/geometry.py` | 박스 → 거리(cm)·좌우각(도). 캘리브레이션 npz 우선, 없으면 HFOV 근사 |
| `app/mcu_link.py` | MCU 시리얼(JSON lines) 송수신. target 송신, state/collection 수신. `MCU_PORT=fake` 로 가짜 MCU |
| `app/publisher.py` | MQTT 5.0 발행 (heartbeat 1s, state 0.5s, collection QoS1). `MQTT_DRY_RUN=1` 로 로그만 |
| `app/grip.py` | 그리퍼 영역(ROI) 판정. N프레임 연속이면 그 프레임을 보관하고 Pi 로 grip close |
| `app/overlay.py` | 탐지 박스를 그린 영상을 gst-launch(HW 인코더)로 UDP 5003 송출 (`OVERLAY_ENABLE=1`) |
| `app/uploader.py` | 수거 이미지 HTTPS 업로드 (정면 + 하단 두 장, 비동기) |
| `app/test_detector.py` | Detector 단독 테스트 (test 이미지 또는 카메라) |
| `tools/check_ec2_connection.py` | 브로커 / RTSP 연결 점검 (현장용) |
| `tools/set_grip_roi.py` | 프레임에서 그리퍼 영역을 드래그해 `calib/grip_roi.json` 생성 |
| `pi/robot_server.py` | 로봇 Pi TCP 9000 서버 + SG90 그리퍼 구동 (자동 grip + RC 수동). `pi/install_robot_server.sh` 로 서비스 설치 |
| `pi/servo_test.py` | 서보 단독 왕복/단계/직접입력 테스트 |
| `docker/`, `docker-compose.yml`, `.env.example` | 패키징과 실행 설정 |

## 실행

```bash
cd jetson && cp .env.example .env   # 값 수정 (파이 IP, MCU 포트, MQTT 비밀번호 등)
mkdir -p weights calib              # best.pt/best.engine, usb.npz/usb_pose.npz, grip_roi.json 을 넣는다
sudo docker compose up -d && sudo docker compose logs -f
```

로컬(노트북) 테스트: 가짜 MCU + MQTT 드라이런 + 이미지 폴더 소스
```
SOURCE=ml/dataset/yolo_output/images/test WEIGHTS=runs/detect/yolo11s_640/weights/best.pt MCU_PORT=fake MQTT_DRY_RUN=1 CALIB_DIR=jetson/calib python jetson/app/main.py
```

## MCU 시리얼 프로토콜 (JSON 한 줄 + `
`, UTF-8, 115200 8N1)

Jetson → MCU (기본 10Hz)
```json
{"type":"target","found":true,"track_id":3,"species":"sea_urchin","dist_cm":42.1,"yaw_deg":-5.3,"conf":0.91,"lost_ms":0,"ts":1760834100000}
{"type":"target","found":false,"ts":1760834100000}
```
- `dist_cm`: 카메라에서 바닥을 따라 잰 전방 거리. `yaw_deg`: 좌우 방위각, 오른쪽 +.
- 탐지는 모든 클래스(불가사리, 성게 2종)를 하지만 보내는 건 **잠긴 개체 하나**뿐이다.
  - 잠금이 없으면 거리 계산 가능한 개체 중 가장 가까운 것을 잠근다. 이후 더 가까운 개체가 나와도 바꾸지 않는다.
  - MCU 가 `collection` 을 보내면 잠금 해제 → 다음 프레임에 가장 가까운 개체를 새로 잠근다 (`track_id` 증가).
  - 놓치면 `TRACK_HOLD_SEC`(1초)까지는 마지막 값을 `lost_ms > 0` 으로 계속 보내고, 그 뒤는 `found:false`.
    `TRACK_RELEASE_SEC`(3초) 안에 다시 보이면 같은 `track_id` 로 이어가고, 넘기면 잠금 해제.

Jetson → MCU (그리퍼 영역 판정 시 1회)
```json
{"type":"grip","action":"close","species":"sea_urchin","ts":1760834100000}
```

MCU → Jetson
```json
{"type":"state","depth_m":2.35,"q":{"w":0.99,"x":0.01,"y":-0.02,"z":0.04},"rc":"forward"}
{"type":"collection","species":"starfish"}
{"type":"collection","manual":true}
{"type":"manual","action":"up"}
{"type":"grip_abort","reason":"manual"}
{"type":"log","msg":"..."}
```
- `manual` / `grip_abort` / `collection(manual)` 은 RC 수동 조작용 (아래 그리퍼 절 참고).
- `state` 는 2Hz 이상 권장. 2초 넘게 안 오면 `robot/state` 의 depth_m / q 는 null 로 나간다. (`robot_server.py` 는 센서가 없어 보내지 않음)
- `collection` 은 수거 완료 시 1회. `species` 생략 시 마지막 grip/target 의 종을 쓴다. 수신 즉시 `robot/collection`(QoS1) 발행 + 이미지 업로드.
  사진은 grip 을 보낸 순간(그리퍼가 가리기 전) 보관해 둔 프레임, grip 없이 온 collection 이면 최신 프레임.

## 그리퍼 (카메라 Pi 4 에 SG90 직결)

```
Jetson grip.py: 대상(성게·불가사리) 박스의 90% 이상이 ROI 안 → 10 추론 프레임 연속 → 프레임 보관 + grip close
  → Pi robot_server.py: 0°→135° 3초 연속 회전(담기) → 1초 정지 → 135°→0° 3초 복귀 → collection
  → Jetson: MQTT robot/collection + 보관 사진 업로드 → 1초 쉬고 다시 판정
```
- 판정 상태는 박스 영상에 표시: 회색(대기) / 노랑 `grip n/10`(들어오는 중) / 빨강(수거 중).
- close 후 `GRIP_TIMEOUT_SEC`(12초) 안에 collection 이 없으면 사진을 버리고 다시 탐색. Pi 가 grip 을 거절하면 `grip_abort` 로 바로 해제.

### 수동 조작 (RC 조종기)

수신기 그리퍼 채널 → Pi GPIO23(물리 16번 핀), GND 공통 (5V 신호 수신기는 분압해서 3.3V 로). 스틱을 위로 한 번 밀면 135°, 아래로 한 번 밀면 0°.
스틱이 중립(1500±100us)으로 돌아와야 다음 조작을 받는다. 수동이 항상 자동보다 우선한다.

| 상황 | 동작 | 기록 |
|---|---|---|
| 대기 중 위 → 아래 | 135° 로 올렸다가 0° 복귀 | 0° 도착 시 `collection(manual)` → MQTT + 올리기 시작한 순간 사진 |
| 자동 중 위 | 자동 중단, 수동으로 인계 (135° 로) | 이후 수동 내림으로 복귀하면 수거 1회 (자동 판정 때 사진) |
| 자동 중 아래 | 자동 취소, 0° 복귀 | 기록 없음 (`grip_abort`) |
| 수동으로 올려 둔 상태 / 수동 조작 후 3초(`AUTO_PAUSE_SEC`) 이내 | 자동 grip 거절 | `grip_abort` → Jetson 은 1초 쉬고 다시 판정 |

- RC 펄스 확인: `sudo systemctl stop robot-server && sudo python3 /opt/allblue/robot_server.py --rc-test` 로 위/중립/아래 값을 보고
  필요하면 `sudo RC_UP_US=1700 RC_DOWN_US=1300 RC_INVERT=1 sh pi/install_robot_server.sh` 로 맞춘다. `RC_GPIO=-1` 이면 수동 끔.
- 수신기 failsafe 는 이 채널을 **중립 또는 무신호**로 설정. 신호가 0.5초 끊기면 수동이 잠기고, 복구 후 중립을 확인해야 다시 풀린다.
- lgpio(`python3-lgpio`)가 없거나 핀을 못 잡으면 수동만 꺼지고 자동은 그대로 동작한다.
- ROI 설정: `python jetson/tools/set_grip_roi.py --image frame.jpg` → `jetson/calib/grip_roi.json` (또는 `.env` 에 `GRIP_ROI=x0,y0,x1,y1`).
  ROI 파일이 없으면 판정이 꺼진 채로 나머지는 그대로 동작한다.
- 배선: SG90 주황(신호) → GPIO18(물리 12번 핀), 빨강 → **외부 5V**(1A 이상, Pi 5V 핀 사용 금지: 서보 기동 전류로 Pi 리셋/영상 끊김),
  갈색 → 외부 전원 GND **+ Pi GND 공통**. 전원 단자에 470µF 콘덴서 권장.
- PWM: 하드웨어 PWM(`dtoverlay=pwm,pin=18,func=2`, sysfs). 소프트웨어 PWM 은 지터로 서보가 떨린다. 이 오버레이를 켜면 3.5mm 아날로그 오디오는 못 쓴다.
- 설치(Pi): `sudo sh pi/install_robot_server.sh` (처음엔 재부팅 필요). 각도/시간 변경: `sudo GRIP_SCOOP_DEG=120 GRIP_MOVE_SEC=2 sh pi/install_robot_server.sh`
- 서보 단독 확인: `sudo systemctl stop robot-server && sudo python3 /opt/allblue/robot_server.py --test` (또는 `--angle 90`)

## 영상 송출 (카메라 Pi → Jetson → EC2 미디어 서버)

| 카메라 | Pi 서비스 | Jetson UDP | 중계 | 미디어 서버 경로 |
|---|---|---|---|---|
| 하단 (USB, 탐지용) | `camstream-usb` | 5000 (robot) → 박스 그려 5003 | `relay-bottom` | `robot-bottom` |
| 정면 (카메라모듈3, 시청용, 상하 반전) | `camstream` | 5002 (relay) + 5004 (robot, 수거 사진용) | `relay-front` | `robot-front` |

- USB 영상은 화각을 카메라모듈3 에 맞추려고 가로 가운데 `USB_KEEP_W`(기본 0.75)만 잘라, 카메라모듈3 해상도(기본 1280x720)로 늘려 보낸다.
  픽셀이 정사각이 아니므로 캘리브레이션 파일이 없을 때는 `.env` 의 `CAM_HFOV_DEG`(자른 뒤 화각) / `CAM_VFOV_DEG` 를 넣는다.
  자르는 비율을 바꾸면 캘리브레이션 파일과 그리퍼 ROI 도 Pi 가 보낸 영상으로 다시 잡는다 (`tools/set_grip_roi.py`).
- 박스 영상: `robot` 컨테이너의 `overlay.py` 가 하단 영상(USB 15fps)에 최신 탐지 박스를 그려 `nvv4l2h264enc` 2.5Mbps 로 인코딩한다.
  EC2 로 올라가는 양은 정면 2Mbps + 하단 2.5Mbps. relay 로그에 `Circular buffer overrun` 이 계속 찍히면 업로드 대역이 모자란 것이므로 비트레이트를 더 낮춘다.
  UDP 수신 FIFO 는 2~4초 분량만 잡는다. 디코딩이 밀리면 쌓지 않고 버려서 지연이 늘어나지 않게 한다 (대신 잠깐 화면이 깨질 수 있음).
  컨테이너 OpenCV 는 GStreamer 미지원이라 `gst-launch-1.0` 하위 프로세스 stdin 으로 I420 프레임을 넘긴다.
  박스는 추론 주기(수 fps)로 갱신되고, 1초 넘게 새 탐지가 없으면 그리지 않는다.
  `robot` 컨테이너가 죽으면 하단 영상도 끊긴다. 원본으로 되돌리려면 `.env` 에 `RELAY_BOTTOM_PORT=5001`, `OVERLAY_ENABLE=0` 후 `up -d --force-recreate robot relay-bottom`.
  - 색: 불가사리 빨강, 성게 초록, 잠긴 타깃 주황(굵게, 거리/각도 표시)
  - 인코더 단독 점검: `sudo docker exec allblue-robot gst-launch-1.0 videotestsrc num-buffers=90 ! 'video/x-raw,width=1280,height=720,framerate=30/1,format=I420' ! nvvidconv ! 'video/x-raw(memory:NVMM),format=I420' ! nvv4l2h264enc ! h264parse ! mpegtsmux ! fakesink`

- Pi: `sudo sh pi/install_camstream.sh <JETSON_IP> [사용자]`. USB 카메라는 MJPEG 만 나와서 Pi 4 HW 인코더(`h264_v4l2m2m`)로 재인코딩한다.
  예전 `camstream-front` 서비스는 설치 스크립트가 지운다.
  해상도/fps 변경: `sudo CM3_SIZE=1280x720 USB_SIZE=640x480 USB_FPS=25 USB_KEEP_W=0.75 sh pi/install_camstream.sh ...` (USB 출력은 항상 `CM3_SIZE`)
- Jetson: `.env` 의 `MEDIA_RTSP_URL_BOTTOM` / `MEDIA_RTSP_URL_FRONT` 설정 후 `sudo docker compose up -d --remove-orphans`

## 수거 이미지 업로드 (`POST /api/robots/images`)

서버(`RobotImageController`)는 multipart `event_id`, `front_image`, `bottom_image` 세 파트를 받고, 이미지 두 장이 모두 JPEG 여야 한다 (아니면 400).

- `bottom_image`: 그리퍼 영역 판정(또는 수동 올림) 순간의 하단 USB 프레임. 그리퍼가 화면을 가리기 전 사진.
- `front_image`: 같은 순간의 정면 카메라모듈3 프레임. Pi `camstream` 이 relay 용 5002 와 별도로 5004 로 한 번 더 보내고,
  `robot` 컨테이너가 `FRONT_SOURCE=udp://0.0.0.0:5004` 로 받아 추론 없이 최신 프레임만 들고 있는다 (디코더 하나가 더 돌아 CPU 를 조금 더 쓴다).
  `FRONT_SOURCE` 를 비우거나 정면 프레임이 아직 없으면 하단 사진을 `front_image` 에도 넣어 보낸다 (업로드 거부를 막기 위함, 로그에 경고).
- 업로드는 MQTT `robot/collection` 과 별개로 비동기. 성공하면 로그에 `이미지 업로드 완료 event_id=...`, 400/401 이면 재시도 없이 `이미지 업로드 거부`.

## 서버 MQTT 매핑 (명세서 기준)

| 토픽 | 주기 | QoS | 값 출처 |
|---|---|---|---|
| `robot/heartbeat` | 1s | 0 | Jetson 시각 |
| `robot/state` | 0.5s | 0 | MCU `state` 캐시 |
| `robot/collection` | 수거 시 | 1 | MCU `collection` + 당시 depth_m, event_id 는 Jetson 이 UUID 생성 |

species 값: 모델 `Asterias_amurensis` → `starfish`, 성게 2종 → `sea_urchin`. (명세서의 "startfish" 는 오타로 보고 `starfish` 사용, 서버 측 확인 필요)

## 모델 배포 순서

1. PC에서 학습 → `runs/detect/yolo11s_640/weights/best.pt` 생성 (`ml/train/run_pipeline.py`)
2. `best.pt` 를 Jetson 으로 복사
3. **Jetson 위에서** TensorRT FP16 엔진 빌드 (엔진은 빌드한 GPU 에서만 동작하므로 PC 에서 만든 것은 못 씀)
   ```bash
   yolo export model=best.pt format=engine half=True imgsz=640 device=0
   # → best.engine  (Jetson Nano 기준 10~20분 소요, 빌드 전 스왑 4GB 이상 확보)
   ```
4. 동작 확인
   ```bash
   python3 jetson/app/test_detector.py --weights best.engine --source /dev/video0
   ```

## 정밀도 선택

| 포맷 | 속도 | 정확도 | 비고 |
|---|---|---|---|
| FP32 (PyTorch .pt) | 1x | 기준 | 개발/디버그용 |
| **FP16 TensorRT** | 약 2x | 거의 동일 | **기본 선택** |
| INT8 TensorRT | - | - | **Jetson Nano(Maxwell GPU)는 INT8 미지원.** 속도가 부족하면 yolo11n 또는 imgsz 축소 |

## Docker

- 베이스: `ultralytics/ultralytics:latest-jetson-jetpack4` (JetPack 4.6 / L4T r32.7 전용)
- 빌드(x86 에서 arm64 크로스): `docker buildx build --platform linux/arm64 -f jetson/docker/Dockerfile -t starfish-jetson:jp46 --load .`
- 옮기기: `docker save starfish-jetson:jp46 -o starfish-jetson.tar` → Nano 에서 `sudo docker load -i starfish-jetson.tar`
- 실행 옵션과 환경변수는 `docker-compose.yml` / `.env` 참고
