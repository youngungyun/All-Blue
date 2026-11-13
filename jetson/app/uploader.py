"""
수거 이미지 HTTPS 업로드 (명세: POST /api/robots/images, multipart: event_id, image=JPEG).
MQTT 발행과 순서 무관하게 비동기로 보낸다. 서버는 event_id 로 메타데이터와 짝을 맞춘다.
ROBOT_API_KEY 가 있으면 Authorization: Bearer 로 붙이고, 없으면 헤더 없이 보낸다.
"""
import logging
import queue
import threading
import time

import cv2

log = logging.getLogger("upload")


class ImageUploader:
    def __init__(self, url: str, api_key: str, retries: int = 3, jpeg_quality: int = 85):
        self.url, self.api_key, self.retries, self.q = url, api_key, retries, jpeg_quality
        self._jobs: "queue.Queue[tuple]" = queue.Queue(maxsize=50)
        self.enabled = bool(url)
        if not self.enabled:
            log.warning("IMAGE_API_URL 없음 → 수거 이미지 업로드 비활성화")
            return
        threading.Thread(target=self._worker, daemon=True, name="uploader").start()

    def submit(self, event_id: str, frame_bgr):
        if not self.enabled:
            return
        ok, buf = cv2.imencode(".jpg", frame_bgr, [cv2.IMWRITE_JPEG_QUALITY, self.q])
        if not ok:
            log.warning("JPEG 인코딩 실패 event_id=%s", event_id)
            return
        try:
            self._jobs.put_nowait((event_id, buf.tobytes()))
        except queue.Full:
            log.warning("업로드 큐 가득 참, 이미지 버림 event_id=%s", event_id)

    def _worker(self):
        import requests
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        while True:
            event_id, jpeg = self._jobs.get()
            for attempt in range(1, self.retries + 1):
                try:
                    r = requests.post(self.url, headers=headers,
                                      data={"event_id": event_id},
                                      files={"image": (f"{event_id}.jpg", jpeg, "image/jpeg")}, timeout=15)
                    if r.ok:
                        log.info("이미지 업로드 완료 event_id=%s (%d bytes)", event_id, len(jpeg))
                        break
                    if r.status_code in (400, 401):
                        log.error("이미지 업로드 거부 %d event_id=%s: %s", r.status_code, event_id, r.text[:200])
                        break   # 재시도해도 같음
                    log.warning("이미지 업로드 실패 %d (시도 %d/%d)", r.status_code, attempt, self.retries)
                except Exception as e:
                    log.warning("이미지 업로드 오류 %s (시도 %d/%d)", e, attempt, self.retries)
                time.sleep(2 * attempt)
