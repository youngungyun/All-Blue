# 포팅 매뉴얼 — AI & Vision 파트 (Jetson · 카메라 Pi · 그리퍼 Pi · 모델 학습 PC)

담당 박소영 · 기준 커밋 `0d808f1` (feature/S15P31C102-203)


---

## 0. 전체 구성

```
[카메라 Pi 4] ──UDP 5000/5001 (하단 USB)──▶ [Jetson Nano] ──RTSP push──▶ [EC2 MediaMTX] ──WebRTC──▶ 대시보드
             ──UDP 5002/5004 (정면 CM3)──▶     │   └─ MQTT(TLS 21883) / HTTPS 이미지 업로드 ──▶ [EC2 서버]
[로봇 Pi 4 / robot_server.py] ◀──TCP 9000 (grip·collection JSON)──┘
   └─ SG90 그리퍼 (GPIO18 HW PWM), RC 수신기 (GPIO23)
```

| 장비 | 역할 | OS / 런타임 |
|---|---|---|
| 개발 PC (RTX 4070 Laptop) | 데이터셋 구축, YOLO11s 학습, Docker 이미지 크로스 빌드 | Windows 11, Python 3.11.16, CUDA 12.8 |
| Jetson Nano B01 4GB | 탐지 추론, 그리퍼 판정, 박스 영상 송출, MQTT/업로드, 미디어서버 중계 | JetPack 4.6.x (Ubuntu 18.04, CUDA 10.2, TensorRT 8.2), 호스트 Python 3.6 → **앱은 전부 Docker 컨테이너에서 실행** |
| 카메라 Pi 4 | 카메라 2대 → H.264 UDP 송출 | Raspberry Pi OS (Bookworm, rpicam-apps) |
| 로봇 Pi 4 | TCP 9000 서버, 서보 그리퍼, RC 수동 조작 | Raspberry Pi OS (카메라 Pi 와 같은 보드여도 됨) |

### 포트 요약

| 포트 | 방향 | 내용 |
|---|---|---|
| UDP 5000 | Pi → Jetson | 하단 USB 카메라 (탐지용, robot 컨테이너 `SOURCE`) |
| UDP 5001 | Pi → Jetson | 하단 USB 원본 (오버레이 끌 때 relay-bottom 입력) |
| UDP 5002 | Pi → Jetson | 정면 카메라모듈3 (relay-front 입력) |
| UDP 5004 | Pi → Jetson | 정면 복사본 (robot 컨테이너 `FRONT_SOURCE`, 수거 사진용) |
| UDP 5003 | Jetson 내부 | overlay.py → relay-bottom (박스 그린 하단 영상) |
| TCP 9000 | Jetson → 로봇 Pi | grip / collection JSON lines |
| TCP 21883 | Jetson → EC2 | MQTT over TLS |
| TCP 18554 | Jetson → EC2 | RTSP push (로봇 IP 만 허용, PC 에서 시청 불가 → WebRTC 로 확인) |
| TCP 443 | Jetson → EC2 | 수거 이미지 업로드 `POST /api/robots/images` |

### 네트워크 (TBD — 현장 값 기입)

| 항목 | 값 |
|---|---|
| Jetson ↔ Pi 유선 대역 | 192.168.10.0/24 (예시, `.env` 의 `MCU_PORT=tcp://192.168.10.2:9000` 기준) |
| Pi 유선 IP | 192.168.10.2 |
| Jetson 유선 IP | 192.168.10.1 (Pi 의 `install_camstream.sh <JETSON_IP>` 인자로 들어감) |
| Jetson → EC2 경로 | 무선랜 (듀얼 랜카드 추가 장착) |

> Jetson 은 유선(Pi 쪽)과 무선(인터넷) 두 인터페이스를 동시에 쓴다. 기본 게이트웨이가 유선으로 잡히면 EC2 접속이 안 되므로
> `ip route` 로 default 가 무선 인터페이스인지 확인한다.

---

## 1. 개발 PC — 모델 학습 환경

> `ml/`, `runs/`, `weights/` 는 **Git 에 올라가지 않는다** (`.gitignore`). 스크립트와 데이터는 담당자에게 직접 받는다.

### 1-1. 설치

```powershell
# 프로젝트 루트에서
python -m venv ml\.venv
ml\.venv\Scripts\python.exe -m pip install --upgrade pip
ml\.venv\Scripts\python.exe -m pip install torch==2.11.0 torchvision==0.26.0 --index-url https://download.pytorch.org/whl/cu128
ml\.venv\Scripts\python.exe -m pip install ultralytics==8.4.189 albumentations==2.0.8 onnx==1.23.2 opencv-python PyYAML scipy
ml\.venv\Scripts\python.exe -c "import torch;print(torch.__version__, torch.cuda.is_available())"   # True 여야 함
```

| 패키지 | 버전 | 비고 |
|---|---|---|
| Python | 3.11.16 | |
| torch / torchvision | 2.11.0+cu128 / 0.26.0+cu128 | NVIDIA 드라이버 610.91 |
| ultralytics | **8.4.189** | Jetson 컨테이너와 반드시 같은 버전 |
| albumentations | 2.0.8 | 오프라인 증강 |
| onnx | 1.23.2 | ONNX 내보내기 |

### 1-2. 데이터셋 구조

```
ml/dataset/yolo_output/              AI Hub → YOLO 변환 (train 60,266 / val 7,746 / test 6,692)
  data.yaml                          nc: 3, names: [Asterias_amurensis, Heliocidaris_crassispina, Hemicentrotus]
ml/dataset/realworld/
  frames/<영상>/                     실환경 영상에서 뽑은 프레임 (extract_frames.py)
  labels_auto/<영상>/                가라벨 (pseudo_label.py)
  review/<영상>/                     가라벨 검수용 그림
  labels/<영상>/                     사람이 검수한 라벨 (label_boxes.py)
  aug/images, aug/labels             오프라인 증강 결과 (augment_realworld.py)
  finetune/{train,val,test}.txt, data.yaml   파인튜닝 목록 (build_finetune_dataset.py)
```

### 1-3. 실행 순서 (실환경 파인튜닝 한 바퀴)

```powershell
$py = "ml\.venv\Scripts\python.exe"
# 1) 영상 → 프레임
& $py ml\dataset\extract_frames.py --src "jetson/*.mp4" --out ml/dataset/realworld/frames
# 2) 가라벨 + 검수 그림
& $py ml\dataset\pseudo_label.py --weights runs/detect/yolo11s_640/weights/best.pt --conf 0.25
# 3) 라벨 검수 (OpenCV 창. 0/1/2 클래스, 드래그 박스, n/p 이동, k 이전 박스 복사, q 저장 종료)
& $py ml\tools\label_boxes.py --frames ml/dataset/realworld/frames/b1 --labels ml/dataset/realworld/labels/b1 --init ml/dataset/realworld/labels_auto/b1
# 4) 증강
& $py ml\dataset\augment_realworld.py --root ml/dataset/realworld --n-aug 3 --n-paste 300
# 5) 데이터셋 조립 (영상 단위 분할)
& $py ml\dataset\build_finetune_dataset.py --train b1,b2,b3,b4,b5,phone_43b7943c --val b6 --test b7,phone_dddeb1f0
# 6) 파인튜닝 (기본 모델에서 이어 학습)
& $py ml\train\finetune_realworld.py --data ml/dataset/realworld/finetune/data.yaml --epochs 25
```

결과: `runs/detect/<name>/weights/best.pt`, `results.csv`, `eval_summary.json`.
기본 모델(`yolo11s_640`)은 YOLO11s · imgsz 640 · 50 epoch · batch 16 으로 학습했다 (test mAP50 0.893).

---

## 2. Jetson Nano

### 2-1. OS · 기본 설정

1. JetPack **4.6.x** 이미지로 SD 카드 플래시 (L4T r32.7). JetPack 5 이상은 Nano B01 에서 지원되지 않는다.
2. 스왑 4GB 이상 확보 (TensorRT 엔진 빌드 시 메모리 부족 방지)
   ```bash
   sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
3. 전원 모드 최대 + 클럭 고정: `sudo nvpmodel -m 0 && sudo jetson_clocks`
4. Docker 는 JetPack 에 포함. nvidia 런타임이 기본인지 확인 (`/etc/docker/daemon.json` 에 `"default-runtime": "nvidia"`, 없으면 compose 의 `runtime: nvidia` 로 충분).
5. `docker compose` (v2 플러그인) 가 없으면 설치:
   ```bash
   sudo mkdir -p /usr/local/lib/docker/cli-plugins
   sudo curl -SL https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-aarch64 -o /usr/local/lib/docker/cli-plugins/docker-compose
   sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose && docker compose version
   ```
6. 네트워크: 유선은 Pi 대역 고정 IP, 무선은 인터넷. `ip route` 에서 default 가 무선이어야 한다. (0 장 TBD 참고)

### 2-2. 런타임 이미지 준비

이미지는 PC 에서 arm64 로 크로스 빌드해 tar 로 옮기거나, Jetson 에서 직접 빌드한다 (Nano 직접 빌드는 느림).

```bash
# PC (프로젝트 루트)
docker buildx build --platform linux/arm64 -f jetson/docker/Dockerfile -t starfish-jetson:jp46 --load .
docker save starfish-jetson:jp46 -o starfish-jetson.tar
scp starfish-jetson.tar <jetson-user>@<JETSON_IP>:~
# Jetson
sudo docker load -i starfish-jetson.tar
sudo docker run --rm --runtime nvidia starfish-jetson:jp46 python3 -c "import torch, ultralytics, paho.mqtt, serial; print(torch.__version__, ultralytics.__version__)"
```

베이스 `ultralytics/ultralytics:latest-jetson-jetpack4` 위에 GStreamer 플러그인, `ultralytics==8.4.189`, `paho-mqtt==2.1.0`, `pyserial==3.5`, `requests==2.32.3`, `numpy==1.23.5` 가 들어간다.
numpy 는 TensorRT 8.2 호환 때문에 **1.23.5 고정**이다 (올리면 첫 추론에서 `np.bool` 오류).

### 2-3. 프로젝트 배치

```bash
git clone <GitLab 주소> && cd S15P31C102/jetson
cp .env.example .env            # 아래 2-4 참고해 값 수정
mkdir -p weights calib
# weights/best.pt  ← PC 에서 복사 (scp)
# calib/grip_roi.json ← 레포에 포함. 카메라 위치가 바뀌면 6 장 절차로 다시 만든다
```

### 2-4. `.env` 필수 수정 항목

| 키 | 값 | 설명 |
|---|---|---|
| `SOURCE` | `udp://0.0.0.0:5000` | 하단 USB 영상 수신 |
| `FRONT_SOURCE` | `udp://0.0.0.0:5004` | 정면 영상 (수거 사진). 비우면 하단 사진 2장 업로드 |
| `MEDIA_RTSP_URL_BOTTOM` / `_FRONT` | `rtsp://robot:<pw>@all-blue.duckdns.org:18554/robot-bottom` / `robot-front` | 미디어서버 push 주소 |
| `RELAY_BOTTOM_PORT` | `5003` (박스 영상) / `5001` (원본) | `OVERLAY_ENABLE` 과 짝 |
| `OVERLAY_ENABLE` | `1` | 박스 영상 송출 |
| `WEIGHTS` | `/app/weights/best.engine` | 2-5 에서 빌드. 테스트는 `best.pt` |
| `CONF` / `CLASS_CONF` | `0.35` / `0:0.6` | 전체 임계값 / 불가사리만 0.6 |
| `MCU_PORT` | `tcp://<로봇 Pi IP>:9000` | USB 시리얼이면 `/dev/ttyUSB0` + compose `devices` 주석 해제 |
| `MQTT_PASSWORD` | **비밀** | 브로커 계정 `robot` 의 비밀번호 (담당자에게 받기) |
| `MQTT_HOST` / `MQTT_PORT` / `MQTT_TLS` | `k15c102.p.ssafy.io` / `21883` / `1` | 명세 고정값 |
| `IMAGE_API_URL` | `https://k15c102.p.ssafy.io/api/robots/images` | 수거 이미지 업로드 |
| `GRIP_ROI` | `/app/calib/grip_roi.json` | 없으면 그리퍼 판정만 꺼짐 |
| `CAM_HFOV_DEG` / `CAM_VFOV_DEG` 등 | `46.8` / `46.8` | 거리 계산용 (캘리브레이션 npz 없을 때). 그리퍼 판정에는 영향 없음 |

주의: `.env` 는 Git 에 올리지 않는다. 값 뒤에 `# 주석` 을 붙이면 주석까지 값으로 읽히므로 주석은 별도 줄에.

### 2-5. TensorRT 엔진 빌드 (Jetson 위에서, 10~20분)

엔진은 빌드한 GPU 에서만 동작하므로 PC 에서 만든 `.engine` 은 쓸 수 없다.

```bash
cd ~/S15P31C102/jetson
sudo docker run --rm --runtime nvidia -v $PWD/weights:/app/weights starfish-jetson:jp46 \
  yolo export model=/app/weights/best.pt format=engine half=True imgsz=640 device=0
ls weights/   # best.engine 생성 확인
```

Nano(Maxwell) 는 INT8 미지원 → FP16 고정. 속도가 모자라면 yolo11n 또는 imgsz 축소.

### 2-6. 실행 · 중지 · 로그

```bash
cd ~/S15P31C102/jetson
sudo docker compose up -d --remove-orphans          # robot, relay-bottom, relay-front 3개 컨테이너
sudo docker compose logs -f robot                   # 탐지/그리퍼/MQTT 로그
sudo docker compose logs -f relay-bottom relay-front
sudo docker compose ps
sudo docker compose down                            # 중지
sudo docker compose up -d --force-recreate robot    # .env 변경 후 재기동
```

정상 기동 로그 예: `내부 파라미터 로드` 또는 `HFOV 근사 사용` → `타깃 #1 잠금` → (ROI 진입) `grip n/10` → `이미지 업로드 완료 event_id=...`.

### 2-7. 점검

```bash
# 영상 수신 (Jetson 호스트, ffmpeg 있으면)
ffprobe -v error udp://@:5000 -show_streams | head        # 하단
ffprobe -v error udp://@:5002 -show_streams | head        # 정면
# 브로커/RTSP 연결 (컨테이너 안에서. 호스트 Python 3.6 은 paho 2.x 불가)
sudo docker exec -it allblue-robot python3 tools/check_ec2_connection.py --host k15c102.p.ssafy.io --mqtt-port 21883 --user robot --password '<pw>'
# 탐지기 단독 + 속도 (ms/frame, FPS)
sudo docker exec -it allblue-robot python3 app/test_detector.py --weights /app/weights/best.engine --source udp://0.0.0.0:5000
# HW 인코더 단독
sudo docker exec allblue-robot gst-launch-1.0 videotestsrc num-buffers=90 ! 'video/x-raw,width=1280,height=720,framerate=30/1,format=I420' ! nvvidconv ! 'video/x-raw(memory:NVMM),format=I420' ! nvv4l2h264enc ! h264parse ! mpegtsmux ! fakesink
```

시청 확인은 브라우저 `https://all-blue.duckdns.org/robot-bottom`, `/robot-front` (WebRTC). RTSP 18554 는 로봇 IP 만 허용된다.

---

## 3. 카메라 Pi 4

### 3-1. 설치

```bash
sudo apt update && sudo apt install -y rpicam-apps ffmpeg git
# 카메라모듈3 인식 확인
rpicam-hello --list-cameras
# USB 카메라 인식 확인 (by-id 경로가 서비스에 들어간다)
ls /dev/v4l/by-id/
git clone <GitLab 주소> && cd S15P31C102/jetson/pi
sudo sh install_camstream.sh <JETSON_IP> [사용자명]
```

설치 스크립트가 하는 일: `/etc/camstream.env` 생성, `camstream`(정면) · `camstream-usb`(하단) systemd 서비스 등록·시작, 예전 `camstream-front` 제거, 사용자를 `video` 그룹에 추가.

### 3-2. 기본 설정값과 변경

| 변수 | 기본 | 의미 |
|---|---|---|
| `CM3_SIZE` | `1280x720` | 정면 해상도. USB 출력도 이 해상도로 늘림 |
| `USB_SIZE` / `USB_FPS` | `1280x720` / `15` | USB 입력 |
| `USB_KEEP_W` | `0.75` | USB 가로 중앙 비율만 사용 (CM3 화각 맞춤). 바꾸면 ROI·캘리브레이션 재설정 |
| `USB_DEV` | by-id 자동 | 수동 지정 가능 |

```bash
sudo CM3_SIZE=1280x720 USB_SIZE=640x480 USB_FPS=25 USB_KEEP_W=0.75 sh install_camstream.sh <JETSON_IP>
```

정면: `rpicam-vid` 720p30 2Mbps Baseline, `--vflip --hflip`(거꾸로 장착), `--inline --intra 15`, 5002/5004 tee.
하단: MJPEG → `h264_v4l2m2m` Baseline 4Mbps, 키프레임 1초, 5000/5001 tee.

### 3-3. 점검

```bash
systemctl status camstream camstream-usb
journalctl -u camstream -f
journalctl -u camstream-usb -f
# Jetson 또는 같은 망 PC 에서
ffplay udp://@:5000      # 하단
ffplay udp://@:5002      # 정면
```

---

## 4. 로봇 Pi 4 (robot_server · 그리퍼)

### 4-1. 배선

| 신호 | Pi 핀 | 비고 |
|---|---|---|
| SG90 주황(PWM) | GPIO18 (물리 12) | 하드웨어 PWM |
| SG90 빨강(5V) | **외부 5V 1A 이상** | Pi 5V 핀 사용 금지 (기동 전류로 Pi 리셋), 470µF 콘덴서 권장 |
| SG90 갈색(GND) | 외부 GND + Pi GND 공통 | |
| RC 수신기 그리퍼 채널 | GPIO23 (물리 16) | 5V 신호면 10k/20k 분압해 3.3V |

### 4-2. 설치

```bash
cd S15P31C102/jetson/pi
sudo sh install_robot_server.sh          # 처음엔 config.txt 에 dtoverlay=pwm,pin=18,func=2 추가 → 재부팅 필요
sudo reboot
systemctl status robot-server
```

스크립트가 하는 일: PWM 오버레이 추가, `python3-lgpio` 설치, `/etc/robot-server.env` 생성, `/opt/allblue/` 에 스크립트 복사, `robot-server` 서비스 등록(TCP 9000, root).
PWM 오버레이를 켜면 3.5mm 아날로그 오디오는 사용 불가.

### 4-3. 조정 값

```bash
sudo GRIP_SCOOP_DEG=120 GRIP_MOVE_SEC=2 sh install_robot_server.sh         # 담기 각도/시간
sudo RC_UP_US=1700 RC_DOWN_US=1300 RC_INVERT=1 sh install_robot_server.sh  # RC 펄스 보정
sudo RC_GPIO=-1 sh install_robot_server.sh                                 # RC 수동 끔
```

기본 시퀀스: 0° → 135° 3초 → 1초 정지 → 0° 3초 → `collection` 송신 (총 7초, Jetson `GRIP_TIMEOUT_SEC=12` 안).

### 4-4. 점검

```bash
sudo systemctl stop robot-server
sudo python3 /opt/allblue/robot_server.py --test        # 서보 시퀀스 1회
sudo python3 /opt/allblue/robot_server.py --angle 90    # 특정 각도
sudo python3 /opt/allblue/robot_server.py --rc-test     # RC 펄스폭 출력 (위/중립/아래 값 확인)
sudo systemctl start robot-server
journalctl -u robot-server -f
```

---

## 5. 그리퍼 영역(ROI) 설정

카메라 위치·`USB_KEEP_W` 가 바뀌면 다시 한다. Pi 가 **늘려서 보낸 영상** 기준으로 잡아야 한다.

```bash
# Jetson 에서 한 장 떠서 PC 로 (robot 컨테이너가 5000 을 쓰는 중이면 5001 사용)
ffmpeg -i "udp://@:5001" -frames:v 1 frame.jpg
# PC (모니터 있는 곳)
python jetson/tools/set_grip_roi.py --image frame.jpg      # 드래그 → Enter → jetson/calib/grip_roi.json
# Jetson 의 jetson/calib/ 에 복사 후
sudo docker compose up -d --force-recreate robot
```

박스 영상에서 ROI 는 회색 사각형(대기) / 노랑 `grip n/10`(진입 중) / 빨강(수거 중) 으로 보인다.

---

## 6. 로컬(노트북) 테스트 — 하드웨어 없이 전체 루프

```powershell
# 프로젝트 루트, ml/.venv 사용. 가짜 MCU + MQTT 드라이런 + 이미지 폴더 소스
$env:SOURCE="ml/dataset/yolo_output/images/test"; $env:WEIGHTS="runs/detect/yolo11s_640/weights/best.pt"
$env:MCU_PORT="fake"; $env:MQTT_DRY_RUN="1"; $env:CALIB_DIR="jetson/calib"; $env:DEVICE="0"; $env:SHOW="1"
ml\.venv\Scripts\python.exe jetson\app\main.py
# 탐지기만
ml\.venv\Scripts\python.exe jetson\app\test_detector.py --weights runs/detect/yolo11s_640/weights/best.pt --n 8
```

로컬에는 `paho-mqtt pyserial requests` 가 추가로 필요하다 (`pip install paho-mqtt==2.1.0 pyserial requests`).
박스 영상 송출을 노트북에서 보려면 `OVERLAY_ENABLE=1 OVERLAY_ENCODER=x264` (gst-launch-1.0 설치 필요).

