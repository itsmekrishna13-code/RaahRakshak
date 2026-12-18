# RAAHRAKSHAK — Dataset Information (RDD2022)

## Dataset Overview

- **Dataset Name:** RDD2022 (Crowdsensing-Based Road Damage Detection Challenge — Multi-National Road Damage Dataset)
- **Official Repository:** `https://github.com/sekilab/RoadDamageDetector`
- **Official Figshare Archive:** `https://doi.org/10.6084/m9.figshare.21431547` (`RDD2022.zip`)
- **License:** `CC BY 4.0`
- **Scale:** 47,420 road images containing >55,000 labeled damage instances across Japan, India, Czech Republic, Norway, the United States, and China.
- **Included Damage Categories:**
  - `D00`: Longitudinal Crack
  - `D10`: Transverse Crack
  - `D20`: Alligator Crack
  - `D40`: Pothole

## Annotation Format & YOLO Conversion Requirement

- The upstream `RDD2022.zip` archive provides **Pascal VOC XML** bounding-box annotations (`<xmin>`, `<ymin>`, `<xmax>`, `<ymax>`).
- Ultralytics YOLO requires **normalized text labels** (`<class_id> <cx> <cy> <width> <height>` relative to image dimensions `0.0–1.0`) stored in `labels/train/*.txt` and `labels/val/*.txt`.
- Ready-to-use YOLO dataset configuration is located at [rdd2022.yaml](file:///C:/Users/rohan/raahrakshak/backend/ml/rdd2022.yaml).

## Local Storage & Fine-Tuning Estimates

- **Download & Storage Status:** The full 47,420-image `RDD2022.zip` archive (`~12.36 GB` compressed, `~15–20 GB` extracted + converted) is **not downloaded** in this repository to avoid excessive hackathon download time and disk usage. Inference uses the verified pre-trained `Solenvo/yolo11n-rdd2022` checkpoint directly.
- **Estimated Fine-Tuning Time (if fine-tuning on converted dataset later):**
  - On `NVIDIA GeForce RTX 3050 Laptop GPU` (4 GB VRAM, `imgsz=640`, `batch=8`–`16`): roughly `2.5–4.5 hours` for 25–30 epochs across the full 38k+ training split, or `15–25 minutes` when fine-tuning on the **India** regional subset alone.

## Optional Fine-Tuning Command (After Dataset Conversion)

```powershell
cd C:\Users\rohan\raahrakshak\backend
$env:YOLO_CONFIG_DIR = "C:\Users\rohan\raahrakshak\backend\.ultralytics"
.\.venv\Scripts\python.exe -m ultralytics yolo detect train model=ml/weights/best.pt data=ml/rdd2022.yaml epochs=25 imgsz=640 batch=8 device=0
```
