# Jetson Nano B01 (JetPack 4.6 / L4T r32.7, CUDA 10.2, TensorRT 8.2) 용 런타임 이미지
# 베이스 이미지에 Python 3.8 + Jetson 용 PyTorch / OpenCV / TensorRT 바인딩이 들어 있으므로 torch 는 다시 설치하지 않는다.
#
# 빌드 (x86 PC 에서 arm64 크로스 빌드, 프로젝트 루트에서):
#   docker buildx build --platform linux/arm64 -f jetson/docker/Dockerfile -t starfish-jetson:jp46 --load .
FROM ultralytics/ultralytics:latest-jetson-jetpack4

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DEVICE=0 \
    YOLO_AUTOINSTALL=false

WORKDIR /app

# 박스 영상 송출(app/overlay.py)용 GStreamer. nvv4l2h264enc / nvvidconv 는 nvidia 런타임이 호스트에서 넘겨주고,
# rawvideoparse / h264parse / mpegtsmux(plugins-bad), udpsink(plugins-good) 는 여기서 설치한다
RUN apt-get update && apt-get install -y --no-install-recommends       gstreamer1.0-tools gstreamer1.0-plugins-base gstreamer1.0-plugins-good gstreamer1.0-plugins-bad  && rm -rf /var/lib/apt/lists/*

# 학습에 쓴 ultralytics 와 버전을 맞춘다. --no-deps: 베이스의 Jetson 전용 torch 를 덮어쓰지 않게
COPY jetson/docker/requirements.txt /tmp/requirements.txt
RUN pip3 install --no-deps "ultralytics==8.4.189" \
 && pip3 install -r /tmp/requirements.txt

COPY jetson/app ./app
COPY jetson/tools ./tools

# 가중치는 이미지에 굽지 않고 실행 시 /app/weights 로 마운트한다 (.engine 은 Jetson 에서 빌드해야 하므로)
VOLUME ["/app/weights"]

# 버전 확인:  docker run --rm starfish-jetson:jp46 python3 -c "import torch, ultralytics, paho.mqtt, serial; print(torch.__version__, ultralytics.__version__)"
CMD ["python3", "app/main.py"]
