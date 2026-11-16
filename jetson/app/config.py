"""
런타임 설정. 전부 환경변수(.env)에서 읽는다. 코드에 주소/계정을 하드코딩하지 않는다.
jetson/.env.example 참고.
"""
import os
from dataclasses import dataclass, field


def _env(key, default=None, cast=str):
    v = os.environ.get(key)
    if v is None or v == "":
        return default
    if cast is bool:
        return v.strip().lower() in ("1", "true", "yes", "on")
    return cast(v)


@dataclass
class Config:
    # 카메라 (파이 rpicam-vid --listen 스트림). 테스트용으로 이미지 폴더/파일/웹캠 번호도 허용
    source: str = field(default_factory=lambda: _env("SOURCE", "tcp://192.168.0.10:8554"))
    # 정면 카메라 (Pi camstream 이 5002 와 함께 5004 로도 보낸다). 수거 사진용으로 최신 프레임만 들고 있는다. 비우면 끔
    front_source: str = field(default_factory=lambda: _env("FRONT_SOURCE", ""))

    # 모델
    weights: str = field(default_factory=lambda: _env("WEIGHTS", "/app/weights/best.engine"))
    imgsz: int = field(default_factory=lambda: _env("IMGSZ", 640, int))
    conf: float = field(default_factory=lambda: _env("CONF", 0.35, float))
    # 클래스별 임계값 "클래스번호:conf,..." (0 불가사리 / 1 보라성게 / 2 말똥성게). 여기 없는 클래스는 CONF
    class_conf: str = field(default_factory=lambda: _env("CLASS_CONF", "0:0.6"))
    device: str = field(default_factory=lambda: _env("DEVICE", "0"))

    # 거리/각도 (캘리브레이션 파일이 없으면 HFOV + 높이/각도 기본값으로 근사)
    calib_dir: str = field(default_factory=lambda: _env("CALIB_DIR", "/app/calib"))
    calib_name: str = field(default_factory=lambda: _env("CALIB_NAME", "usb"))
    cam_height_cm: float = field(default_factory=lambda: _env("CAM_HEIGHT_CM", 30.0, float))
    cam_alpha_deg: float = field(default_factory=lambda: _env("CAM_ALPHA_DEG", 20.0, float))
    cam_hfov_deg: float = field(default_factory=lambda: _env("CAM_HFOV_DEG", 66.0, float))
    # 비우면 정사각 픽셀(fy = fx). 가로로 늘린 영상이면 원래 카메라의 수직 화각
    cam_vfov_deg: float = field(default_factory=lambda: _env("CAM_VFOV_DEG", None, float))

    # MCU 시리얼 (JSON lines). "fake" 면 가짜 MCU 로 로컬 테스트
    mcu_port: str = field(default_factory=lambda: _env("MCU_PORT", "/dev/ttyUSB0"))
    mcu_baud: int = field(default_factory=lambda: _env("MCU_BAUD", 115200, int))
    mcu_target_hz: float = field(default_factory=lambda: _env("MCU_TARGET_HZ", 10.0, float))

    # 타깃 잠금 (tracker.py). 놓친 뒤 hold 초까지는 마지막 값 유지, release 초 지나면 잠금 해제 후 새로 고름
    track_hold_sec: float = field(default_factory=lambda: _env("TRACK_HOLD_SEC", 1.0, float))
    track_release_sec: float = field(default_factory=lambda: _env("TRACK_RELEASE_SEC", 3.0, float))

    # 그리퍼 영역 판정 (grip.py). ROI 는 "x0,y0,x1,y1"(0~1 비율) 또는 tools/set_grip_roi.py 가 만든 json. 없으면 판정 끔
    grip_roi: str = field(default_factory=lambda: _env("GRIP_ROI", "/app/calib/grip_roi.json"))
    grip_species: str = field(default_factory=lambda: _env("GRIP_SPECIES", "starfish,sea_urchin"))
    grip_min_overlap: float = field(default_factory=lambda: _env("GRIP_MIN_OVERLAP", 0.9, float))
    grip_confirm_frames: int = field(default_factory=lambda: _env("GRIP_CONFIRM_FRAMES", 10, int))
    grip_timeout_sec: float = field(default_factory=lambda: _env("GRIP_TIMEOUT_SEC", 12.0, float))
    grip_cooldown_sec: float = field(default_factory=lambda: _env("GRIP_COOLDOWN_SEC", 1.0, float))

    # MQTT (명세서: mqtts://k15c102.p.ssafy.io:21883, MQTT 5.0)
    mqtt_host: str = field(default_factory=lambda: _env("MQTT_HOST", "k15c102.p.ssafy.io"))
    mqtt_port: int = field(default_factory=lambda: _env("MQTT_PORT", 21883, int))
    mqtt_tls: bool = field(default_factory=lambda: _env("MQTT_TLS", True, bool))
    mqtt_ca_cert: str = field(default_factory=lambda: _env("MQTT_CA_CERT", ""))  # 비우면 시스템 CA
    mqtt_client_id: str = field(default_factory=lambda: _env("MQTT_CLIENT_ID", "allblue-robot-01"))
    mqtt_user: str = field(default_factory=lambda: _env("MQTT_USER", "robot"))
    mqtt_password: str = field(default_factory=lambda: _env("MQTT_PASSWORD", ""))
    mqtt_keepalive: int = field(default_factory=lambda: _env("MQTT_KEEPALIVE", 10, int))
    mqtt_session_expiry: int = field(default_factory=lambda: _env("MQTT_SESSION_EXPIRY", 3600, int))
    mqtt_dry_run: bool = field(default_factory=lambda: _env("MQTT_DRY_RUN", False, bool))  # 발행 대신 로그만

    heartbeat_period: float = 1.0   # 명세 고정값
    state_period: float = 0.5       # 명세 고정값

    # 수거 이미지 업로드 (HTTPS). API 키가 있으면 Authorization: Bearer 로 붙인다
    image_api_url: str = field(default_factory=lambda: _env("IMAGE_API_URL", "https://k15c102.p.ssafy.io/api/robots/images"))
    robot_api_key: str = field(default_factory=lambda: _env("ROBOT_API_KEY", ""))

    # 박스 영상 송출 (overlay.py). gst-launch → UDP mpegts → relay-bottom → 미디어 서버 robot-bottom
    overlay_enable: bool = field(default_factory=lambda: _env("OVERLAY_ENABLE", False, bool))
    overlay_host: str = field(default_factory=lambda: _env("OVERLAY_HOST", "127.0.0.1"))
    overlay_port: int = field(default_factory=lambda: _env("OVERLAY_PORT", 5003, int))
    overlay_fps: int = field(default_factory=lambda: _env("OVERLAY_FPS", 15, int))
    overlay_bitrate: int = field(default_factory=lambda: _env("OVERLAY_BITRATE", 2_500_000, int))
    overlay_encoder: str = field(default_factory=lambda: _env("OVERLAY_ENCODER", "nv"))  # nv / x264
    overlay_idr_interval: int = field(default_factory=lambda: _env("OVERLAY_IDR_INTERVAL", 15, int))

    show: bool = field(default_factory=lambda: _env("SHOW", False, bool))  # 디버그 창 (모니터 있을 때만)
    log_level: str = field(default_factory=lambda: _env("LOG_LEVEL", "INFO"))
