#!/bin/sh
# 로봇 Pi(Pi 4) 에서 실행:  sudo sh install_robot_server.sh
# Jetson 이 접속하는 TCP 9000 서버 + SG90 그리퍼(GPIO18 하드웨어 PWM) + RC 수동 조작(GPIO23) 을 부팅 시 자동 실행 서비스로 설치한다.
# 서보 설정은 환경변수로 바꿀 수 있다:  sudo GRIP_SCOOP_DEG=120 GRIP_MOVE_SEC=2 sh install_robot_server.sh
set -e
DIR="$(dirname "$0")"

# 하드웨어 PWM 오버레이 (GPIO18 = PWM0). 처음 추가했으면 재부팅해야 /sys/class/pwm/pwmchip0 이 생긴다
CONFIG=/boot/firmware/config.txt
[ -f "$CONFIG" ] || CONFIG=/boot/config.txt
REBOOT=0
if ! grep -q "^dtoverlay=pwm,pin=18,func=2" "$CONFIG"; then
  echo "dtoverlay=pwm,pin=18,func=2" >> "$CONFIG"
  echo "$CONFIG 에 dtoverlay=pwm,pin=18,func=2 추가"
  REBOOT=1
fi

# RC 수동 조작용 펄스폭 측정 (없으면 수동만 꺼지고 자동은 동작)
if ! python3 -c "import lgpio" 2>/dev/null; then
  apt-get install -y python3-lgpio || echo "경고: python3-lgpio 설치 실패 → RC 수동 조작 꺼짐"
fi

cat > /etc/robot-server.env <<EOF
ROBOT_PORT=${ROBOT_PORT:-9000}
SERVO_MIN_US=${SERVO_MIN_US:-544}
SERVO_MAX_US=${SERVO_MAX_US:-2400}
GRIP_HOME_DEG=${GRIP_HOME_DEG:-0}
GRIP_SCOOP_DEG=${GRIP_SCOOP_DEG:-135}
GRIP_MOVE_SEC=${GRIP_MOVE_SEC:-3}
GRIP_HOLD_SEC=${GRIP_HOLD_SEC:-1}
RC_GPIO=${RC_GPIO:-23}
RC_UP_US=${RC_UP_US:-1700}
RC_DOWN_US=${RC_DOWN_US:-1300}
RC_NEUTRAL_US=${RC_NEUTRAL_US:-100}
RC_INVERT=${RC_INVERT:-0}
MANUAL_MOVE_SEC=${MANUAL_MOVE_SEC:-3}
AUTO_PAUSE_SEC=${AUTO_PAUSE_SEC:-3}
EOF

install -d /opt/allblue
install -m 644 "$DIR/robot_server.py" /opt/allblue/robot_server.py
install -m 644 "$DIR/servo_test.py" /opt/allblue/servo_test.py
install -m 644 "$DIR/robot-server.service" /etc/systemd/system/robot-server.service
systemctl daemon-reload
systemctl enable robot-server

if [ "$REBOOT" = 1 ]; then
  echo "재부팅 후 자동 실행됩니다: sudo reboot"
else
  systemctl restart robot-server
  systemctl --no-pager status robot-server | head -n 5
fi
echo "로그: journalctl -u robot-server -f"
echo "서보 단독 확인: sudo systemctl stop robot-server && sudo python3 /opt/allblue/robot_server.py --test"
echo "RC 펄스 확인:   sudo systemctl stop robot-server && sudo python3 /opt/allblue/robot_server.py --rc-test"
