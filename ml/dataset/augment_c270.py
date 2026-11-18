"""
Logitech C270 + Raspberry Pi 3B+ 환경을 흉내 내는 학습용 증강 파이프라인 (albumentations).

학습 이미지(GoPro 4K, 넓은 화각, 고화질)와 실제 입력(C270 720p MJPEG, 좁은 화각, 노이즈/압축/색 캐스트)의
도메인 차이를 줄이는 것이 목적. Ultralytics YOLO를 쓸 경우 내장 증강(mosaic, hsv, flip, scale)은 그대로 켜두고,
아래 파이프라인을 '추가 화질 열화' 용도로 custom albumentations 훅에 넣거나, 오프라인으로 일부 이미지에 적용한다.

설치: pip install albumentations
"""
import albumentations as A

def c270_degradation(p_total: float = 0.7) -> A.Compose:
    """bbox를 바꾸지 않는 '화질 열화' 증강만 모았다 (기하 변환은 YOLO 내장 증강에 맡김)."""
    return A.Compose(
        [
            # 1) 720p 센서 + 리사이즈 → 해상도 손실. 원본 긴변 1280 기준 0.35~0.7배로 줄였다 다시 키움
            A.Downscale(scale_range=(0.35, 0.7), interpolation_pair={"downscale": 1, "upscale": 1}, p=0.5),
            # 2) MJPEG 압축 아티팩트 (C270은 화질이 낮은 편이라 품질 범위를 넓게)
            A.ImageCompression(quality_range=(35, 80), p=0.6),
            # 3) 저조도/저가 센서 노이즈
            A.OneOf([A.ISONoise(color_shift=(0.01, 0.05), intensity=(0.1, 0.5)),
                     A.GaussNoise(std_range=(0.03, 0.12))], p=0.5),
            # 4) 고정초점 + 로봇 이동 → 흐림
            A.OneOf([A.MotionBlur(blur_limit=(3, 9)), A.GaussianBlur(blur_limit=(3, 7)), A.Defocus(radius=(2, 4))], p=0.4),
            # 5) 웹캠 자동노출/화이트밸런스 흔들림 + 수중 청록 캐스트
            A.RandomBrightnessContrast(brightness_limit=0.3, contrast_limit=0.3, p=0.6),
            A.HueSaturationValue(hue_shift_limit=12, sat_shift_limit=35, val_shift_limit=25, p=0.5),
            A.RandomGamma(gamma_limit=(70, 140), p=0.3),
            A.ColorJitter(brightness=0, contrast=0, saturation=0.3, hue=0.05, p=0.2),
            # 6) 부유물/탁도 (투명도 0.5~2m 데이터가 20% 이상 존재)
            A.RandomFog(fog_coef_range=(0.1, 0.4), alpha_coef=0.1, p=0.2),
            # 7) 비네팅 — C270 렌즈 주변부 어두움
            A.RandomShadow(p=0.1),
        ],
        p=p_total,
        bbox_params=A.BboxParams(format="yolo", label_fields=["class_labels"], min_visibility=0.3),
    )


def geometric_for_narrow_fov() -> A.Compose:
    """YOLO 내장 증강을 안 쓰는 경우(예: 다른 프레임워크)를 위한 기하 증강.
    C270 화각(55°, 수중 하우징 시 ~40°)은 GoPro(약 120°)보다 좁아서 같은 거리의 객체가 2~3배 크게 보인다.
    → 랜덤 크롭(줌인)으로 좁은 화각을 흉내 낸다."""
    return A.Compose(
        [
            A.RandomSizedBBoxSafeCrop(height=720, width=1280, erosion_rate=0.2, p=0.6),  # 좁은 화각 흉내
            A.HorizontalFlip(p=0.5),
            A.VerticalFlip(p=0.3),          # 해저를 내려다보는 장면이라 상하 반전도 유효
            A.RandomRotate90(p=0.3),        # bbox 손실 없는 90° 회전 (불가사리/성게는 방향 불변)
            A.Affine(scale=(0.6, 1.6), translate_percent=0.1, rotate=(-10, 10), p=0.5),
        ],
        bbox_params=A.BboxParams(format="yolo", label_fields=["class_labels"], min_visibility=0.3),
    )
