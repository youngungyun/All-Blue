"""EC2 서버 MQTT / RTSP 통신 점검 스크립트.

사용 예:
    python check_ec2_connection.py --host <EC2 IP>
    python check_ec2_connection.py --host <EC2 IP> --mqtt-port 8883 --ca ca.crt --user u --password p
    python check_ec2_connection.py --host <EC2 IP> --rtsp-path live/jetson01 --rtsp-frame

필요 패키지: paho-mqtt>=2.0 (MQTT 점검), opencv-python (--rtsp-frame 사용 시)
"""

import argparse
import socket
import ssl
import sys
import threading
import time
import uuid

OK = "\033[92m[OK]\033[0m"
FAIL = "\033[91m[FAIL]\033[0m"
INFO = "[..]"


def check_tcp(host, port, timeout):
    """TCP 포트 도달 여부 확인 (보안그룹/방화벽 점검)."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            print(f"{OK} TCP {host}:{port} 연결 성공")
            return True
    except OSError as e:
        print(f"{FAIL} TCP {host}:{port} 연결 실패: {e}")
        return False


def check_mqtt(args):
    """브로커 접속 → 테스트 토픽 subscribe → publish → 루프백 수신 확인."""
    print(f"\n=== MQTT ({args.host}:{args.mqtt_port}) ===")
    if not check_tcp(args.host, args.mqtt_port, args.timeout):
        return False

    try:
        import paho.mqtt.client as mqtt
    except ImportError:
        print(f"{FAIL} paho-mqtt 미설치: pip install \"paho-mqtt>=2.0\"")
        return False

    topic = f"healthcheck/{uuid.uuid4().hex[:8]}"
    token = uuid.uuid4().hex
    connected = threading.Event()
    received = threading.Event()
    state = {"rc": None}

    def on_connect(client, userdata, flags, rc, props):
        state["rc"] = rc
        if not rc.is_failure:
            client.subscribe(topic, qos=1)
        connected.set()

    def on_subscribe(client, userdata, mid, rc_list, props):
        client.publish(topic, token, qos=1)

    def on_message(client, userdata, msg):
        if msg.payload.decode(errors="ignore") == token:
            received.set()

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2,
                         client_id=f"healthcheck-{uuid.uuid4().hex[:6]}")
    client.on_connect = on_connect
    client.on_subscribe = on_subscribe
    client.on_message = on_message
    if args.user:
        client.username_pw_set(args.user, args.password)
    if args.ca or args.tls:
        client.tls_set(ca_certs=args.ca)  # ca=None 이면 시스템 CA 사용
        if args.insecure:
            client.tls_insecure_set(True)

    try:
        client.connect(args.host, args.mqtt_port, keepalive=30)
    except ssl.SSLError as e:
        print(f"{FAIL} TLS 핸드셰이크 실패: {e} (CA 인증서 / CN·SAN 확인)")
        return False
    except OSError as e:
        print(f"{FAIL} 브로커 접속 실패: {e}")
        return False

    client.loop_start()
    try:
        if not connected.wait(args.timeout):
            print(f"{FAIL} CONNACK 응답 없음 (포트는 열렸지만 MQTT 브로커가 아닐 수 있음)")
            return False
        if state["rc"].is_failure:
            print(f"{FAIL} 브로커 접속 거부: {state['rc']} (계정/비밀번호 확인)")
            return False
        print(f"{OK} 브로커 접속 성공")

        start = time.time()
        if received.wait(args.timeout):
            print(f"{OK} publish/subscribe 루프백 성공 ({(time.time() - start) * 1000:.0f} ms, topic={topic})")
            return True
        print(f"{FAIL} 루프백 메시지 미수신 (ACL로 healthcheck/# 권한이 막혔는지 확인)")
        return False
    finally:
        client.loop_stop()
        client.disconnect()


def rtsp_request(host, port, method, url, timeout):
    """RTSP 요청을 보내고 상태줄을 반환."""
    req = f"{method} {url} RTSP/1.0\r\nCSeq: 1\r\nUser-Agent: healthcheck\r\n"
    if method == "DESCRIBE":
        req += "Accept: application/sdp\r\n"
    req += "\r\n"
    with socket.create_connection((host, port), timeout=timeout) as s:
        s.settimeout(timeout)
        s.sendall(req.encode())
        return s.recv(4096).decode(errors="ignore").split("\r\n", 1)[0]


def check_rtsp(args):
    """RTSP 서버 응답(OPTIONS) → 스트림 경로 존재(DESCRIBE) → (옵션) 프레임 수신."""
    print(f"\n=== RTSP ({args.host}:{args.rtsp_port}) ===")
    if not check_tcp(args.host, args.rtsp_port, args.timeout):
        return False

    base = f"rtsp://{args.host}:{args.rtsp_port}"
    try:
        status = rtsp_request(args.host, args.rtsp_port, "OPTIONS", f"{base}/", args.timeout)
    except OSError as e:
        print(f"{FAIL} OPTIONS 요청 실패: {e}")
        return False
    if not status.startswith("RTSP/1.0"):
        print(f"{FAIL} RTSP 응답이 아님: {status!r}")
        return False
    print(f"{OK} RTSP 서버 응답: {status}")

    if not args.rtsp_path:
        print(f"{INFO} --rtsp-path 미지정 → 스트림 경로 점검 생략")
        return True

    url = f"{base}/{args.rtsp_path.lstrip('/')}"
    status = rtsp_request(args.host, args.rtsp_port, "DESCRIBE", url, args.timeout)
    if " 200" in status:
        print(f"{OK} 스트림 존재: {url}")
    elif " 401" in status:
        print(f"{INFO} 인증 필요(401): {url} → 프레임 점검 시 URL에 계정 포함 필요")
    else:
        print(f"{FAIL} 스트림 없음/오류: {status} ({url}) — 송출 중인지 확인")
        return False

    if args.rtsp_frame:
        try:
            import cv2
        except ImportError:
            print(f"{FAIL} opencv 미설치: pip install opencv-python")
            return False
        frame_url = args.rtsp_url or url
        cap = cv2.VideoCapture(frame_url, cv2.CAP_FFMPEG)
        ok, frame = cap.read()
        cap.release()
        if not ok:
            print(f"{FAIL} 프레임 수신 실패: {frame_url}")
            return False
        print(f"{OK} 프레임 수신 성공: {frame.shape[1]}x{frame.shape[0]}")
    return True


def main():
    p = argparse.ArgumentParser(description="EC2 MQTT/RTSP 통신 점검")
    p.add_argument("--host", required=True, help="EC2 퍼블릭 IP 또는 도메인")
    p.add_argument("--timeout", type=float, default=5.0)
    p.add_argument("--skip-mqtt", action="store_true")
    p.add_argument("--skip-rtsp", action="store_true")

    m = p.add_argument_group("MQTT")
    m.add_argument("--mqtt-port", type=int, default=1883)
    m.add_argument("--user")
    m.add_argument("--password")
    m.add_argument("--tls", action="store_true", help="시스템 CA로 TLS 접속")
    m.add_argument("--ca", help="자체 서명 CA 인증서 경로 (지정 시 TLS 사용)")
    m.add_argument("--insecure", action="store_true", help="인증서 호스트명 검증 생략 (테스트용)")

    r = p.add_argument_group("RTSP")
    r.add_argument("--rtsp-port", type=int, default=8554)
    r.add_argument("--rtsp-path", help="스트림 경로 (예: live/jetson01)")
    r.add_argument("--rtsp-frame", action="store_true", help="OpenCV로 실제 프레임 1장 수신")
    r.add_argument("--rtsp-url", help="프레임 점검용 전체 URL (계정 포함 시, 예: rtsp://u:p@host:8554/live)")
    args = p.parse_args()

    results = {}
    if not args.skip_mqtt:
        results["MQTT"] = check_mqtt(args)
    if not args.skip_rtsp:
        results["RTSP"] = check_rtsp(args)

    print("\n=== 결과 ===")
    for name, ok in results.items():
        print(f"{OK if ok else FAIL} {name}")
    sys.exit(0 if all(results.values()) else 1)


if __name__ == "__main__":
    main()
