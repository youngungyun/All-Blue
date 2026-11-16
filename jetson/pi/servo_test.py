"""
SG90 서보 단독 테스트. robot_server.py 의 Servo(GPIO18 하드웨어 PWM)를 그대로 쓴다.
robot-server 서비스가 PWM 을 잡고 있으면 먼저 멈춘다:  sudo systemctl stop robot-server

    sudo python3 servo_test.py                         # 0° ↔ 180° 왕복 3회 (각 2초)
    sudo python3 servo_test.py --min 0 --max 135 --sec 3 --cycles 5
    sudo python3 servo_test.py --steps                 # 0/45/90/135/180° 순서로 멈춰가며 확인
    sudo python3 servo_test.py -i                      # 각도를 직접 입력 (q 로 종료)

종료(Ctrl+C 포함) 시 GRIP_HOME_DEG(기본 0°)로 복귀한다.
"""
import argparse
import logging
import time

from robot_server import HOME_DEG, Servo

log = logging.getLogger("servo_test")


def sweep_cycles(servo, lo, hi, sec, cycles, hold):
    servo.sweep(lo, 1.0)
    for i in range(1, cycles + 1):
        log.info("[%d/%d] %.0f° → %.0f° (%.1fs)", i, cycles, lo, hi, sec)
        servo.sweep(hi, sec)
        time.sleep(hold)
        log.info("[%d/%d] %.0f° → %.0f° (%.1fs)", i, cycles, hi, lo, sec)
        servo.sweep(lo, sec)
        time.sleep(hold)


def steps(servo, sec, hold):
    for deg in (0, 45, 90, 135, 180):
        log.info("→ %d°", deg)
        servo.sweep(deg, sec)
        time.sleep(hold)


def interactive(servo, sec):
    print("각도(0~180) 입력, q 종료")
    while True:
        s = input(f"[현재 {servo.deg:.0f}°] > ").strip()
        if s.lower() in ("q", "quit", "exit"):
            return
        try:
            deg = float(s)
        except ValueError:
            print("숫자를 입력")
            continue
        servo.sweep(deg, sec)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--min", type=float, default=0, help="왕복 최소 각도")
    ap.add_argument("--max", type=float, default=180, help="왕복 최대 각도")
    ap.add_argument("--sec", type=float, default=2.0, help="한 번 이동에 걸리는 시간")
    ap.add_argument("--hold", type=float, default=0.5, help="끝 각도에서 멈추는 시간")
    ap.add_argument("--cycles", type=int, default=3, help="왕복 횟수")
    ap.add_argument("--steps", action="store_true", help="45° 간격으로 멈춰가며 이동")
    ap.add_argument("-i", "--interactive", action="store_true", help="각도 직접 입력")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s [%(name)s] %(message)s")

    servo = Servo()
    try:
        if a.interactive:
            interactive(servo, a.sec)
        elif a.steps:
            steps(servo, a.sec, a.hold)
        else:
            sweep_cycles(servo, a.min, a.max, a.sec, a.cycles, a.hold)
    except (KeyboardInterrupt, EOFError):
        print()
    finally:
        log.info("복귀 → %.0f°", HOME_DEG)
        servo.sweep(HOME_DEG, 1.0)
        time.sleep(0.3)


if __name__ == "__main__":
    main()
