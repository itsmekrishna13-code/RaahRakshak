# RAAHRAKSHAK — Model Information

## Selected Checkpoint

- **Model ID:** `Solenvo/yolo11n-rdd2022`
- **Architecture:** Ultralytics YOLO11n (`task: detect`)
- **Verified Source:** `https://huggingface.co/Solenvo/yolo11n-rdd2022`
- **Weights File:** `yolo11n-rdd2022.pt` stored locally at `backend/ml/weights/best.pt` (`5,517,241` bytes)
- **Verified SHA-256:** `d262ea5c4f834cc39e3fcaf6c63b5c00012aa69b48b1f2b5d4fcef561162a598` (verified against upstream `SHA256SUMS.txt`)
- **License:** `AGPL-3.0` (consistent with Ultralytics open-source license and `Solenvo/yolo11n-rdd2022` repository `LICENSE`)
- **Training Dataset:** RDD2022 (`doi:10.6084/m9.figshare.21431547.v1`, 24 epochs per model card)

## Supported Detection Classes

The checkpoint outputs exact RDD2022 class codes verified on `model.names`:

| Class ID | Class Code | Damage Type | Backend Severity Rule |
| --- | --- | --- | --- |
| `0` | `D00` | Longitudinal Crack | `Medium` (`Low` if confidence `< 0.30` and box area `< 0.4%`) |
| `1` | `D10` | Transverse Crack | `Medium` (`Low` if confidence `< 0.30` and box area `< 0.4%`) |
| `2` | `D20` | Alligator Crack | `High` (`Medium` if confidence `< 0.45`, `Low` if `< 0.30` & `< 0.4%`) |
| `3` | `D40` | Pothole | `Critical` (confidence `>= 0.45` or area `>= 1.5%`), otherwise `High` |

## Runtime Configuration & Hardware Acceleration

- **Device Selection (`YOLO_DEVICE=auto`):** Uses CUDA GPU (`cuda`) automatically when `torch.cuda.is_available()` is true (`NVIDIA GeForce RTX 3050 Laptop GPU` verified in this environment), falling back cleanly to `cpu`.
- **Default Confidence Threshold (`CONF_THRESHOLD`):** `0.25` (configurable per request between `0.05` and `0.95`).
- **Inference Image Size (`INFERENCE_IMGSZ`):** `640`.
- **Video Frame Sampling (`SAMPLING_FPS`):** `5.0` frames per second.

## Known Limitations

- Generic non-RDD defects such as concrete spalling, road-marking fade, or utility trench collapses outside `D00`/`D10`/`D20`/`D40` are not explicitly classified and may either map to the nearest surface crack class or remain undetected.
- Accuracy on night-time glare, heavy rain occlusion, or extreme dashcam motion blur may require domain fine-tuning on local Indian highway imagery.
- This is the lightweight `yolo11n` nano checkpoint optimized for real-time speed; if higher recall on fine hairline cracks is needed later, a `yolo11s`/`yolo11m` checkpoint trained on RDD2022 can replace `backend/ml/weights/best.pt` via `MODEL_PATH`.
