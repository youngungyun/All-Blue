#!/bin/sh
# 카메라 Pi 에서 실행:  sudo sh install_camstream.sh <JETSON_IP> [사용자명]
# 부팅 시 자동으로 영상을 Jetson 으로 보내는 서비스 두 개를 설치한다.
#   camstream     : 정면 카메라(카메라모듈3, 상하 반전) → UDP 5002(relay → robot-front)
#   camstream-usb : 하단 USB 카메라                    → UDP 5000(디텍터) / 5001(relay → robot-bottom)
# USB 영상은 가로 가운데 USB_KEEP_W(기본 0.75)만 잘라 카메라모듈3 해상도(CM3_SIZE)로 늘려서 보낸다.
# 설정은 환경변수로 바꿀 수 있다:  sudo CM3_SIZE=1280x720 USB_SIZE=640x480 USB_FPS=25 USB_KEEP_W=0.75 sh install_camstream.sh ...
set -e
JETSON_IP="$1"
CAM_USER="${2:-$(logname 2>/dev/null || echo ubuntu)}"
[ -n "$JETSON_IP" ] || { echo "usage: sudo sh $0 <JETSON_IP> [user]"; exit 1; }
DIR="$(dirname "$0")"

command -v rpicam-vid >/dev/null || { echo "rpicam-vid 없음: sudo apt install rpicam-apps"; exit 1; }
command -v ffmpeg >/dev/null || { echo "ffmpeg 없음: sudo apt install ffmpeg"; exit 1; }

CM3_SIZE="${CM3_SIZE:-1280x720}"
# /dev/videoN 번호는 부팅마다 바뀔 수 있으므로 by-id 경로로 고정한다 (index0 = 영상, index1 = 메타데이터)
USB_DEV="${USB_DEV:-$(ls /dev/v4l/by-id/usb-*-video-index0 2>/dev/null | head -n 1)}"
USB_SIZE="${USB_SIZE:-1280x720}"
USB_FPS="${USB_FPS:-15}"
# USB 가로 중 가운데 몇 비율만 쓸지 (카메라모듈3 화각에 맞추려고 좌우를 자른다. 1 이면 자르지 않음)
USB_KEEP_W="${USB_KEEP_W:-0.75}"

cat > /etc/camstream.env <<EOF
JETSON_IP=$JETSON_IP
CM3_WIDTH=${CM3_SIZE%x*}
CM3_HEIGHT=${CM3_SIZE#*x}
USB_DEV=$USB_DEV
USB_SIZE=$USB_SIZE
USB_FPS=$USB_FPS
USB_KEEP_W=$USB_KEEP_W
EOF
usermod -aG video "$CAM_USER" || true

# 예전 이름(USB 를 정면으로 쓰던 camstream-front)이 남아 있으면 5002 를 같이 쏘므로 지운다
if [ -f /etc/systemd/system/camstream-front.service ]; then
  systemctl disable --now camstream-front || true
  rm -f /etc/systemd/system/camstream-front.service
fi

# User= 는 systemd 가 EnvironmentFile 로 치환하지 않으므로 설치 시점에 박아 넣는다
install_unit() {
  sed "s/\${CAM_USER}/$CAM_USER/" "$DIR/$1.service" > "/etc/systemd/system/$1.service"
}
install_unit camstream
install_unit camstream-usb
systemctl daemon-reload

systemctl enable camstream
systemctl restart camstream     # enable --now 는 이미 떠 있는 서비스를 재시작하지 않으므로 명시적으로
echo "camstream: $(systemctl is-active camstream)"

if [ -n "$USB_DEV" ]; then
  systemctl enable camstream-usb
  systemctl restart camstream-usb
  echo "camstream-usb: $(systemctl is-active camstream-usb)"
else
  echo "USB 카메라(/dev/v4l/by-id/usb-*-video-index0) 없음 → camstream-usb 는 설치만 하고 켜지 않음 (탐지 영상 없음)"
fi
echo "로그: journalctl -u camstream -f / journalctl -u camstream-usb -f"
echo "Jetson 확인: ffplay udp://@:5000 (하단 USB) / ffplay udp://@:5002 (정면 카메라모듈3, 5004 는 robot 컨테이너용 복사본)"
