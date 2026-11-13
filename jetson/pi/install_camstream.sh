#!/bin/sh
# 카메라 Pi 에서 실행:  sudo sh install_camstream.sh <JETSON_IP> [사용자명]
# 부팅 시 자동으로 영상을 Jetson 으로 보내는 서비스 두 개를 설치한다.
#   camstream       : 하단 카메라(카메라모듈3) → UDP 5000(디텍터) / 5001(relay → robot-bottom)
#   camstream-front : 정면 USB 카메라         → UDP 5002(relay → robot-front)
# 정면 카메라 설정은 환경변수로 바꿀 수 있다:  sudo FRONT_SIZE=640x480 FRONT_FPS=25 sh install_camstream.sh ...
set -e
JETSON_IP="$1"
CAM_USER="${2:-$(logname 2>/dev/null || echo ubuntu)}"
[ -n "$JETSON_IP" ] || { echo "usage: sudo sh $0 <JETSON_IP> [user]"; exit 1; }
DIR="$(dirname "$0")"

command -v rpicam-vid >/dev/null || { echo "rpicam-vid 없음: sudo apt install rpicam-apps"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg 없음: sudo apt install ffmpeg"; exit 1; }

# /dev/videoN 번호는 부팅마다 바뀔 수 있으므로 by-id 경로로 고정한다 (index0 = 영상, index1 = 메타데이터)
FRONT_DEV="${FRONT_DEV:-$(ls /dev/v4l/by-id/usb-*-video-index0 2>/dev/null | head -n 1)}"
FRONT_SIZE="${FRONT_SIZE:-1280x720}"
FRONT_FPS="${FRONT_FPS:-15}"

cat > /etc/camstream.env <<EOF
JETSON_IP=$JETSON_IP
FRONT_DEV=$FRONT_DEV
FRONT_SIZE=$FRONT_SIZE
FRONT_FPS=$FRONT_FPS
EOF
usermod -aG video "$CAM_USER" || true

# User= 는 systemd 가 EnvironmentFile 로 치환하지 않으므로 설치 시점에 박아 넣는다
install_unit() {
  sed "s/\${CAM_USER}/$CAM_USER/" "$DIR/$1.service" > "/etc/systemd/system/$1.service"
}
install_unit camstream
install_unit camstream-front
systemctl daemon-reload

systemctl enable camstream
systemctl restart camstream     # enable --now 는 이미 떠 있는 서비스를 재시작하지 않으므로 명시적으로
systemctl --no-pager status camstream | head -n 5

if [ -n "$FRONT_DEV" ]; then
  systemctl enable camstream-front
  systemctl restart camstream-front
  systemctl --no-pager status camstream-front | head -n 5
else
  echo "USB 카메라(/dev/v4l/by-id/usb-*-video-index0) 없음 → camstream-front 는 설치만 하고 켜지 않음"
fi
echo "로그: journalctl -u camstream -f / journalctl -u camstream-front -f"
echo "Jetson 확인: ffplay udp://@:5000 (하단) / ffplay udp://@:5002 (정면)"
