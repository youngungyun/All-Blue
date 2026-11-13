"""
로봇 → 서버 MQTT 발행 (명세: MQTT 5.0, mqtts, client_id 고정, clean_start=false, session expiry 3600s, keepalive 10s).

토픽                주기      QoS  Retain
robot/heartbeat     1초       0    false   {"ts"}
robot/state         0.5초     0    false   {"ts","depth_m","q":{w,x,y,z},"rc"}
robot/collection    수거 시   1    false   {"event_id","ts","species","depth_m"}

로봇은 발행만 한다 (구독 없음). 재접속은 paho 의 loop_start 가 처리한다.
MQTT_DRY_RUN=1 이면 브로커에 붙지 않고 발행 내용을 로그로만 남긴다.
"""
import json
import logging
import ssl
import threading
import time
import uuid
from typing import Optional

log = logging.getLogger("mqtt")

TOPIC_HEARTBEAT = "robot/heartbeat"
TOPIC_STATE = "robot/state"
TOPIC_COLLECTION = "robot/collection"


def now_ms() -> int:
    return int(time.time() * 1000)


class RobotPublisher:
    def __init__(self, cfg):
        self.cfg = cfg
        self.connected = threading.Event()
        self._client = None
        if cfg.mqtt_dry_run:
            log.warning("MQTT DRY RUN: 브로커에 접속하지 않고 로그만 남깁니다")
            return

        import paho.mqtt.client as mqtt
        from paho.mqtt.packettypes import PacketTypes
        from paho.mqtt.properties import Properties

        self._mqtt = mqtt
        c = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id=cfg.mqtt_client_id,
                        protocol=mqtt.MQTTv5)
        c.username_pw_set(cfg.mqtt_user, cfg.mqtt_password)
        if cfg.mqtt_tls:
            # ca_certs=None → 시스템 CA 번들 사용 (Let's Encrypt 등 공인 인증서)
            c.tls_set(ca_certs=cfg.mqtt_ca_cert or None, cert_reqs=ssl.CERT_REQUIRED, tls_version=ssl.PROTOCOL_TLS_CLIENT)
        c.reconnect_delay_set(min_delay=1, max_delay=10)
        c.on_connect = self._on_connect
        c.on_disconnect = self._on_disconnect
        self._conn_props = Properties(PacketTypes.CONNECT)
        self._conn_props.SessionExpiryInterval = cfg.mqtt_session_expiry
        self._client = c

    # ---------- 연결 ----------
    def start(self):
        if self._client is None:
            return
        c = self._client
        try:
            c.connect(self.cfg.mqtt_host, self.cfg.mqtt_port, keepalive=self.cfg.mqtt_keepalive,
                      clean_start=False, properties=self._conn_props)
        except Exception as e:
            # 첫 접속 실패해도 loop_start 의 자동 재접속에 맡긴다
            log.warning("MQTT 첫 접속 실패 (%s) → 백그라운드 재시도", e)
            c.connect_async(self.cfg.mqtt_host, self.cfg.mqtt_port, keepalive=self.cfg.mqtt_keepalive,
                            clean_start=False, properties=self._conn_props)
        c.loop_start()

    def stop(self):
        if self._client is None:
            return
        self._client.loop_stop()
        try:
            self._client.disconnect()
        except Exception:
            pass

    def _on_connect(self, client, userdata, flags, rc, props):
        if rc.is_failure:
            log.error("MQTT 접속 거부: %s", rc)
            return
        self.connected.set()
        log.info("MQTT 접속: %s:%d client_id=%s session_present=%s",
                 self.cfg.mqtt_host, self.cfg.mqtt_port, self.cfg.mqtt_client_id, flags.session_present)

    def _on_disconnect(self, client, userdata, flags, rc, props):
        self.connected.clear()
        log.warning("MQTT 연결 끊김: %s (자동 재접속)", rc)

    # ---------- 발행 ----------
    def _publish(self, topic: str, payload: dict, qos: int):
        data = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if self._client is None:
            log.info("[dry-run] %s qos=%d %s", topic, qos, data.decode())
            return True
        info = self._client.publish(topic, data, qos=qos, retain=False)
        if info.rc != self._mqtt.MQTT_ERR_SUCCESS:
            log.debug("publish 보류 %s rc=%s (연결 복구 시 QoS1 은 재전송)", topic, info.rc)
        return info.rc == self._mqtt.MQTT_ERR_SUCCESS

    def heartbeat(self):
        self._publish(TOPIC_HEARTBEAT, {"ts": now_ms()}, qos=0)

    def state(self, depth_m: Optional[float], q: dict, rc: str):
        self._publish(TOPIC_STATE, {"ts": now_ms(), "depth_m": depth_m, "q": q, "rc": rc}, qos=0)

    def collection(self, species: str, depth_m: Optional[float], event_id: Optional[str] = None) -> str:
        event_id = event_id or str(uuid.uuid4())
        self._publish(TOPIC_COLLECTION,
                      {"event_id": event_id, "ts": now_ms(), "species": species, "depth_m": depth_m}, qos=1)
        log.info("수거 발행 event_id=%s species=%s depth=%s", event_id, species, depth_m)
        return event_id
