# Jetson 런타임

대상 보드: **Jetson Nano B01 (4GB)**, JetPack 4.6.x (Ubuntu 18.04, CUDA 10.2, TensorRT 8.2).
호스트 Python 이 3.6 이라 ultralytics / paho-mqtt 2.x 는 `ultralytics/ultralytics:latest-jetson-jetpack4` 컨테이너 안에서 실행한다.

## 구성

| 파일 | 역할 |
|---|---|
| `app/detector.py` | 모델 로딩 1회 + 프레임별 탐지. `.engine` / `.onnx` / `.pt` 자동 판별 |
| `app/test_detector.py` | Detector 단독 테스트 (test 이미지 또는 카메라) |
| `tools/check_ec2_connection.py` | EC2 MQTT / RTSP 연결 점검 (현장용) |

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

## Docker (예정)

- 베이스: `ultralytics/ultralytics:latest-jetson-jetpack4` (JetPack 4.6 / L4T r32.7 전용)
- 런타임 옵션: `--runtime nvidia --device /dev/video0`
- 환경변수로 주입: `MQTT_HOST`, `MQTT_PORT`, `MQTT_USER`, `MQTT_PASSWORD`, `MQTT_TOPIC`, `WEIGHTS`
