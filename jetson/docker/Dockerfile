# Jetson Nano B01 (JetPack 4.6 / L4T r32.7, CUDA 10.2, TensorRT 8.2) 용 런타임 이미지
# 베이스 이미지에 Python 3.8 + Jetson 용 PyTorch / OpenCV / TensorRT 바인딩이 들어 있으므로 torch 는 다시 설치하지 않는다.
#
# 빌드 (x86 PC 에서 arm64 크로스 빌드, 프로젝트 루트에서):
#   docker buildx build --platform linux/arm64 -f jetson/docker/Dockerfile -t starfish-jetson:jp46 --load .
FROM ultralytics/ultralytics:latest-jetson-jetpack4

ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    DEVICE=0

WORKDIR /app

# 학습에 쓴 ultralytics 와 버전을 맞춘다. --no-deps: 베이스의 Jetson 전용 torch 를 덮어쓰지 않게
COPY jetson/docker/requirements.txt /tmp/requirements.txt
RUN pip3 install --no-deps "ultralytics==8.4.189" \
 && pip3 install -r /tmp/requirements.txt

COPY jetson/app ./app
COPY jetson/tools ./tools

# 가중치는 이미지에 굽지 않고 실행 시 /app/weights 로 마운트한다 (.engine 은 Jetson 에서 빌드해야 하므로)
VOLUME ["/app/weights"]

CMD ["python3", "-c", "import sys, torch, cv2, ultralytics, paho.mqtt; print('python', sys.version.split()[0]); print('torch', torch.__version__, 'cuda', torch.cuda.is_available()); print('opencv', cv2.__version__); print('ultralytics', ultralytics.__version__); import importlib.metadata as m; print('paho-mqtt', m.version('paho-mqtt'))"]
